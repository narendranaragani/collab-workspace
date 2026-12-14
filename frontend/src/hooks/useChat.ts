import {
  type InfiniteData,
  type QueryClient,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  deleteMessageRest,
  editMessageRest,
  fetchConversations,
  fetchMessages,
  fetchNotifications,
  fetchPresence,
  markAllNotificationsRead,
  markConversationReadRest,
  markNotificationRead,
  openDirectMessage,
  searchMessages,
  sendMessageRest,
  toggleReactionRest,
} from '../api/chatApi';
import { ApiError } from '../api/client';
import { getSocket } from '../lib/socket';
import type {
  ChatMessage,
  Conversation,
  ConversationListResponse,
  MessagePageResponse,
  NotificationListResponse,
  SearchResponse,
  SendMessagePayload,
} from '../types/chat';

type PresenceResponse = { success: boolean; data: { onlineUserIds: string[] } };

export const chatKeys = {
  all: ['chat'] as const,
  conversations: (workspaceId: string) => ['chat', 'conversations', workspaceId] as const,
  messages: (conversationId: string) => ['chat', 'messages', conversationId] as const,
  presence: (workspaceId: string) => ['chat', 'presence', workspaceId] as const,
  search: (workspaceId: string, q: string) => ['chat', 'search', workspaceId, q] as const,
  notifications: (workspaceId: string) => ['chat', 'notifications', workspaceId] as const,
};

type MessagesCache = InfiniteData<MessagePageResponse, string | null>;

const noRetryOnClientErrors = (failureCount: number, error: unknown) => {
  const status = error instanceof ApiError ? error.status : 0;
  return ![400, 401, 403, 404].includes(status) && failureCount < 1;
};

/* ------------------------------------------------------------ cache helpers */

/** Applies `fn` to each cached page's messages of a conversation. Returns true if a cache existed. */
const mapMessages = (
  queryClient: QueryClient,
  conversationId: string,
  fn: (messages: ChatMessage[], pageIndex: number) => ChatMessage[]
): boolean => {
  const key = chatKeys.messages(conversationId);
  if (!queryClient.getQueryData(key)) return false;
  queryClient.setQueryData<MessagesCache>(key, (existing) =>
    existing
      ? {
          ...existing,
          pages: existing.pages.map((page, index) => ({
            ...page,
            data: { ...page.data, messages: fn(page.data.messages, index) },
          })),
        }
      : existing
  );
  return true;
};

export const appendMessageToCache = (queryClient: QueryClient, message: ChatMessage): void => {
  mapMessages(queryClient, message.conversationId, (messages, pageIndex) => {
    if (messages.some((m) => m.id === message.id)) return messages;
    // Page 0 is the newest page; new messages always belong at its end.
    return pageIndex === 0 ? [...messages, message] : messages;
  });
};

export const replaceMessageInCache = (queryClient: QueryClient, message: ChatMessage): void => {
  mapMessages(queryClient, message.conversationId, (messages) =>
    messages.map((m) => (m.id === message.id ? message : m))
  );
};

export const patchMessageInCache = (
  queryClient: QueryClient,
  conversationId: string,
  messageId: string,
  patch: Partial<ChatMessage>
): void => {
  mapMessages(queryClient, conversationId, (messages) =>
    messages.map((m) => (m.id === messageId ? { ...m, ...patch } : m))
  );
};

export const patchConversationsInCache = (
  queryClient: QueryClient,
  conversationId: string,
  patch: (conversation: Conversation) => Conversation
): boolean => {
  let found = false;
  queryClient.setQueriesData<ConversationListResponse>(
    { queryKey: ['chat', 'conversations'] },
    (existing) => {
      if (!existing) return existing;
      const apply = (c: Conversation) => {
        if (c.id !== conversationId) return c;
        found = true;
        return patch(c);
      };
      return {
        ...existing,
        data: {
          workspaceChannel: apply(existing.data.workspaceChannel),
          projectChannels: existing.data.projectChannels.map(apply),
          directMessages: existing.data.directMessages.map(apply),
        },
      };
    }
  );
  return found;
};

/* ------------------------------------------------------------------- queries */

export const useConversations = (workspaceId: string) =>
  useQuery<ConversationListResponse, ApiError>({
    queryKey: chatKeys.conversations(workspaceId),
    queryFn: () => fetchConversations(workspaceId),
    enabled: Boolean(workspaceId),
    retry: noRetryOnClientErrors,
  });

export const useMessages = (conversationId: string) =>
  useInfiniteQuery<
    MessagePageResponse,
    ApiError,
    InfiniteData<MessagePageResponse, string | null>,
    ReturnType<typeof chatKeys.messages>,
    string | null
  >({
    queryKey: chatKeys.messages(conversationId),
    queryFn: ({ pageParam }) => fetchMessages(conversationId, pageParam),
    initialPageParam: null,
    getNextPageParam: (lastPage) =>
      lastPage.data.hasMore ? lastPage.data.nextCursor : undefined,
    enabled: Boolean(conversationId),
    retry: noRetryOnClientErrors,
    staleTime: 0,
  });

