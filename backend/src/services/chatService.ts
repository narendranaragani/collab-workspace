import { Types } from 'mongoose';
import { ChatAttachment } from '../models/ChatAttachment';
import { Conversation, IConversationDocument } from '../models/Conversation';
import { ConversationState } from '../models/ConversationState';
import { MESSAGE_MAX_LENGTH, Message } from '../models/Message';
import { Notification } from '../models/Notification';
import { Project } from '../models/Project';
import { User } from '../models/User';
import { emitToConversation, emitToUser, evictFromConversation } from '../socket/io';
import { isOnline } from '../socket/presence';
import { AppError } from '../utils/AppError';
import { assertValidObjectId } from '../utils/validation';
import {
  canModerateMessage,
  getEligibleUserIds,
  requireConversationAccess,
} from './chatAccessService';
import { AttachmentDto, deleteAttachmentFiles, toAttachmentDto } from './chatAttachmentService';
import { NewNotificationInput, createNotifications } from './notificationService';
import { requireWorkspaceAccess } from './workspaceAccessService';

/* ------------------------------------------------------------------ DTOs */

export interface ChatUserDto {
  id: string;
  name: string;
  email?: string;
  avatarUrl?: string;
}

export interface MessageDto {
  id: string;
  conversationId: string;
  workspaceId: string;
  projectId: string | null;
  sender: ChatUserDto;
  text: string;
  attachments: AttachmentDto[];
  replyTo: {
    id: string;
    senderName: string;
    text: string;
    deleted: boolean;
  } | null;
  mentions: Array<{ id: string; name: string }>;
  reactions: Array<{ emoji: string; userIds: string[] }>;
  editedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
}

export interface ConversationDto {
  id: string;
  type: 'workspace' | 'project' | 'dm';
  workspaceId: string;
  projectId: string | null;
  /** "general", the project name, or the other participant's name. */
  name: string;
  otherUser: ChatUserDto | null;
  unreadCount: number;
  lastMessageAt: Date | null;
  lastMessagePreview: string | null;
  /** DM only: when the other participant last read the conversation (for "Seen"). */
  otherLastReadAt: Date | null;
}

interface MessageRow {
  _id: Types.ObjectId;
  conversation: Types.ObjectId;
  workspace: Types.ObjectId;
  project?: Types.ObjectId | null;
  sender: Types.ObjectId;
  text: string;
  attachments: Types.ObjectId[];
  replyTo?: Types.ObjectId | null;
  mentions: Types.ObjectId[];
  reactions: Array<{ emoji: string; users: Types.ObjectId[] }>;
  editedAt?: Date | null;
  deletedAt?: Date | null;
  createdAt: Date;
}

const uniqueIds = (values: Array<Types.ObjectId | string | null | undefined>): string[] =>
  Array.from(new Set(values.filter(Boolean).map(String)));

const snippet = (text: string, max = 140): string =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text;

const toChatUser = (u: {
  _id: Types.ObjectId;
  name: string;
  email?: string;
  avatarUrl?: string;
}): ChatUserDto => ({ id: u._id.toString(), name: u.name, email: u.email, avatarUrl: u.avatarUrl });

const formerMember = (id: string): ChatUserDto => ({ id, name: 'Former member' });

