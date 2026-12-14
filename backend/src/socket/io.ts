import type { Server } from 'socket.io';

/**
 * Holds the Socket.IO server instance and the emit helpers used by services.
 * Kept separate from socket/index.ts so services can emit without import cycles.
 */
let ioInstance: Server | null = null;

export const setIo = (io: Server | null): void => {
  ioInstance = io;
};

export const getIo = (): Server | null => ioInstance;

export const getWorkspaceRoom = (workspaceId: string): string => `workspace:${workspaceId}`;
export const getUserRoom = (userId: string): string => `user:${userId}`;
export const getConversationRoom = (conversationId: string): string => `conv:${conversationId}`;
export const getPresenceRoom = (workspaceId: string): string => `presence:${workspaceId}`;

export const emitToConversation = <T>(conversationId: string, event: string, payload: T): void => {
  ioInstance?.to(getConversationRoom(conversationId)).emit(event, payload);
};

export const emitToUser = <T>(userId: string, event: string, payload: T): void => {
  ioInstance?.to(getUserRoom(userId)).emit(event, payload);
};

/** Makes every socket of a user leave a conversation room (access revoked / conversation removed). */
export const evictFromConversation = async (
  conversationId: string,
  userIds?: string[]
): Promise<void> => {
  if (!ioInstance) return;
  const room = getConversationRoom(conversationId);
  const sockets = await ioInstance.in(room).fetchSockets();
  for (const s of sockets) {
    const uid = (s.data as { userId?: string }).userId;
    if (!userIds || (uid && userIds.includes(uid))) {
      s.leave(room);
    }
  }
};