export const usePresence = (workspaceId: string) =>
  useQuery<PresenceResponse, ApiError, Set<string>>({
    queryKey: chatKeys.presence(workspaceId),
    queryFn: () => fetchPresence(workspaceId),
    enabled: Boolean(workspaceId),
    select: (res) => new Set(res.data.onlineUserIds),
    retry: noRetryOnClientErrors,
  });

export const useMessageSearch = (workspaceId: string, q: string) =>
  useQuery<SearchResponse, ApiError>({
    queryKey: chatKeys.search(workspaceId, q),
    queryFn: () => searchMessages(workspaceId, q),
    enabled: Boolean(workspaceId) && q.trim().length >= 2,
    retry: noRetryOnClientErrors,
  });

export const useChatNotifications = (workspaceId: string, enabled = true) =>
  useQuery<NotificationListResponse, ApiError>({
    queryKey: chatKeys.notifications(workspaceId),
    queryFn: () => fetchNotifications(workspaceId || undefined),
    enabled,
    retry: noRetryOnClientErrors,
  });

/* ----------------------------------------------------------------- mutations */

interface SocketAck {
  ok: boolean;
  error?: string;
  message?: ChatMessage;
}

/** Sends over Socket.IO when connected (with an ack), otherwise falls back to REST. */
const sendMessage = (conversationId: string, payload: SendMessagePayload): Promise<ChatMessage> => {
  const socket = getSocket();
  if (!socket?.connected) {
    return sendMessageRest(conversationId, payload).then((res) => res.data.message);
  }
  return new Promise<ChatMessage>((resolve, reject) => {
    socket
      .timeout(10_000)
      .emit('message:send', { conversationId, ...payload }, (err: Error | null, ack?: SocketAck) => {
        if (err || !ack) {
          reject(new ApiError('Message may not have been sent. Check your connection.', 0));
        } else if (ack.ok && ack.message) {
          resolve(ack.message);
        } else {
          reject(new ApiError(ack.error ?? 'Failed to send message', 400));
        }
      });
  });
};

export const useSendMessage = (conversationId: string) => {
  const queryClient = useQueryClient();
  return useMutation<ChatMessage, ApiError, SendMessagePayload>({
    mutationFn: (payload) => sendMessage(conversationId, payload),
    onSuccess: (message) => {
      appendMessageToCache(queryClient, message);
      patchConversationsInCache(queryClient, conversationId, (c) => ({
        ...c,
        unreadCount: 0,
        lastMessageAt: message.createdAt,
        lastMessagePreview: message.text || 'Sent an attachment',
      }));
    },
  });
};

export const useEditMessage = () => {
  const queryClient = useQueryClient();
  return useMutation<ChatMessage, ApiError, { messageId: string; text: string }>({
    mutationFn: ({ messageId, text }) => editMessageRest(messageId, text).then((r) => r.data.message),
    onSuccess: (message) => replaceMessageInCache(queryClient, message),
  });
};

export const useDeleteMessage = () => {
  const queryClient = useQueryClient();
  return useMutation<ChatMessage, ApiError, string>({
    mutationFn: (messageId) => deleteMessageRest(messageId).then((r) => r.data.message),
    onSuccess: (message) => replaceMessageInCache(queryClient, message),
  });
};

export const useToggleReaction = () =>
  useMutation<unknown, ApiError, { messageId: string; emoji: string }>({
    // The updated reactions arrive through the `message:reaction` socket event.
    mutationFn: ({ messageId, emoji }) => toggleReactionRest(messageId, emoji),
  });

export const useMarkConversationRead = () => {
  const queryClient = useQueryClient();
  return useMutation<unknown, ApiError, string>({
    mutationFn: (conversationId) => markConversationReadRest(conversationId),
    onSuccess: (_res, conversationId) => {
      patchConversationsInCache(queryClient, conversationId, (c) => ({ ...c, unreadCount: 0 }));
      void queryClient.invalidateQueries({ queryKey: ['chat', 'notifications'] });
    },
  });
};

export const useOpenDirectMessage = (workspaceId: string) => {
  const queryClient = useQueryClient();
  return useMutation<Conversation, ApiError, string>({
    mutationFn: (userId) => openDirectMessage(workspaceId, userId).then((r) => r.data.conversation),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: chatKeys.conversations(workspaceId) });
    },
  });
};

export const useMarkNotificationRead = () => {
  const queryClient = useQueryClient();
  return useMutation<unknown, ApiError, string>({
    mutationFn: (id) => markNotificationRead(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['chat', 'notifications'] });
    },
  });
};

export const useMarkAllNotificationsRead = (workspaceId?: string) => {
  const queryClient = useQueryClient();
  return useMutation<unknown, ApiError, void>({
    mutationFn: () => markAllNotificationsRead(workspaceId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['chat', 'notifications'] });
    },
  });
};
