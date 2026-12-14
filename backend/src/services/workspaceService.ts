import { Types } from 'mongoose';
import { Activity } from '../models/Activity';
import { Invitation } from '../models/Invitation';
import { Project } from '../models/Project';
import { Task } from '../models/Task';
import { Workspace, WorkspaceRole } from '../models/Workspace';
import { AppError } from '../utils/AppError';
import { runInTransaction } from '../utils/transaction';
import {
  assertValidObjectId,
  buildPaginationMeta,
  PaginationMeta,
  parsePagination,
} from '../utils/validation';
import {
  CreateWorkspaceInput,
  UpdateWorkspaceInput,
} from '../validators/workspaceValidator';
import { emitWorkspaceEvent, removeUserFromWorkspaceRoom } from '../socket';
import { deleteConversationData } from './chatService';
import { recordActivity } from './activityService';
import { requireWorkspaceAccess } from './workspaceAccessService';

export interface WorkspaceMemberDto {
  user: string;
  name?: string;
  email?: string;
  avatarUrl?: string;
  role: WorkspaceRole;
}

export interface WorkspaceDto {
  id: string;
  name: string;
  description: string;
  owner: string;
  members: WorkspaceMemberDto[];
  createdAt: Date;
  updatedAt: Date;
}

export interface WorkspaceListResult {
  workspaces: WorkspaceDto[];
  pagination: PaginationMeta;
}

interface PopulatedMemberUser {
  _id: Types.ObjectId;
  name: string;
  email: string;
  avatarUrl?: string;
}

type WorkspaceRecord = {
  _id: Types.ObjectId;
  name: string;
  description?: string;
  owner: Types.ObjectId;
  members: Array<{
    user: Types.ObjectId | PopulatedMemberUser;
    role: WorkspaceRole;
  }>;
  createdAt: Date;
  updatedAt: Date;
};

const isPopulatedUser = (
  value: Types.ObjectId | PopulatedMemberUser
): value is PopulatedMemberUser => {
  return typeof value === 'object' && value !== null && 'email' in value;
};

export const toWorkspaceDto = (workspace: WorkspaceRecord): WorkspaceDto => ({
  id: workspace._id.toString(),
  name: workspace.name,
  description: workspace.description ?? '',
  owner: workspace.owner.toString(),
  members: workspace.members.map((member) => {
    if (isPopulatedUser(member.user)) {
      return {
        user: member.user._id.toString(),
        name: member.user.name,
        email: member.user.email,
        ...(member.user.avatarUrl ? { avatarUrl: member.user.avatarUrl } : {}),
        role: member.role,
      };
    }

    return {
      user: member.user.toString(),
      role: member.role,
    };
  }),
  createdAt: workspace.createdAt,
  updatedAt: workspace.updatedAt,
});

export const createWorkspace = async (
  ownerId: string,
  input: CreateWorkspaceInput
): Promise<WorkspaceDto> => {
  return runInTransaction(async (session) => {
    const [workspace] = await Workspace.create(
      [
        {
          name: input.name,
          description: input.description ?? '',
          owner: ownerId,
          members: [
            {
              user: ownerId,
              role: 'owner',
            },
          ],
        },
      ],
      session ? { session } : undefined
    );

    await recordActivity({
      workspaceId: workspace._id,
      actorId: ownerId,
      action: 'workspace.created',
      description: `Workspace "${workspace.name}" created`,
      session,
    });

    await workspace.populate('members.user', 'name email avatarUrl');
    return toWorkspaceDto(workspace);
  });
};

export const getUserWorkspaces = async (
  userId: string,
  query: { page?: unknown; limit?: unknown } = {}
): Promise<WorkspaceListResult> => {
  const { page, limit, skip } = parsePagination(query);

  const [workspaces, total] = await Promise.all([
    Workspace.find({ 'members.user': userId })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('members.user', 'name email avatarUrl')
      .lean(),
    Workspace.countDocuments({ 'members.user': userId }),
  ]);

  return {
    workspaces: workspaces.map(toWorkspaceDto),
    pagination: buildPaginationMeta(page, limit, total),
  };
};

export const getWorkspaceById = async (
  workspaceId: string,
  userId: string
): Promise<WorkspaceDto> => {
  const { workspace } = await requireWorkspaceAccess(workspaceId, userId);
  await workspace.populate('members.user', 'name email avatarUrl');
  return toWorkspaceDto(workspace);
};