export const toMessageDtos = async (rows: MessageRow[]): Promise<MessageDto[]> => {
  if (rows.length === 0) return [];

  const replyIds = uniqueIds(rows.map((r) => r.replyTo));
  const replies = replyIds.length
    ? await Message.find({ _id: { $in: replyIds } })
        .select('sender text deletedAt')
        .lean()
    : [];

  const userIds = uniqueIds([
    ...rows.map((r) => r.sender),
    ...rows.flatMap((r) => r.mentions),
    ...replies.map((r) => r.sender),
  ]);
  const attachmentIds = uniqueIds(rows.flatMap((r) => r.attachments));

  const [users, attachments] = await Promise.all([
    User.find({ _id: { $in: userIds } })
      .select('name email avatarUrl')
      .lean(),
    attachmentIds.length
      ? ChatAttachment.find({ _id: { $in: attachmentIds } }).lean()
      : Promise.resolve([]),
  ]);

  const userMap = new Map(users.map((u) => [u._id.toString(), u]));
  const attachmentMap = new Map(attachments.map((a) => [a._id.toString(), a]));
  const replyMap = new Map(replies.map((r) => [r._id.toString(), r]));

  return rows.map((row) => {
    const deleted = Boolean(row.deletedAt);
    const sender = userMap.get(row.sender.toString());
    const reply = row.replyTo ? replyMap.get(row.replyTo.toString()) : undefined;
    const replySender = reply ? userMap.get(reply.sender.toString()) : undefined;

    return {
      id: row._id.toString(),
      conversationId: row.conversation.toString(),
      workspaceId: row.workspace.toString(),
      projectId: row.project ? row.project.toString() : null,
      sender: sender ? toChatUser(sender) : formerMember(row.sender.toString()),
      text: deleted ? '' : row.text,
      attachments: deleted
        ? []
        : row.attachments
            .map((id) => attachmentMap.get(id.toString()))
            .filter((a): a is NonNullable<typeof a> => Boolean(a))
            .map(toAttachmentDto),
      replyTo: row.replyTo
        ? {
            id: row.replyTo.toString(),
            senderName: replySender?.name ?? 'Former member',
            text: !reply || reply.deletedAt ? '' : snippet(reply.text, 120),
            deleted: !reply || Boolean(reply.deletedAt),
          }
        : null,
      mentions: deleted
        ? []
        : row.mentions
            .map((id) => userMap.get(id.toString()))
            .filter((u): u is NonNullable<typeof u> => Boolean(u))
            .map((u) => ({ id: u._id.toString(), name: u.name })),
      reactions: deleted
        ? []
        : row.reactions
            .filter((r) => r.users.length > 0)
            .map((r) => ({ emoji: r.emoji, userIds: r.users.map(String) })),
      editedAt: row.editedAt ?? null,
      deletedAt: row.deletedAt ?? null,
      createdAt: row.createdAt,
    };
  });
};

const toMessageDto = async (row: MessageRow): Promise<MessageDto> =>
  (await toMessageDtos([row]))[0];

/* ------------------------------------------------------------ Mentions */

/** The @handle for a member is the local part of their email address (lowercased). */
export const mentionHandle = (email: string): string => email.split('@')[0].toLowerCase();

const MENTION_PATTERN = /(^|[^\w@.])@([a-zA-Z0-9._-]{2,64})/g;

export const extractMentionHandles = (text: string): string[] => {
  const handles = new Set<string>();
  for (const match of text.matchAll(MENTION_PATTERN)) {
    const handle = match[2].replace(/[._-]+$/, '').toLowerCase();
    if (handle.length >= 2) handles.add(handle);
  }
  return Array.from(handles);
};

/** Resolves @handles to user IDs, limited to users who can actually see the conversation. */
const resolveMentions = async (text: string, eligibleUserIds: string[]): Promise<string[]> => {
  const handles = extractMentionHandles(text);
  if (handles.length === 0) return [];
  const users = await User.find({ _id: { $in: eligibleUserIds } })
    .select('email')
    .lean();
  return users.filter((u) => handles.includes(mentionHandle(u.email))).map((u) => u._id.toString());
};

/* ------------------------------------------------------- Conversations */

