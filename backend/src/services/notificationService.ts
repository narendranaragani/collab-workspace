import { Types } from 'mongoose';
import { Conversation } from '../models/Conversation';
import { Notification, NotificationType } from '../models/Notification';
import { Project } from '../models/Project';
import { User } from '../models/User';
import { Workspace } from '../models/Workspace';
import { emitToUser } from '../socket/io';
import { AppError } from '../utils/AppError';
import { assertValidObjectId } from '../utils/validation';

export interface NotificationDto {
  id: string;
  type: NotificationType;
  workspaceId: string;
  workspaceName: string;
  conversationId: string;
  conversationType: 'workspace' | 'project' | 'dm';
  /** Channel name ("general" / project name); null for direct messages. */
  channelName: string | null;
  messageId: string;
  actor: { id: string; name: string; avatarUrl?: string };
  preview: string;
  readAt: Date | null;
  createdAt: Date;
}

export interface NewNotificationInput {
  userId: string;
  workspaceId: string;
  type: NotificationType;
  actorId: string;
  conversationId: string;
  messageId: string;
  preview: string;
}

const toDtos = async (
  rows: Array<{
    _id: Types.ObjectId;
    type: NotificationType;
    workspace: Types.ObjectId;
    conversation: Types.ObjectId;
    message: Types.ObjectId;
    actor: Types.ObjectId;
    preview: string;
    readAt?: Date | null;
    createdAt: Date;
  }>
): Promise<NotificationDto[]> => {
  const unique = <T>(values: T[]) => Array.from(new Set(values.map(String)));
  const [actors, workspaces, conversations] = await Promise.all([
    User.find({ _id: { $in: unique(rows.map((r) => r.actor)) } })
      .select('name avatarUrl')
      .lean(),
    Workspace.find({ _id: { $in: unique(rows.map((r) => r.workspace)) } })
      .select('name')
      .lean(),
    Conversation.find({ _id: { $in: unique(rows.map((r) => r.conversation)) } })
      .select('type project')
      .lean(),
  ]);
  const projects = await Project.find({
    _id: { $in: conversations.flatMap((c) => (c.project ? [c.project] : [])) },
  })
    .select('name')
    .lean();

  const actorMap = new Map(actors.map((a) => [a._id.toString(), a]));
  const wsMap = new Map(workspaces.map((w) => [w._id.toString(), w.name]));
  const convMap = new Map(conversations.map((c) => [c._id.toString(), c]));
  const projectMap = new Map(projects.map((p) => [p._id.toString(), p.name]));

  return rows.map((row) => {
    const actor = actorMap.get(row.actor.toString());
    const conv = convMap.get(row.conversation.toString());
    const type = conv?.type ?? 'workspace';
    let channelName: string | null = null;
    if (type === 'workspace') channelName = 'general';
    if (type === 'project') channelName = projectMap.get(String(conv?.project)) ?? 'project';
    return {
      id: row._id.toString(),
      type: row.type,
      workspaceId: row.workspace.toString(),
      workspaceName: wsMap.get(row.workspace.toString()) ?? '',
      conversationId: row.conversation.toString(),
      conversationType: type,
      channelName,
      messageId: row.message.toString(),
      actor: {
        id: row.actor.toString(),
        name: actor?.name ?? 'Former member',
        avatarUrl: actor?.avatarUrl,
      },
      preview: row.preview,
      readAt: row.readAt ?? null,
      createdAt: row.createdAt,
    };
  });
};

export const countUnreadNotifications = (userId: string): Promise<number> =>
  Notification.countDocuments({ user: userId, readAt: null });

/** Persists notifications first, then pushes them over the socket. Never notifies the actor. */
export const createNotifications = async (inputs: NewNotificationInput[]): Promise<void> => {
  const filtered = inputs.filter((i) => i.userId !== i.actorId);
  if (filtered.length === 0) return;

  const created = await Notification.insertMany(
    filtered.map((i) => ({
      user: i.userId,
      workspace: i.workspaceId,
      type: i.type,
      actor: i.actorId,
      conversation: i.conversationId,
      message: i.messageId,
      preview: i.preview,
    }))
  );

  const dtos = await toDtos(created as unknown as Parameters<typeof toDtos>[0]);
  for (const [index, dto] of dtos.entries()) {
    const userId = filtered[index].userId;
    const unreadCount = await countUnreadNotifications(userId);
    emitToUser(userId, 'notification:new', { notification: dto, unreadCount });
  }
};

export const listNotifications = async (
  userId: string,
  query: { workspaceId?: unknown; unread?: unknown; limit?: unknown }
): Promise<{ notifications: NotificationDto[]; unreadCount: number }> => {
  const filter: Record<string, unknown> = { user: userId };
  if (typeof query.workspaceId === 'string' && query.workspaceId) {
    assertValidObjectId(query.workspaceId, 'workspace ID');
    filter.workspace = query.workspaceId;
  }
  if (query.unread === 'true') filter.readAt = null;

  const rawLimit = Number(query.limit ?? 30);
  const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(Math.floor(rawLimit), 100) : 30;

  // Only the user's own rows are ever queried, so no cross-user leakage is possible.
  const rows = await Notification.find(filter).sort({ createdAt: -1 }).limit(limit).lean();
  const [notifications, unreadCount] = await Promise.all([
    toDtos(rows),
    countUnreadNotifications(userId),
  ]);
  return { notifications, unreadCount };
};

export const markNotificationRead = async (
  notificationId: string,
  userId: string
): Promise<{ unreadCount: number }> => {
  assertValidObjectId(notificationId, 'notification ID');
  const result = await Notification.updateOne(
    { _id: notificationId, user: userId, readAt: null },
    { $set: { readAt: new Date() } }
  );
  if (result.matchedCount === 0) {
    const exists = await Notification.exists({ _id: notificationId, user: userId });
    if (!exists) throw new AppError('Notification not found', 404);
  }
  const unreadCount = await countUnreadNotifications(userId);
  emitToUser(userId, 'notification:count', { unreadCount });
  return { unreadCount };
};

export const markAllNotificationsRead = async (
  userId: string,
  workspaceId?: unknown
): Promise<{ unreadCount: number }> => {
  const filter: Record<string, unknown> = { user: userId, readAt: null };
  if (typeof workspaceId === 'string' && workspaceId) {
    assertValidObjectId(workspaceId, 'workspace ID');
    filter.workspace = workspaceId;
  }
  await Notification.updateMany(filter, { $set: { readAt: new Date() } });
  const unreadCount = await countUnreadNotifications(userId);
  emitToUser(userId, 'notification:count', { unreadCount });
  return { unreadCount };
};
