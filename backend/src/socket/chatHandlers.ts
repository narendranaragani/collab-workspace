import type { Socket } from 'socket.io';
import { requireConversationAccess } from '../services/chatAccessService';
import {
  type SendMessageInput,
  markConversationRead,
  sendMessage,
} from '../services/chatService';
import { User } from '../models/User';
import { AppError } from '../utils/AppError';
import { getConversationRoom } from './io';

interface ChatSocketData {
  userId: string;
  userName?: string;
  /** conversationId -> { workspaceId, lastVerifiedAt } for rooms this socket was authorised to join. */
  convs?: Map<string, { workspaceId: string; verifiedAt: number }>;
}

type Ack<T = Record<string, unknown>> = (res: ({ ok: true } & T) | { ok: false; error: string }) => void;

const REVERIFY_AFTER_MS = 30_000;

/** Tiny fixed-window limiter, per socket, so one client cannot flood the database. */
const createLimiter = (max: number, windowMs: number) => {
  let windowStart = Date.now();
  let count = 0;
  return (): boolean => {
    const now = Date.now();
    if (now - windowStart > windowMs) {
      windowStart = now;
      count = 0;
    }
    count += 1;
    return count <= max;
  };
};

const errorMessage = (error: unknown): string =>
  error instanceof AppError ? error.message : 'Something went wrong';

const asConversationId = (payload: unknown): string => {
  const id =
    typeof payload === 'string'
      ? payload
      : payload && typeof payload === 'object' && 'conversationId' in payload
        ? (payload as { conversationId: unknown }).conversationId
        : undefined;
  if (typeof id !== 'string' || !id.trim()) {
    throw new AppError('Invalid conversation ID', 400);
  }
  return id.trim();
};

export const registerChatHandlers = (socket: Socket): void => {
  const data = socket.data as ChatSocketData;
  const { userId } = data;
  data.convs = new Map();

  const allowSend = createLimiter(30, 10_000);
  const allowTyping = createLimiter(30, 10_000);

  const safe =
    <A extends unknown[]>(fn: (...args: A) => Promise<void>) =>
    (...args: A): void => {
      void fn(...args).catch((error) => {
        console.error('[socket] chat handler error:', error);
      });
    };

  socket.on(
    'chat:join',
    safe(async (payload: unknown, ack?: Ack) => {
      try {
        const conversationId = asConversationId(payload);
        // Membership / participation is verified in the database before the room is joined.
        const { conversation } = await requireConversationAccess(conversationId, userId);
        await socket.join(getConversationRoom(conversationId));
        data.convs?.set(conversationId, {
          workspaceId: conversation.workspace.toString(),
          verifiedAt: Date.now(),
        });
        ack?.({ ok: true });
      } catch (error) {
        ack?.({ ok: false, error: errorMessage(error) });
      }
    })
  );

  socket.on(
    'chat:leave',
    safe(async (payload: unknown, ack?: Ack) => {
      try {
        const conversationId = asConversationId(payload);
        await socket.leave(getConversationRoom(conversationId));
        data.convs?.delete(conversationId);
        ack?.({ ok: true });
      } catch (error) {
        ack?.({ ok: false, error: errorMessage(error) });
      }
    })
  );

  socket.on(
    'message:send',
    safe(async (payload: unknown, ack?: Ack<{ message: unknown }>) => {
      try {
        if (!allowSend()) throw new AppError('You are sending messages too quickly', 429);
        if (!payload || typeof payload !== 'object') throw new AppError('Invalid payload', 400);
        const input = payload as SendMessageInput & { conversationId?: unknown };
        const conversationId = asConversationId(input.conversationId);
        // sendMessage re-verifies access, persists, and only then broadcasts.
        const message = await sendMessage(conversationId, userId, input);
        ack?.({ ok: true, message });
      } catch (error) {
        ack?.({ ok: false, error: errorMessage(error) });
      }
    })
  );

  socket.on(
    'message:read',
    safe(async (payload: unknown, ack?: Ack) => {
      try {
        await markConversationRead(asConversationId(payload), userId);
        ack?.({ ok: true });
      } catch (error) {
        ack?.({ ok: false, error: errorMessage(error) });
      }
    })
  );

  const handleTyping = (isTyping: boolean) =>
    safe(async (payload: unknown) => {
      try {
        if (!allowTyping()) return;
        const conversationId = asConversationId(payload);
        const joined = data.convs?.get(conversationId);
        // Typing is only relayed for rooms this socket was authorised to join.
        if (!joined || !socket.rooms.has(getConversationRoom(conversationId))) return;

        if (Date.now() - joined.verifiedAt > REVERIFY_AFTER_MS) {
          await requireConversationAccess(conversationId, userId);
          joined.verifiedAt = Date.now();
        }

        if (!data.userName) {
          const user = await User.findById(userId).select('name').lean();
          data.userName = user?.name ?? 'Someone';
        }

        socket.to(getConversationRoom(conversationId)).emit('typing', {
          conversationId,
          userId,
          userName: data.userName,
          isTyping,
        });
      } catch {
        // Access was revoked (or the payload was bad): drop the room silently.
        const maybeId =
          typeof payload === 'string'
            ? payload
            : (payload as { conversationId?: string } | null)?.conversationId;
        if (typeof maybeId === 'string') {
          await socket.leave(getConversationRoom(maybeId));
          data.convs?.delete(maybeId);
        }
      }
    });

  socket.on('typing:start', handleTyping(true));
  socket.on('typing:stop', handleTyping(false));
};