export const getOrCreateWorkspaceChannel = async (
  workspaceId: string
): Promise<IConversationDocument> => {
  return Conversation.findOneAndUpdate(
    { workspace: workspaceId, type: 'workspace' },
    { $setOnInsert: { workspace: workspaceId, type: 'workspace', participants: [] } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  ) as Promise<IConversationDocument>;
};

export const getOrCreateProjectChannel = async (
  workspaceId: string,
  projectId: string
): Promise<IConversationDocument> => {
  return Conversation.findOneAndUpdate(
    { project: projectId, type: 'project' },
    {
      $setOnInsert: {
        workspace: workspaceId,
        type: 'project',
        project: projectId,
        participants: [],
      },
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  ) as Promise<IConversationDocument>;
};

const dmKeyFor = (a: string, b: string): string => [a, b].sort().join(':');

export const getOrCreateDirectConversation = async (
  workspaceId: string,
  userId: string,
  otherUserId: string
): Promise<ConversationDto> => {
  assertValidObjectId(otherUserId, 'user ID');
  const { workspace } = await requireWorkspaceAccess(workspaceId, userId);

  if (otherUserId === userId) {
    throw new AppError('You cannot start a direct message with yourself', 400);
  }
  if (!workspace.members.some((m) => m.user.toString() === otherUserId)) {
    throw new AppError('That user is not a member of this workspace', 404);
  }

  const dmKey = dmKeyFor(userId, otherUserId);
  const conversation = (await Conversation.findOneAndUpdate(
    { workspace: workspaceId, type: 'dm', dmKey },
    {
      $setOnInsert: {
        workspace: workspaceId,
        type: 'dm',
        dmKey,
        participants: [userId, otherUserId],
      },
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  )) as IConversationDocument;

  const [dto] = await buildConversationDtos([conversation], userId, workspaceId);
  return dto;
};

const getLastReadMap = async (
  conversations: IConversationDocument[],
  userId: string
): Promise<Map<string, Date>> => {
  const states = await ConversationState.find({
    conversation: { $in: conversations.map((c) => c._id) },
    user: userId,
  }).lean();
  const map = new Map(states.map((s) => [s.conversation.toString(), s.lastReadAt]));

  // First visit to a channel: what is already there counts as read, not as unread backlog.
  const missingChannels = conversations.filter(
    (c) => c.type !== 'dm' && !map.has(c._id.toString())
  );
  if (missingChannels.length > 0) {
    const now = new Date();
    await ConversationState.bulkWrite(
      missingChannels.map((c) => ({
        updateOne: {
          filter: { conversation: c._id, user: new Types.ObjectId(userId) },
          update: { $setOnInsert: { lastReadAt: now } },
          upsert: true,
        },
      }))
    );
    for (const c of missingChannels) map.set(c._id.toString(), now);
  }
  return map;
};

const countUnread = (conversationId: Types.ObjectId | string, userId: string, since: Date) =>
  Message.countDocuments({
    conversation: conversationId,
    sender: { $ne: userId },
    deletedAt: null,
    createdAt: { $gt: since },
  });

const buildConversationDtos = async (
  conversations: IConversationDocument[],
  userId: string,
  workspaceId: string
): Promise<ConversationDto[]> => {
  if (conversations.length === 0) return [];

  const lastReadMap = await getLastReadMap(conversations, userId);
  const projectIds = uniqueIds(conversations.map((c) => c.project));
  const otherIds = uniqueIds(
    conversations
      .filter((c) => c.type === 'dm')
      .map((c) => c.participants.find((p) => p.toString() !== userId))
  );

  const [projects, others, dmStates] = await Promise.all([
    Project.find({ _id: { $in: projectIds } })
      .select('name')
      .lean(),
    User.find({ _id: { $in: otherIds } })
      .select('name email avatarUrl')
      .lean(),
    ConversationState.find({
      conversation: { $in: conversations.filter((c) => c.type === 'dm').map((c) => c._id) },
      user: { $in: otherIds },
    }).lean(),
  ]);
  const projectMap = new Map(projects.map((p) => [p._id.toString(), p.name]));
  const otherMap = new Map(others.map((u) => [u._id.toString(), u]));
  const otherReadMap = new Map(dmStates.map((s) => [s.conversation.toString(), s.lastReadAt]));

  return Promise.all(
    conversations.map(async (c) => {
      const lastRead = lastReadMap.get(c._id.toString()) ?? new Date(0);
      const [unreadCount, last] = await Promise.all([
        countUnread(c._id, userId, lastRead),
        Message.findOne({ conversation: c._id, deletedAt: null })
          .sort({ _id: -1 })
          .select('text createdAt')
          .lean(),
      ]);

      const otherId = c.participants.find((p) => p.toString() !== userId)?.toString();
      const other = otherId ? otherMap.get(otherId) : undefined;
      let name = 'general';
      if (c.type === 'project') name = projectMap.get(String(c.project)) ?? 'project';
      if (c.type === 'dm') name = other?.name ?? 'Former member';

      let otherUser: ChatUserDto | null = null;
      if (c.type === 'dm' && otherId) {
        otherUser = other ? toChatUser(other) : formerMember(otherId);
      }

      return {
        id: c._id.toString(),
        type: c.type,
        workspaceId,
        projectId: c.project ? c.project.toString() : null,
        name,
        otherUser,
        unreadCount,
        lastMessageAt: last?.createdAt ?? c.lastMessageAt ?? null,
        lastMessagePreview: last ? snippet(last.text || 'Sent an attachment', 80) : null,
        otherLastReadAt:
          c.type === 'dm' && otherId ? (otherReadMap.get(c._id.toString()) ?? null) : null,
      };
    })
  );
};

export interface ConversationListResult {
  workspaceChannel: ConversationDto;
  projectChannels: ConversationDto[];
  directMessages: ConversationDto[];
}

/** Provisions the workspace channel and one channel per project, then lists what the user may see. */
export const listConversations = async (
  workspaceId: string,
  userId: string
): Promise<ConversationListResult> => {
  const { workspace } = await requireWorkspaceAccess(workspaceId, userId);

  const general = await getOrCreateWorkspaceChannel(workspaceId);

  const projects = await Project.find({ workspace: workspaceId }).select('_id name').lean();
  if (projects.length > 0) {
    await Conversation.bulkWrite(
      projects.map((p) => ({
        updateOne: {
          filter: { project: p._id, type: 'project' as const },
          update: {
            $setOnInsert: {
              workspace: new Types.ObjectId(workspaceId),
              type: 'project' as const,
              project: p._id,
              participants: [],
            },
          },
          upsert: true,
        },
      }))
    );
  }

  const [projectConversations, dmConversations] = await Promise.all([
    Conversation.find({
      workspace: workspaceId,
      type: 'project',
      project: { $in: projects.map((p) => p._id) },
    }),
    Conversation.find({ workspace: workspaceId, type: 'dm', participants: userId }),
  ]);

  const memberIds = new Set(workspace.members.map((m) => m.user.toString()));
  const visibleDms = dmConversations.filter((c) =>
    c.participants.every((p) => memberIds.has(p.toString()))
  );

  const [[workspaceChannel], projectChannels, directMessages] = await Promise.all([
    buildConversationDtos([general], userId, workspaceId),
    buildConversationDtos(projectConversations, userId, workspaceId),
    buildConversationDtos(visibleDms, userId, workspaceId),
  ]);

  projectChannels.sort((a, b) => a.name.localeCompare(b.name));
  directMessages.sort(
    (a, b) => (b.lastMessageAt?.getTime() ?? 0) - (a.lastMessageAt?.getTime() ?? 0)
  );

  return { workspaceChannel, projectChannels, directMessages };
};

export const getConversation = async (
  conversationId: string,
  userId: string
): Promise<ConversationDto> => {
  const { conversation } = await requireConversationAccess(conversationId, userId);
  const [dto] = await buildConversationDtos(
    [conversation],
    userId,
    conversation.workspace.toString()
  );
  return dto;
};

export const getProjectChannel = async (
  projectId: string,
  userId: string
): Promise<ConversationDto> => {
  assertValidObjectId(projectId, 'project ID');
  const project = await Project.findById(projectId).select('workspace').lean();
  if (!project) throw new AppError('Project not found', 404);
  const workspaceId = project.workspace.toString();
  await requireWorkspaceAccess(workspaceId, userId);
  const conversation = await getOrCreateProjectChannel(workspaceId, projectId);
  const [dto] = await buildConversationDtos([conversation], userId, workspaceId);
  return dto;
};

/* ------------------------------------------------------------- Messages */

export interface MessageListResult {
  messages: MessageDto[];
  hasMore: boolean;
  nextCursor: string | null;
}

const parseLimit = (value: unknown, fallback: number, max: number): number => {
  const raw = Number(value ?? fallback);
  return Number.isFinite(raw) && raw >= 1 ? Math.min(Math.floor(raw), max) : fallback;
};

export const listMessages = async (
  conversationId: string,
  userId: string,
  query: { before?: unknown; limit?: unknown }
): Promise<MessageListResult> => {
  await requireConversationAccess(conversationId, userId);

  const limit = parseLimit(query.limit, 30, 100);
  const filter: Record<string, unknown> = { conversation: conversationId };
  if (typeof query.before === 'string' && query.before) {
    assertValidObjectId(query.before, 'cursor');
    filter._id = { $lt: query.before };
  }

  const rows = await Message.find(filter)
    .sort({ _id: -1 })
    .limit(limit + 1)
    .lean();

  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit).reverse();
  return {
    messages: await toMessageDtos(page),
    hasMore,
    nextCursor: hasMore && page.length > 0 ? page[0]._id.toString() : null,
  };
};

export interface SendMessageInput {
  text?: unknown;
  attachmentIds?: unknown;
  replyTo?: unknown;
}

const MAX_ATTACHMENTS = 5;

const parseSendInput = (input: SendMessageInput) => {
  const text = typeof input.text === 'string' ? input.text.trim() : '';
  if (text.length > MESSAGE_MAX_LENGTH) {
    throw new AppError(`Message must not exceed ${MESSAGE_MAX_LENGTH} characters`, 400);
  }
  const attachmentIds = Array.isArray(input.attachmentIds)
    ? Array.from(new Set(input.attachmentIds.map(String)))
    : [];
  if (attachmentIds.length > MAX_ATTACHMENTS) {
    throw new AppError(`You can attach at most ${MAX_ATTACHMENTS} files per message`, 400);
  }
  attachmentIds.forEach((id) => assertValidObjectId(id, 'attachment ID'));
  const replyTo = typeof input.replyTo === 'string' && input.replyTo ? input.replyTo : null;
  if (replyTo) assertValidObjectId(replyTo, 'reply target');
  return { text, attachmentIds, replyTo };
};

const unreadUpdate = async (
  conversation: IConversationDocument,
  recipientId: string
): Promise<void> => {
  const state = await ConversationState.findOne({
    conversation: conversation._id,
    user: recipientId,
  }).lean();
  // A channel member with no read state yet has no backlog; a DM recipient has everything unread.
  const since = state?.lastReadAt ?? (conversation.type === 'dm' ? new Date(0) : new Date());
  const unreadCount = await countUnread(conversation._id, recipientId, since);
  emitToUser(recipientId, 'unread:update', {
    workspaceId: conversation.workspace.toString(),
    conversationId: conversation._id.toString(),
    unreadCount,
  });
};

export const sendMessage = async (
  conversationId: string,
  userId: string,
  input: SendMessageInput
): Promise<MessageDto> => {
  const { conversation, workspace } = await requireConversationAccess(conversationId, userId);
  const eligible = getEligibleUserIds(conversation, workspace);

  if (conversation.type === 'dm' && eligible.length < 2) {
    throw new AppError('The other participant is no longer in this workspace', 403);
  }

  const { text, attachmentIds, replyTo } = parseSendInput(input);
  if (!text && attachmentIds.length === 0) {
    throw new AppError('Message cannot be empty', 400);
  }

  if (replyTo) {
    const target = await Message.exists({
      _id: replyTo,
      conversation: conversation._id,
      deletedAt: null,
    });
    if (!target) throw new AppError('The message you are replying to was not found', 404);
  }

  if (attachmentIds.length > 0) {
    const owned = await ChatAttachment.countDocuments({
      _id: { $in: attachmentIds },
      conversation: conversation._id,
      uploader: userId,
      message: null,
    });
    if (owned !== attachmentIds.length) {
      throw new AppError('One or more attachments are invalid', 400);
    }
  }

  const mentionIds = (await resolveMentions(text, eligible)).filter((id) => id !== userId);

  const message = await Message.create({
    conversation: conversation._id,
    workspace: conversation.workspace,
    project: conversation.project ?? null,
    sender: userId,
    text,
    attachments: attachmentIds,
    replyTo,
    mentions: mentionIds,
  });

  await Promise.all([
    attachmentIds.length > 0
      ? ChatAttachment.updateMany(
          { _id: { $in: attachmentIds } },
          { $set: { message: message._id } }
        )
      : Promise.resolve(),
    Conversation.updateOne(
      { _id: conversation._id },
      { $set: { lastMessageAt: message.createdAt } }
    ),
    // Sending implies the sender has read everything up to now.
    ConversationState.updateOne(
      { conversation: conversation._id, user: userId },
      { $set: { lastReadAt: new Date() } },
      { upsert: true }
    ),
  ]);

  const dto = await toMessageDto(message.toObject() as unknown as MessageRow);

  // Everything above is persisted; only now do we notify clients.
  emitToConversation(conversationId, 'message:new', { message: dto });

  const recipients = eligible.filter((id) => id !== userId);
  const base = {
    workspaceId: conversation.workspace.toString(),
    actorId: userId,
    conversationId,
    messageId: message._id.toString(),
    preview: snippet(text || 'Sent an attachment'),
  };
  const notifications: NewNotificationInput[] =
    conversation.type === 'dm'
      ? recipients.map((id) => ({ ...base, userId: id, type: 'dm' as const }))
      : mentionIds.map((id) => ({ ...base, userId: id, type: 'mention' as const }));

  try {
    await createNotifications(notifications);
    await Promise.all(recipients.map((id) => unreadUpdate(conversation, id)));
    emitToUser(userId, 'unread:update', {
      workspaceId: base.workspaceId,
      conversationId,
      unreadCount: 0,
    });
  } catch (error) {
    // The message is already saved and delivered; a notification failure must not fail the send.
    console.error('[chat] Failed to dispatch notifications:', error);
  }

  return dto;
};

const loadMessageWithAccess = async (messageId: string, userId: string) => {
  assertValidObjectId(messageId, 'message ID');
  const message = await Message.findById(messageId);
  if (!message) throw new AppError('Message not found', 404);
  const access = await requireConversationAccess(message.conversation.toString(), userId);
  return { message, ...access };
};

export const editMessage = async (
  messageId: string,
  userId: string,
  textInput: unknown
): Promise<MessageDto> => {
  const { message, conversation, workspace } = await loadMessageWithAccess(messageId, userId);

  if (message.sender.toString() !== userId) {
    throw new AppError('You can only edit your own messages', 403);
  }
  if (message.deletedAt) throw new AppError('This message was deleted', 400);

  const text = typeof textInput === 'string' ? textInput.trim() : '';
  if (text.length > MESSAGE_MAX_LENGTH) {
    throw new AppError(`Message must not exceed ${MESSAGE_MAX_LENGTH} characters`, 400);
  }
  if (!text && message.attachments.length === 0) {
    throw new AppError('Message cannot be empty', 400);
  }

  const eligible = getEligibleUserIds(conversation, workspace);
  const previousMentions = new Set(message.mentions.map(String));
  const mentionIds = (await resolveMentions(text, eligible)).filter((id) => id !== userId);

  message.text = text;
  message.mentions = mentionIds.map((id) => new Types.ObjectId(id));
  message.editedAt = new Date();
  await message.save();

  const dto = await toMessageDto(message.toObject() as unknown as MessageRow);
  emitToConversation(conversation._id.toString(), 'message:updated', { message: dto });

  if (conversation.type !== 'dm') {
    const newlyMentioned = mentionIds.filter((id) => !previousMentions.has(id));
    try {
      await createNotifications(
        newlyMentioned.map((id) => ({
          userId: id,
          type: 'mention' as const,
          workspaceId: conversation.workspace.toString(),
          actorId: userId,
          conversationId: conversation._id.toString(),
          messageId: message._id.toString(),
          preview: snippet(text),
        }))
      );
    } catch (error) {
      console.error('[chat] Failed to dispatch mention notifications:', error);
    }
  }

  return dto;
};

export const deleteMessage = async (messageId: string, userId: string): Promise<MessageDto> => {
  const { message, conversation, workspace, role } = await loadMessageWithAccess(
    messageId,
    userId
  );

  const isAuthor = message.sender.toString() === userId;
  if (!isAuthor && !canModerateMessage(conversation.type, role, workspace, message.sender)) {
    throw new AppError('You do not have permission to delete this message', 403);
  }
  if (message.deletedAt) return toMessageDto(message.toObject() as unknown as MessageRow);

  const attachments = await ChatAttachment.find({ _id: { $in: message.attachments } }).lean();

  message.deletedAt = new Date();
  message.deletedBy = new Types.ObjectId(userId);
  message.text = '';
  message.mentions = [];
  message.reactions = [];
  await message.save();

  await Promise.all([
    ChatAttachment.deleteMany({ _id: { $in: message.attachments } }),
    Notification.deleteMany({ message: message._id }),
  ]);
  await deleteAttachmentFiles(attachments);

  const dto = await toMessageDto(message.toObject() as unknown as MessageRow);
  emitToConversation(conversation._id.toString(), 'message:deleted', {
    conversationId: conversation._id.toString(),
    messageId: dto.id,
    deletedBy: userId,
    deletedAt: dto.deletedAt,
  });

  // Unread badges may have counted this message.
  const others = getEligibleUserIds(conversation, workspace).filter((id) => id !== userId);
  await Promise.all(others.map((id) => unreadUpdate(conversation, id))).catch(() => undefined);

  return dto;
};

const EMOJI_PATTERN =
  /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|\p{Emoji_Modifier}|[‍️⃣])+$/u;
const MAX_REACTION_KINDS = 20;

export const toggleReaction = async (
  messageId: string,
  userId: string,
  emojiInput: unknown
): Promise<{ conversationId: string; messageId: string; reactions: MessageDto['reactions'] }> => {
  const { message, conversation } = await loadMessageWithAccess(messageId, userId);
  if (message.deletedAt) throw new AppError('This message was deleted', 400);

  const emoji = typeof emojiInput === 'string' ? emojiInput.trim() : '';
  if (!emoji || emoji.length > 16 || !EMOJI_PATTERN.test(emoji)) {
    throw new AppError('Invalid emoji', 400);
  }

  const removed = await Message.updateOne(
    { _id: message._id, reactions: { $elemMatch: { emoji, users: new Types.ObjectId(userId) } } },
    { $pull: { 'reactions.$.users': new Types.ObjectId(userId) } }
  );

  if (removed.modifiedCount > 0) {
    await Message.updateOne(
      { _id: message._id },
      { $pull: { reactions: { users: { $size: 0 } } } }
    );
  } else {
    const added = await Message.updateOne(
      { _id: message._id, reactions: { $elemMatch: { emoji } } },
      { $addToSet: { 'reactions.$.users': new Types.ObjectId(userId) } }
    );
    if (added.matchedCount === 0) {
      const pushed = await Message.updateOne(
        { _id: message._id, [`reactions.${MAX_REACTION_KINDS - 1}`]: { $exists: false } },
        { $push: { reactions: { emoji, users: [new Types.ObjectId(userId)] } } }
      );
      if (pushed.matchedCount === 0) {
        throw new AppError('This message has too many different reactions', 400);
      }
    }
  }

  const fresh = await Message.findById(message._id).select('reactions').lean();
  const reactions = (fresh?.reactions ?? [])
    .filter((r) => r.users.length > 0)
    .map((r) => ({ emoji: r.emoji, userIds: r.users.map(String) }));

  const payload = {
    conversationId: conversation._id.toString(),
    messageId: message._id.toString(),
    reactions,
  };
  emitToConversation(payload.conversationId, 'message:reaction', payload);
  return payload;
};

/* ---------------------------------------------------------- Read state */

export const markConversationRead = async (
  conversationId: string,
  userId: string
): Promise<{ conversationId: string; lastReadAt: Date }> => {
  const { conversation } = await requireConversationAccess(conversationId, userId);
  const lastReadAt = new Date();

  await ConversationState.updateOne(
    { conversation: conversation._id, user: userId },
    { $set: { lastReadAt } },
    { upsert: true }
  );
  await Notification.updateMany(
    { user: userId, conversation: conversation._id, readAt: null },
    { $set: { readAt: lastReadAt } }
  );

  emitToConversation(conversationId, 'conversation:read', { conversationId, userId, lastReadAt });
  emitToUser(userId, 'unread:update', {
    workspaceId: conversation.workspace.toString(),
    conversationId,
    unreadCount: 0,
  });
  return { conversationId, lastReadAt };
};

/* -------------------------------------------------------------- Search */

const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export interface SearchResult {
  message: MessageDto;
  conversation: { id: string; type: 'workspace' | 'project' | 'dm'; name: string };
}

export const searchMessages = async (
  workspaceId: string,
  userId: string,
  query: { q?: unknown; before?: unknown; limit?: unknown }
): Promise<{ results: SearchResult[]; hasMore: boolean; nextCursor: string | null }> => {
  const term = typeof query.q === 'string' ? query.q.trim() : '';
  if (term.length < 2 || term.length > 100) {
    throw new AppError('Search term must be between 2 and 100 characters', 400);
  }

  // Only conversations this user can read are searched.
  const list = await listConversations(workspaceId, userId);
  const accessible = [list.workspaceChannel, ...list.projectChannels, ...list.directMessages];
  const nameMap = new Map(accessible.map((c) => [c.id, c]));

  const limit = parseLimit(query.limit, 20, 50);
  const filter: Record<string, unknown> = {
    conversation: { $in: accessible.map((c) => c.id) },
    workspace: workspaceId,
    deletedAt: null,
    text: { $regex: escapeRegex(term), $options: 'i' },
  };
  if (typeof query.before === 'string' && query.before) {
    assertValidObjectId(query.before, 'cursor');
    filter._id = { $lt: query.before };
  }

  const rows = await Message.find(filter)
    .sort({ _id: -1 })
    .limit(limit + 1)
    .lean();
  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit);
  const dtos = await toMessageDtos(page);

  return {
    results: dtos.map((message) => {
      const conv = nameMap.get(message.conversationId);
      return {
        message,
        conversation: {
          id: message.conversationId,
          type: conv?.type ?? 'workspace',
          name: conv?.name ?? '',
        },
      };
    }),
    hasMore,
    nextCursor: hasMore ? page[page.length - 1]._id.toString() : null,
  };
};