export const updateWorkspace = async (
  workspaceId: string,
  userId: string,
  input: UpdateWorkspaceInput
): Promise<WorkspaceDto> => {
  const { workspaceDto, activity } = await runInTransaction(async (session) => {
    const { workspace } = await requireWorkspaceAccess(
      workspaceId,
      userId,
      ['owner', 'admin'],
      session
    );

    if (input.name !== undefined) {
      workspace.name = input.name;
    }
    if (input.description !== undefined) {
      workspace.description = input.description;
    }

    await workspace.save(session ? { session } : undefined);

    const recordedActivity = await recordActivity({
      workspaceId: workspace._id,
      actorId: userId,
      action: 'workspace.updated',
      description: `Workspace "${workspace.name}" updated`,
      session,
    });

    await workspace.populate('members.user', 'name email avatarUrl');
    return {
      workspaceDto: toWorkspaceDto(workspace),
      activity: recordedActivity,
    };
  });

  emitWorkspaceEvent(workspaceDto.id, 'activity:created', {
    workspaceId: workspaceDto.id,
    activity,
  });

  return workspaceDto;
};

export const deleteWorkspace = async (workspaceId: string, userId: string): Promise<void> => {
  await runInTransaction(async (session) => {
    await requireWorkspaceAccess(workspaceId, userId, ['owner'], session);
    const sessionOpts = session ? { session } : undefined;

    await Promise.all([
      Task.deleteMany({ workspace: workspaceId }, sessionOpts),
      Project.deleteMany({ workspace: workspaceId }, sessionOpts),
      Invitation.deleteMany({ workspace: workspaceId }, sessionOpts),
      Activity.deleteMany({ workspace: workspaceId }, sessionOpts),
    ]);

    await Workspace.deleteOne({ _id: workspaceId }, sessionOpts);
  });

  // Chat data lives outside the transaction (it includes files on disk).
  await deleteConversationData({ workspace: workspaceId });
};

export const removeWorkspaceMember = async (
  workspaceId: string,
  memberId: string,
  actorId: string
): Promise<WorkspaceDto> => {
  assertValidObjectId(memberId, 'member ID');

  const { workspaceDto, activity } = await runInTransaction(async (session) => {
    const { workspace, role: actorRole } = await requireWorkspaceAccess(
      workspaceId,
      actorId,
      ['owner', 'admin'],
      session
    );

    const targetMember = workspace.members.find((m) => m.user.toString() === memberId);
    if (!targetMember) {
      throw new AppError('Member not found in this workspace', 404);
    }

    if (targetMember.role === 'owner') {
      if (actorRole !== 'owner') {
        throw new AppError('Admins cannot remove a workspace owner', 403);
      }

      const ownerCount = workspace.members.filter((m) => m.role === 'owner').length;
      if (ownerCount <= 1) {
        throw new AppError('Cannot remove the last workspace owner', 400);
      }
    }

    workspace.members = workspace.members.filter((m) => m.user.toString() !== memberId);
    await workspace.save(session ? { session } : undefined);

    await Task.updateMany(
      { workspace: workspaceId, assignedTo: memberId },
      { $set: { assignedTo: null } },
      session ? { session } : undefined
    );

    const recordedActivity = await recordActivity({
      workspaceId: workspace._id,
      actorId,
      action: 'member.removed',
      description: `Removed member ${memberId} from workspace`,
      session,
    });

    await workspace.populate('members.user', 'name email avatarUrl');
    return {
      workspaceDto: toWorkspaceDto(workspace),
      activity: recordedActivity,
    };
  });

  await removeUserFromWorkspaceRoom(workspaceDto.id, memberId);
  emitWorkspaceEvent(workspaceDto.id, 'activity:created', {
    workspaceId: workspaceDto.id,
    activity,
  });

  return workspaceDto;
};

export const updateWorkspaceMemberRole = async (
  workspaceId: string,
  memberId: string,
  actorId: string,
  newRole: 'admin' | 'member'
): Promise<WorkspaceDto> => {
  assertValidObjectId(memberId, 'member ID');

  const { workspaceDto, activity } = await runInTransaction(async (session) => {
    const { workspace } = await requireWorkspaceAccess(
      workspaceId,
      actorId,
      ['owner'],
      session
    );

    const targetMember = workspace.members.find((m) => m.user.toString() === memberId);
    if (!targetMember) {
      throw new AppError('Member not found in this workspace', 404);
    }

    if (memberId === actorId) {
      throw new AppError('You cannot change your own workspace role', 400);
    }

    if (targetMember.role === 'owner') {
      const ownerCount = workspace.members.filter((m) => m.role === 'owner').length;
      if (ownerCount <= 1) {
        throw new AppError('Cannot demote the last workspace owner', 400);
      }
    }

    targetMember.role = newRole;
    await workspace.save(session ? { session } : undefined);

    const recordedActivity = await recordActivity({
      workspaceId: workspace._id,
      actorId,
      action: 'member.role_updated',
      description: `Updated member ${memberId} role to ${newRole}`,
      session,
    });

    await workspace.populate('members.user', 'name email avatarUrl');
    return {
      workspaceDto: toWorkspaceDto(workspace),
      activity: recordedActivity,
    };
  });

  emitWorkspaceEvent(workspaceDto.id, 'activity:created', {
    workspaceId: workspaceDto.id,
    activity,
  });

  return workspaceDto;
};
