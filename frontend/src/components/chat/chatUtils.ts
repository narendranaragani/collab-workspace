import type { ChatMessage } from '../../types/chat';

/** The @handle for a member is the local part of their email (matches the backend). */
export const mentionHandle = (email?: string): string => (email ?? '').split('@')[0].toLowerCase();

export interface TextSegment {
  type: 'text' | 'mention';
  value: string;
  userId?: string;
}

const MENTION_PATTERN = /(^|[^\w@.])@([a-zA-Z0-9._-]{2,64})/g;

/** Splits message text into plain and @mention segments (only real members are highlighted). */
export const splitMentions = (text: string, handleToUserId: Map<string, string>): TextSegment[] => {
  const segments: TextSegment[] = [];
  let cursor = 0;
  for (const match of text.matchAll(MENTION_PATTERN)) {
    const lead = match[1];
    const raw = match[2];
    const trimmed = raw.replace(/[._-]+$/, '');
    const userId = handleToUserId.get(trimmed.toLowerCase());
    if (!userId) continue;
    const start = (match.index ?? 0) + lead.length;
    if (start > cursor) segments.push({ type: 'text', value: text.slice(cursor, start) });
    segments.push({ type: 'mention', value: `@${trimmed}`, userId });
    cursor = start + 1 + trimmed.length;
  }
  if (cursor < text.length) segments.push({ type: 'text', value: text.slice(cursor) });
  return segments;
};

export const formatClock = (iso: string): string =>
  new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export const formatDayLabel = (iso: string, now = new Date()): string => {
  const date = new Date(iso);
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startOf(now) - startOf(date)) / 86_400_000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return date.toLocaleDateString([], {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  });
};

export const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export type ListItem =
  | { kind: 'day'; key: string; label: string }
  | { kind: 'message'; key: string; message: ChatMessage; showHeader: boolean };

const GROUP_WINDOW_MS = 5 * 60 * 1000;

/** Inserts day separators and decides which messages start a new sender group. */
export const buildListItems = (messages: ChatMessage[]): ListItem[] => {
  const items: ListItem[] = [];
  let previous: ChatMessage | null = null;
  for (const message of messages) {
    const day = new Date(message.createdAt).toDateString();
    const prevDay = previous ? new Date(previous.createdAt).toDateString() : null;
    if (day !== prevDay) {
      items.push({ kind: 'day', key: `day-${day}`, label: formatDayLabel(message.createdAt) });
    }
    const showHeader =
      !previous ||
      day !== prevDay ||
      previous.sender.id !== message.sender.id ||
      Boolean(message.replyTo) ||
      new Date(message.createdAt).getTime() - new Date(previous.createdAt).getTime() > GROUP_WINDOW_MS;
    items.push({ kind: 'message', key: message.id, message, showHeader });
    previous = message;
  }
  return items;
};

export const EMOJI_GROUPS: Array<{ label: string; emojis: string[] }> = [
  {
    label: 'Smileys',
    emojis: ['😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣', '🙂', '😉', '😊', '😍', '🥰', '😘', '😎', '🤩', '🤔', '🫡', '😐', '🙄', '😴', '😢', '😭', '😤', '😡', '🤯', '😱', '🥳'],
  },
  {
    label: 'Gestures',
    emojis: ['👍', '👎', '👏', '🙌', '🙏', '💪', '👀', '🤝', '👋', '✌️', '🤞', '👌', '🫶', '❤️', '🔥', '✨', '🎉', '💯', '✅', '❌', '⚠️', '💡'],
  },
  {
    label: 'Work',
    emojis: ['🚀', '🐛', '🔧', '📌', '📎', '📅', '📝', '📊', '💻', '🔒', '⏳', '☕', '🍕', '🎯', '🏁', '📣'],
  },
];
