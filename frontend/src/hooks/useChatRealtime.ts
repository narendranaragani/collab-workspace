import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useToast } from '../components/ui/toastContext';
import { acquireSocket } from '../lib/socket';
import { clearTypingFor, setTyping } from '../lib/typingStore';
import { useAppSelector } from '../store/hooks';
import type {
  ChatMessage,
  ChatNotification,
  ConversationListResponse,
  DeletedEvent,
  PresenceEvent,
  ReactionEvent,
  ReadEvent,
  TypingEvent,
  UnreadUpdateEvent,
} from '../types/chat';
import {
  appendMessageToCache,
  chatKeys,
  patchConversationsInCache,
  patchMessageInCache,
  replaceMessageInCache,
} from './useChat';

/**
 * Keeps the chat caches in sync with Socket.IO events for the whole signed-in session
 * (so unread badges and notifications work on every page, not only the chat page).
 * The server is the source of truth: events only patch the cache, and a reconnect
 * triggers a full refetch to recover anything missed while offline.
 */
export const useChatRealtime = (enabled: boolean) => {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const accessToken = useAppSelector((state) => state.auth.accessToken);
  const currentUserId = useAppSelector((state) => state.auth.user?.id);

  useEffect(() => {
    if (!enabled || !accessToken || !currentUserId) return;

    const socket = acquireSocket(accessToken);
    let hasConnected = socket.connected;

    const handleConnect = () => {
      if (hasConnected) {
        void queryClient.invalidateQueries({ queryKey: chatKeys.all });
      }
      hasConnected = true;
    };

    const handleNewMessage = ({ message }: { message: ChatMessage }) => {
      appendMessageToCache(queryClient, message);
      clearTypingFor(message.conversationId, message.sender.id);
      const known = patchConversationsInCache(queryClient, message.conversationId, (c) => ({
        ...c,
        lastMessageAt: message.createdAt,
        lastMessagePreview: message.text || 'Sent an attachment',
      }));
      if (!known) {
        // e.g. someone just started a DM with us.
        void queryClient.invalidateQueries({
          queryKey: chatKeys.conversations(message.workspaceId),
        });
      }
    };

    const handleUpdated = ({ message }: { message: ChatMessage }) =>
      replaceMessageInCache(queryClient, message);

    const handleDeleted = (event: DeletedEvent) => {
      patchMessageInCache(queryClient, event.conversationId, event.messageId, {
        text: '',
        attachments: [],
        reactions: [],
        mentions: [],
        deletedAt: event.deletedAt,
      });
    };

    const handleReaction = (event: ReactionEvent) =>
      patchMessageInCache(queryClient, event.conversationId, event.messageId, {
        reactions: event.reactions,
      });

    const handleUnread = (event: UnreadUpdateEvent) => {
      const found = patchConversationsInCache(queryClient, event.conversationId, (c) => ({
        ...c,
        unreadCount: event.unreadCount,
      }));
      if (!found) {
        void queryClient.invalidateQueries({
          queryKey: chatKeys.conversations(event.workspaceId),
        });
      }
    };

    const handleRead = (event: ReadEvent) => {
      if (event.userId === currentUserId) return;
      patchConversationsInCache(queryClient, event.conversationId, (c) => ({
        ...c,
        otherLastReadAt: event.lastReadAt,
      }));
    };

    const handlePresence = ({ userId, online }: PresenceEvent) => {
      queryClient.setQueriesData<{ success: boolean; data: { onlineUserIds: string[] } }>(
        { queryKey: ['chat', 'presence'] },
        (existing) => {
          if (!existing) return existing;
          const ids = existing.data.onlineUserIds.filter((id) => id !== userId);
          return { ...existing, data: { onlineUserIds: online ? [...ids, userId] : ids } };
        }
      );
    };

    const handleTyping = (event: TypingEvent) => {
      if (event.userId === currentUserId) return;
      setTyping(event.conversationId, event.userId, event.userName, event.isTyping);
    };

    const handleNotification = ({
      notification,
    }: {
      notification: ChatNotification;
      unreadCount: number;
    }) => {
      void queryClient.invalidateQueries({ queryKey: ['chat', 'notifications'] });

      // Don't pop a toast for a conversation the user is looking at right now.
      const viewing =
        document.visibilityState === 'visible' &&
        window.location.pathname.endsWith(`/chat/${notification.conversationId}`);
      if (viewing) return;

      const where =
        notification.type === 'dm'
          ? 'sent you a message'
          : `mentioned you in #${notification.channelName ?? 'chat'}`;
      showToast({
        variant: 'info',
        title: `${notification.actor.name} ${where}`,
        message: notification.preview,
      });
    };

    const handleNotificationCount = () => {
      void queryClient.invalidateQueries({ queryKey: ['chat', 'notifications'] });
    };

    const handleConversationRemoved = ({ conversationId }: { conversationId: string }) => {
      queryClient.removeQueries({ queryKey: chatKeys.messages(conversationId) });
      queryClient.setQueriesData<ConversationListResponse>(
        { queryKey: ['chat', 'conversations'] },
        (existing) =>
          existing
            ? {
                ...existing,
                data: {
                  ...existing.data,
                  projectChannels: existing.data.projectChannels.filter(
                    (c) => c.id !== conversationId
                  ),
                  directMessages: existing.data.directMessages.filter(
                    (c) => c.id !== conversationId
                  ),
                },
              }
            : existing
      );
    };

    socket.on('connect', handleConnect);
    socket.on('message:new', handleNewMessage);
    socket.on('message:updated', handleUpdated);
    socket.on('message:deleted', handleDeleted);
    socket.on('message:reaction', handleReaction);
    socket.on('unread:update', handleUnread);
    socket.on('conversation:read', handleRead);
    socket.on('presence:update', handlePresence);
    socket.on('typing', handleTyping);
    socket.on('notification:new', handleNotification);
    socket.on('notification:count', handleNotificationCount);
    socket.on('conversation:removed', handleConversationRemoved);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('message:new', handleNewMessage);
      socket.off('message:updated', handleUpdated);
      socket.off('message:deleted', handleDeleted);
      socket.off('message:reaction', handleReaction);
      socket.off('unread:update', handleUnread);
      socket.off('conversation:read', handleRead);
      socket.off('presence:update', handlePresence);
      socket.off('typing', handleTyping);
      socket.off('notification:new', handleNotification);
      socket.off('notification:count', handleNotificationCount);
      socket.off('conversation:removed', handleConversationRemoved);
    };
  }, [enabled, accessToken, currentUserId, queryClient, showToast]);
};
