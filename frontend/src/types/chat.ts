export type ConversationType = 'workspace' | 'project' | 'dm';

export interface ChatUser {
  id: string;
  name: string;
  email?: string;
  avatarUrl?: string;
}

export interface Conversation {
  id: string;
  type: ConversationType;
  workspaceId: string;
  projectId: string | null;
  name: string;
  otherUser: ChatUser | null;
  unreadCount: number;
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  otherLastReadAt: string | null;
}

export interface ConversationListData {
  workspaceChannel: Conversation;
  projectChannels: Conversation[];
  directMessages: Conversation[];
}

export interface ConversationListResponse {
  success: boolean;
  data: ConversationListData;
}

export interface ChatAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  isImage: boolean;
  url: string;
}

export interface ChatReaction {
  emoji: string;
  userIds: string[];
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  workspaceId: string;
  projectId: string | null;
  sender: ChatUser;
  text: string;
  attachments: ChatAttachment[];
  replyTo: { id: string; senderName: string; text: string; deleted: boolean } | null;
  mentions: Array<{ id: string; name: string }>;
  reactions: ChatReaction[];
  editedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
}

export interface MessagePage {
  messages: ChatMessage[];
  hasMore: boolean;
  nextCursor: string | null;
}

export interface MessagePageResponse {
  success: boolean;
  data: MessagePage;
}

export interface SendMessagePayload {
  text: string;
  attachmentIds?: string[];
  replyTo?: string | null;
}

export interface SearchResult {
  message: ChatMessage;
  conversation: { id: string; type: ConversationType; name: string };
}

export interface SearchResponse {
  success: boolean;
  data: { results: SearchResult[]; hasMore: boolean; nextCursor: string | null };
}

export interface ChatNotification {
  id: string;
  type: 'dm' | 'mention';
  workspaceId: string;
  workspaceName: string;
  conversationId: string;
  conversationType: ConversationType;
  channelName: string | null;
  messageId: string;
  actor: { id: string; name: string; avatarUrl?: string };
  preview: string;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationListResponse {
  success: boolean;
  data: { notifications: ChatNotification[]; unreadCount: number };
}

/* Socket payloads */
export interface UnreadUpdateEvent {
  workspaceId: string;
  conversationId: string;
  unreadCount: number;
}
export interface ReactionEvent {
  conversationId: string;
  messageId: string;
  reactions: ChatReaction[];
}
export interface DeletedEvent {
  conversationId: string;
  messageId: string;
  deletedBy: string;
  deletedAt: string;
}
export interface ReadEvent {
  conversationId: string;
  userId: string;
  lastReadAt: string;
}
export interface TypingEvent {
  conversationId: string;
  userId: string;
  userName: string;
  isTyping: boolean;
}
export interface PresenceEvent {
  userId: string;
  online: boolean;
}