/* ------------------------------------------------------------ Presence */

export const getWorkspacePresence = async (
  workspaceId: string,
  userId: string
): Promise<{ onlineUserIds: string[] }> => {
  const { workspace } = await requireWorkspaceAccess(workspaceId, userId);
  return {
    onlineUserIds: workspace.members.map((m) => m.user.toString()).filter(isOnline),
  };
};

/* ------------------------------------------------------------- Cleanup */

/** Removes chat data when a project or workspace is deleted. */
export const deleteConversationData = async (
  filter: { project: string | Types.ObjectId } | { workspace: string | Types.ObjectId }
): Promise<void> => {
  const conversations = await Conversation.find(filter).select('_id').lean();
  if (conversations.length === 0) return;
  const conversationIds = conversations.map((c) => c._id);

  const attachments = await ChatAttachment.find({ conversation: { $in: conversationIds } }).lean();
  await Promise.all([
    Message.deleteMany({ conversation: { $in: conversationIds } }),
    ChatAttachment.deleteMany({ conversation: { $in: conversationIds } }),
    ConversationState.deleteMany({ conversation: { $in: conversationIds } }),
    Notification.deleteMany({ conversation: { $in: conversationIds } }),
    Conversation.deleteMany({ _id: { $in: conversationIds } }),
  ]);
  await deleteAttachmentFiles(attachments);

  for (const id of conversationIds) {
    emitToConversation(id.toString(), 'conversation:removed', { conversationId: id.toString() });
    await evictFromConversation(id.toString());
  }
};
