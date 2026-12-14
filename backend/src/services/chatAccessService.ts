import { Types } from 'mongoose';
import { Conversation, IConversationDocument } from '../models/Conversation';
import { Project } from '../models/Project';
import { IWorkspaceDocument, WorkspaceRole } from '../models/Workspace';
import { AppError } from '../utils/AppError';
import { assertValidObjectId } from '../utils/validation';
import { getMemberRole, requireWorkspaceAccess } from './workspaceAccessService';

export interface ConversationAccess {
  conversation: IConversationDocument;
  workspace: IWorkspaceDocument;
  role: WorkspaceRole;
}

/**
 * Single source of truth for "may this user touch this conversation".
 * - workspace / project channels: any current member of the conversation's workspace.
 * - direct messages: only the two participants (workspace admins/owners get no special access).
 * Roles and workspace IDs are always derived from the database, never from the client.
 */
export const requireConversationAccess = async (
  conversationId: string,
  userId: string
): Promise<ConversationAccess> => {
  assertValidObjectId(conversationId, 'conversation ID');

  const conversation = await Conversation.findById(conversationId);
  if (!conversation) {
    throw new AppError('Conversation not found', 404);
  }

  const { workspace, role } = await requireWorkspaceAccess(
    conversation.workspace.toString(),
    userId
  );

  if (conversation.type === 'project') {
    const projectExists = await Project.exists({
      _id: conversation.project,
      workspace: conversation.workspace,
    });
    if (!projectExists) {
      throw new AppError('Conversation not found', 404);
    }
  }

  if (conversation.type === 'dm') {
    const isParticipant = conversation.participants.some((p) => p.toString() === userId);
    if (!isParticipant) {
      throw new AppError('You do not have access to this conversation', 403);
    }
  }

  return { conversation, workspace, role };
};

/** Users who may read/post in the conversation right now. */
export const getEligibleUserIds = (
  conversation: Pick<IConversationDocument, 'type' | 'participants'>,
  workspace: Pick<IWorkspaceDocument, 'members'>
): string[] => {
  const memberIds = workspace.members.map((m) => m.user.toString());
  if (conversation.type !== 'dm') return memberIds;
  const participants = conversation.participants.map((p) => p.toString());
  return participants.filter((id) => memberIds.includes(id));
};

/**
 * Moderation rules (enforced server-side):
 * - direct messages are never moderated: only the author can delete.
 * - owners can delete any channel message.
 * - admins can delete messages from members (and from users who left the workspace),
 *   but not from owners or other admins.
 */
export const canModerateMessage = (
  conversationType: IConversationDocument['type'],
  actorRole: WorkspaceRole,
  workspace: Pick<IWorkspaceDocument, 'members'>,
  senderId: Types.ObjectId | string
): boolean => {
  if (conversationType === 'dm') return false;
  if (actorRole === 'owner') return true;
  if (actorRole === 'admin') {
    const senderRole = getMemberRole(workspace, senderId.toString());
    return senderRole === null || senderRole === 'member';
  }
  return false;
};
