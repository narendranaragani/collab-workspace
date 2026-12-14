/** In-memory presence: number of live sockets per user. Single-instance only. */
const connections = new Map<string, number>();

/** Returns true when this was the user's first connection (they just came online). */
export const markConnected = (userId: string): boolean => {
  const next = (connections.get(userId) ?? 0) + 1;
  connections.set(userId, next);
  return next === 1;
};

/** Returns true when this was the user's last connection (they just went offline). */
export const markDisconnected = (userId: string): boolean => {
  const next = (connections.get(userId) ?? 0) - 1;
  if (next <= 0) {
    connections.delete(userId);
    return true;
  }
  connections.set(userId, next);
  return false;
};

export const isOnline = (userId: string): boolean => connections.has(userId);
