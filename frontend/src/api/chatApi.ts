import { store } from '../store';
import type {
  ChatAttachment,
  ChatMessage,
  Conversation,
  ConversationListResponse,
  MessagePageResponse,
  NotificationListResponse,
  SearchResponse,
  SendMessagePayload,
} from '../types/chat';
import { ApiError, apiClient } from './client';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '') || 'http://localhost:5000/api';

interface Wrapped<T> {
  success: boolean;
  data: T;
}

export const fetchConversations = (workspaceId: string) =>
  apiClient<ConversationListResponse>(`/workspaces/${workspaceId}/chat/conversations`);

export const openDirectMessage = (workspaceId: string, userId: string) =>
  apiClient<Wrapped<{ conversation: Conversation }>>(`/workspaces/${workspaceId}/chat/dms`, {
    method: 'POST',
    body: JSON.stringify({ userId }),
  });

export const fetchPresence = (workspaceId: string) =>
  apiClient<Wrapped<{ onlineUserIds: string[] }>>(`/workspaces/${workspaceId}/chat/presence`);

export const searchMessages = (workspaceId: string, q: string) =>
  apiClient<SearchResponse>(
    `/workspaces/${workspaceId}/chat/search?q=${encodeURIComponent(q)}&limit=30`
  );

export const fetchMessages = (conversationId: string, before?: string | null) =>
  apiClient<MessagePageResponse>(
    `/chat/conversations/${conversationId}/messages?limit=30${
      before ? `&before=${encodeURIComponent(before)}` : ''
    }`
  );

export const sendMessageRest = (conversationId: string, payload: SendMessagePayload) =>
  apiClient<Wrapped<{ message: ChatMessage }>>(`/chat/conversations/${conversationId}/messages`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const editMessageRest = (messageId: string, text: string) =>
  apiClient<Wrapped<{ message: ChatMessage }>>(`/chat/messages/${messageId}`, {
    method: 'PATCH',
    body: JSON.stringify({ text }),
  });

export const deleteMessageRest = (messageId: string) =>
  apiClient<Wrapped<{ message: ChatMessage }>>(`/chat/messages/${messageId}`, {
    method: 'DELETE',
  });

export const toggleReactionRest = (messageId: string, emoji: string) =>
  apiClient<Wrapped<{ messageId: string }>>(`/chat/messages/${messageId}/reactions`, {
    method: 'POST',
    body: JSON.stringify({ emoji }),
  });

export const markConversationReadRest = (conversationId: string) =>
  apiClient<Wrapped<{ conversationId: string }>>(`/chat/conversations/${conversationId}/read`, {
    method: 'POST',
  });

export const fetchNotifications = (workspaceId?: string) =>
  apiClient<NotificationListResponse>(
    `/notifications?limit=30${workspaceId ? `&workspaceId=${workspaceId}` : ''}`
  );

export const markNotificationRead = (id: string) =>
  apiClient<Wrapped<{ unreadCount: number }>>(`/notifications/${id}/read`, { method: 'PATCH' });

export const markAllNotificationsRead = (workspaceId?: string) =>
  apiClient<Wrapped<{ unreadCount: number }>>('/notifications/read-all', {
    method: 'POST',
    body: JSON.stringify({ workspaceId }),
  });

const parseUploadResponse = (
  body: string
): { data?: { attachment?: ChatAttachment }; message?: string } | null => {
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
};

/** Uploads one file. Uses XHR so the UI can show progress; the auth header is added here. */
export const uploadAttachment = (
  conversationId: string,
  file: File,
  onProgress?: (fraction: number) => void
): Promise<ChatAttachment> =>
  new Promise((resolve, reject) => {
    const form = new FormData();
    form.append('file', file);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE_URL}/chat/conversations/${conversationId}/attachments`);
    const token = store.getState().auth.accessToken;
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded / event.total);
    };
    xhr.onerror = () => reject(new ApiError('Upload failed. Check your connection.', 0));
    xhr.onload = () => {
      const payload = parseUploadResponse(xhr.responseText);
      if (xhr.status >= 200 && xhr.status < 300 && payload?.data?.attachment) {
        resolve(payload.data.attachment);
      } else {
        reject(new ApiError(payload?.message ?? `Upload failed (${xhr.status})`, xhr.status));
      }
    };
    xhr.send(form);
  });

/** Attachments need the JWT, so they are fetched as blobs rather than linked directly. */
export const fetchAttachmentBlob = async (attachment: ChatAttachment): Promise<Blob> => {
  const token = store.getState().auth.accessToken;
  const response = await fetch(`${API_BASE_URL}${attachment.url}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    throw new ApiError('Attachment is unavailable', response.status);
  }
  return response.blob();
};
