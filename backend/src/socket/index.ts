import { Server as HttpServer } from 'node:http';
import { Server, Socket } from 'socket.io';
import { env } from '../config/env';
import { User } from '../models/User';
import { Workspace } from '../models/Workspace';
import { requireWorkspaceAccess } from '../services/workspaceAccessService';
import { AppError } from '../utils/AppError';
import { verifyAccessToken } from '../utils/jwt';
import { registerChatHandlers } from './chatHandlers';
import {
  getConversationRoom,
  getPresenceRoom,
  getUserRoom,
  getWorkspaceRoom,
  setIo,
} from './io';
import { markConnected, markDisconnected } from './presence';

export { getUserRoom, getWorkspaceRoom };

export type WorkspaceSocketEvent =
  | 'task:created'
  | 'task:updated'
  | 'task:deleted'
  | 'task:moved'
  | 'activity:created'
  | 'workspace:removed';

interface SocketData {
  userId: string;
}

export interface JoinWorkspaceAck {
  ok: boolean;
  workspaceId?: string;
  error?: string;
}

let ioInstance: Server | null = null;


const extractSocketToken = (socket: Socket): string | null => {
  const authToken = socket.handshake.auth?.token;
  if (typeof authToken === 'string' && authToken.trim()) {
    return authToken.startsWith('Bearer ')
      ? authToken.slice('Bearer '.length).trim()
      : authToken.trim();
  }

  const headerAuth = socket.handshake.headers.authorization;
  if (typeof headerAuth === 'string' && headerAuth.startsWith('Bearer ')) {
    const token = headerAuth.slice('Bearer '.length).trim();
    return token || null;
  }

  return null;
};

export const initSocketServer = (httpServer: HttpServer): Server => {
  if (ioInstance) {
    return ioInstance;
  }

  const io = new Server(httpServer, {
    cors: {
      origin: env.ALLOWED_ORIGINS,
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const token = extractSocketToken(socket);
      if (!token) {
        return next(new AppError('Authentication required', 401));
      }

      const payload = verifyAccessToken(token);
      const userExists = await User.exists({ _id: payload.userId });
      if (!userExists) {
        return next(new AppError('User no longer exists', 401));
      }

      (socket.data as SocketData).userId = payload.userId;
      return next();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Authentication failed';
      return next(new AppError(message, 401));
    }
  });

  io.on('connection', (socket) => {
    const { userId } = socket.data as SocketData;
    void socket.join(getUserRoom(userId));
    registerChatHandlers(socket);

    // Presence: join the presence room of every workspace the user belongs to and
    // announce them online when their first socket connects.
    const cameOnline = markConnected(userId);
    void (async () => {
      try {
        const memberships = await Workspace.find({ 'members.user': userId }).select('_id').lean();
        const rooms = memberships.map((w) => getPresenceRoom(w._id.toString()));
        await socket.join(rooms);
        if (cameOnline && socket.connected) {
          for (const room of rooms) {
            socket.to(room).emit('presence:update', { userId, online: true });
          }
        }
      } catch (error) {
        console.error('[socket] presence setup failed:', error);
      }
    })();

    socket.on('disconnecting', () => {
      if (!markDisconnected(userId)) return;
      for (const room of socket.rooms) {
        if (room.startsWith('presence:')) {
          socket.to(room).emit('presence:update', { userId, online: false });
        }
      }
    });

    socket.on(
      'workspace:join',
      async (workspaceId: unknown, ack?: (res: JoinWorkspaceAck) => void) => {
        try {
          if (typeof workspaceId !== 'string' || !workspaceId.trim()) {
            throw new AppError('Invalid workspace ID', 400);
          }

          const normalizedId = workspaceId.trim();
          await requireWorkspaceAccess(normalizedId, userId);
          await socket.join(getWorkspaceRoom(normalizedId));
          const presenceRoom = getPresenceRoom(normalizedId);
          if (!socket.rooms.has(presenceRoom)) {
            await socket.join(presenceRoom);
            socket.to(presenceRoom).emit('presence:update', { userId, online: true });
          }

          ack?.({ ok: true, workspaceId: normalizedId });
        } catch (error) {
          const message =
            error instanceof AppError ? error.message : 'Not authorized to join workspace';
          ack?.({ ok: false, error: message });
          socket.emit('workspace:error', {
            workspaceId: typeof workspaceId === 'string' ? workspaceId : null,
            message,
          });
        }
      }
    );

    socket.on(
      'workspace:leave',
      async (workspaceId: unknown, ack?: (res: { ok: boolean }) => void) => {
        if (typeof workspaceId === 'string' && workspaceId.trim()) {
          await socket.leave(getWorkspaceRoom(workspaceId.trim()));
        }
        ack?.({ ok: true });
      }
    );
  });

  ioInstance = io;
  setIo(io);
  return io;
};

export const getSocketServer = (): Server | null => ioInstance;

export const closeSocketServer = async (): Promise<void> => {
  if (!ioInstance) {
    return;
  }

  const serverToClose = ioInstance;
  ioInstance = null;
  setIo(null);
  await new Promise<void>((resolve) => {
    serverToClose.close(() => resolve());
  });
};

export const emitWorkspaceEvent = <T>(
  workspaceId: string,
  event: WorkspaceSocketEvent,
  payload: T
): void => {
  if (!ioInstance) {
    return;
  }

  ioInstance.to(getWorkspaceRoom(workspaceId)).emit(event, payload);
};

export const removeUserFromWorkspaceRoom = async (
  workspaceId: string,
  userId: string
): Promise<void> => {
  if (!ioInstance) {
    return;
  }

  const sockets = await ioInstance.in(getUserRoom(userId)).fetchSockets();
  const room = getWorkspaceRoom(workspaceId);
  for (const s of sockets) {
    s.leave(room);
    s.leave(getPresenceRoom(workspaceId));

    // Revoke chat rooms belonging to this workspace so the removed user stops receiving messages.
    const convs = (s.data as { convs?: Map<string, { workspaceId: string }> }).convs;
    for (const [conversationId, info] of convs ?? []) {
      if (info.workspaceId === workspaceId) {
        s.leave(getConversationRoom(conversationId));
        convs?.delete(conversationId);
      }
    }
    s.emit('workspace:removed', { workspaceId });
  }
};
