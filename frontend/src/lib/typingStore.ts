import { useSyncExternalStore } from 'react';

/** Tiny external store for "who is typing where". Entries expire on their own. */
interface Entry {
  name: string;
  timer: ReturnType<typeof setTimeout>;
}

const EXPIRE_MS = 5000;
const byConversation = new Map<string, Map<string, Entry>>();
const listeners = new Set<() => void>();
let snapshotVersion = 0;
const snapshotCache = new Map<string, { version: number; names: string[] }>();

const emit = () => {
  snapshotVersion += 1;
  listeners.forEach((l) => l());
};

export const setTyping = (conversationId: string, userId: string, name: string, typing: boolean) => {
  let users = byConversation.get(conversationId);
  const existing = users?.get(userId);
  if (existing) clearTimeout(existing.timer);

  if (!typing) {
    if (existing) {
      users?.delete(userId);
      emit();
    }
    return;
  }

  if (!users) {
    users = new Map();
    byConversation.set(conversationId, users);
  }
  const timer = setTimeout(() => setTyping(conversationId, userId, name, false), EXPIRE_MS);
  users.set(userId, { name, timer });
  if (!existing) emit();
};

export const clearTypingFor = (conversationId: string, userId: string) =>
  setTyping(conversationId, userId, '', false);

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const EMPTY: string[] = [];

/** Names of people currently typing in the conversation (stable array between changes). */
export const useTypingNames = (conversationId: string): string[] =>
  useSyncExternalStore(subscribe, () => {
    const cached = snapshotCache.get(conversationId);
    if (cached && cached.version === snapshotVersion) return cached.names;
    const users = byConversation.get(conversationId);
    const names = users && users.size > 0 ? Array.from(users.values()).map((e) => e.name) : EMPTY;
    // Keep the previous array if the contents are identical so React does not re-render.
    if (cached && cached.names.length === names.length && cached.names.every((n, i) => n === names[i])) {
      snapshotCache.set(conversationId, { version: snapshotVersion, names: cached.names });
      return cached.names;
    }
    snapshotCache.set(conversationId, { version: snapshotVersion, names });
    return names;
  });
