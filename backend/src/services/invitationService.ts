import crypto from 'node:crypto';
import { Types } from 'mongoose';
import { env } from '../config/env';
import {
  IInvitation,
  IInvitationDocument,
  Invitation,
  InvitationRole,
  InvitationStatus,
} from '../models/Invitation';
import { User } from '../models/User';
import { Workspace } from '../models/Workspace';
import { AppError } from '../utils/AppError';
import { runInTransaction } from '../utils/transaction';
import {
  assertValidObjectId,
  buildPaginationMeta,
  PaginationMeta,
  parsePagination,
} from '../utils/validation';
import { CreateInvitationInput } from '../validators/invitationValidator';
import { emitWorkspaceEvent } from '../socket';
import { recordActivity } from './activityService';
import { EmailDeliveryResult, emailService } from './emailService';
import { isWorkspaceMember, requireWorkspaceAccess } from './workspaceAccessService';
import { toWorkspaceDto, WorkspaceDto } from './workspaceService';

const INVITATION_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000;

export interface InvitationDto {
  id: string;
  workspace: string;
  email: string;
  role: InvitationRole;
  invitedBy: string;
  status: InvitationStatus;
  expiresAt: Date;
  acceptedBy: string | null;
  acceptedAt: Date | null;
  rejectedBy: string | null;
  rejectedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PendingInvitationDto {
  id: string;
  workspace: {
    id: string;
    name: string;
    description: string;
  };
  email: string;
  role: InvitationRole;
  invitedBy: {
    id: string;
    name: string;
    email: string;
  } | null;
  status: InvitationStatus;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface PendingInvitationListResult {
  invitations: PendingInvitationDto[];
}

export interface CreateInvitationResult {
  invitation: InvitationDto;
  emailDelivery: EmailDeliveryResult;
  /** Only returned under NODE_ENV=test so integration tests can accept by token. */
  testInviteToken?: string;
}

export interface InvitationListResult {
  invitations: InvitationDto[];
  pagination: PaginationMeta;
}

type InvitationRecord = Pick<
  IInvitation,
  | 'workspace'
  | 'email'
  | 'role'
  | 'invitedBy'
  | 'status'
  | 'expiresAt'
  | 'acceptedBy'
  | 'acceptedAt'
  | 'rejectedBy'
  | 'rejectedAt'
  | 'createdAt'
  | 'updatedAt'
> & {
  _id: Types.ObjectId;
};

const hashInvitationToken = (rawToken: string): string => {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
};

const toInvitationDto = (invitation: InvitationRecord): InvitationDto => {
  const effectiveStatus: InvitationStatus =
    invitation.status === 'pending' && invitation.expiresAt.getTime() <= Date.now()
      ? 'expired'
      : invitation.status;

  return {
    id: invitation._id.toString(),
    workspace: invitation.workspace.toString(),
    email: invitation.email,
    role: invitation.role,
    invitedBy: invitation.invitedBy.toString(),
    status: effectiveStatus,
    expiresAt: invitation.expiresAt,
    acceptedBy: invitation.acceptedBy ? invitation.acceptedBy.toString() : null,
    acceptedAt: invitation.acceptedAt ?? null,
    rejectedBy: invitation.rejectedBy ? invitation.rejectedBy.toString() : null,
    rejectedAt: invitation.rejectedAt ?? null,
    createdAt: invitation.createdAt,
    updatedAt: invitation.updatedAt,
  };
};

export const createInvitation = async (
  workspaceId: string,
  actorId: string,
  input: CreateInvitationInput
): Promise<CreateInvitationResult> => {
  const email = input.email.trim().toLowerCase();

  const { workspace } = await requireWorkspaceAccess(workspaceId, actorId, ['owner', 'admin']);

  const [inviter, existingUser, existingPending] = await Promise.all([
    User.findById(actorId).select('name').lean(),
    User.findOne({ email }).select('_id').lean(),
    Invitation.exists({
      workspace: workspaceId,
      email,
      status: 'pending',
      expiresAt: { $gt: new Date() },
    }),
  ]);

  if (existingUser && isWorkspaceMember(workspace, existingUser._id.toString())) {
    throw new AppError('User is already a member of this workspace', 409);
  }

  if (existingPending) {
    throw new AppError('A pending invitation already exists for this email', 409);
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashInvitationToken(rawToken);
  const expiresAt = new Date(Date.now() + INVITATION_EXPIRY_MS);

  const { invitation, activity } = await runInTransaction(async (session) => {
    const [created] = await Invitation.create(
      [
        {
          workspace: workspace._id,
          email,
          role: input.role,
          tokenHash,
          invitedBy: actorId,
          status: 'pending',
          expiresAt,
        },
      ],
      session ? { session } : undefined
    );

    const recordedActivity = await recordActivity({
      workspaceId: workspace._id,
      actorId,
      action: 'member.invited',
      description: `Invited ${email} as ${input.role}`,
      session,
    });

    return {
      invitation: created,
      activity: recordedActivity,
    };
  });

  emitWorkspaceEvent(workspace._id.toString(), 'activity:created', {
    workspaceId: workspace._id.toString(),
    activity,
  });

  const emailDelivery = await emailService.sendWorkspaceInvitation({
    to: email,
    workspaceName: workspace.name,
    inviterName: inviter?.name ?? 'A teammate',
    role: input.role,
    token: rawToken,
    expiresAt,
  });

  return {
    invitation: toInvitationDto(invitation),
    emailDelivery,
    ...(env.NODE_ENV === 'test' ? { testInviteToken: rawToken } : {}),
  };
};

export const getWorkspaceInvitations = async (
  workspaceId: string,
  actorId: string,
  query: { page?: unknown; limit?: unknown } = {}
): Promise<InvitationListResult> => {
  await requireWorkspaceAccess(workspaceId, actorId, ['owner', 'admin']);

  const { page, limit, skip } = parsePagination(query);

  const [invitations, total] = await Promise.all([
    Invitation.find({ workspace: workspaceId })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Invitation.countDocuments({ workspace: workspaceId }),
  ]);

  return {
    invitations: invitations.map(toInvitationDto),
    pagination: buildPaginationMeta(page, limit, total),
  };
};

const ensureValidPendingInvitationForUser = async (
  invitation: IInvitationDocument | null,
  userId: string
): Promise<{ email: string }> => {
  if (!invitation) {
    throw new AppError('Invitation not found', 404);
  }

  if (invitation.status !== 'pending') {
    throw new AppError('Invitation is no longer valid', 400);
  }

  if (invitation.expiresAt.getTime() <= Date.now()) {
    invitation.status = 'expired';
    await invitation.save();
    throw new AppError('Invitation has expired', 400);
  }

  const user = await User.findById(userId).select('email').lean();
  if (!user) {
    throw new AppError('User no longer exists', 401);
  }

  if (user.email.toLowerCase() !== invitation.email.toLowerCase()) {
    throw new AppError('This invitation was sent to a different email address', 403);
  }

  return { email: user.email };
};

const performAcceptInvitation = async (
  invitation: IInvitationDocument,
  userId: string,
  userEmail: string
): Promise<WorkspaceDto> => {
  const { workspaceDto, activity } = await runInTransaction(async (session) => {
    const workspaceQuery = Workspace.findById(invitation.workspace);
    if (session) {
      workspaceQuery.session(session);
    }

    const workspace = await workspaceQuery;
    if (!workspace) {
      throw new AppError('Workspace no longer exists', 404);
    }

    if (isWorkspaceMember(workspace, userId)) {
      throw new AppError('You are already a member of this workspace', 409);
    }

    workspace.members.push({
      user: new Types.ObjectId(userId),
      role: invitation.role,
    });
    await workspace.save(session ? { session } : undefined);

    invitation.status = 'accepted';
    invitation.acceptedBy = new Types.ObjectId(userId);
    invitation.acceptedAt = new Date();
    await invitation.save(session ? { session } : undefined);

    const recordedActivity = await recordActivity({
      workspaceId: workspace._id,
      actorId: userId,
      action: 'member.joined',
      description: `${userEmail} joined the workspace as ${invitation.role}`,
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

const performRejectInvitation = async (
  invitation: IInvitationDocument,
  userId: string,
  userEmail: string
): Promise<InvitationDto> => {
  const { invitationDto, activity, workspaceId } = await runInTransaction(async (session) => {
    invitation.status = 'rejected';
    invitation.rejectedBy = new Types.ObjectId(userId);
    invitation.rejectedAt = new Date();
    await invitation.save(session ? { session } : undefined);

    let recordedActivity = null;
    const workspaceExists = await Workspace.exists({ _id: invitation.workspace });
    if (workspaceExists) {
      recordedActivity = await recordActivity({
        workspaceId: invitation.workspace,
        actorId: userId,
        action: 'member.invitation_rejected',
        description: `${userEmail} declined the workspace invitation`,
        session,
      });
    }

    return {
      invitationDto: toInvitationDto(invitation),
      activity: recordedActivity,
      workspaceId: invitation.workspace.toString(),
    };
  });

  if (activity) {
    emitWorkspaceEvent(workspaceId, 'activity:created', {
      workspaceId,
      activity,
    });
  }

  return invitationDto;
};

export const getMyPendingInvitations = async (
  userId: string
): Promise<PendingInvitationListResult> => {
  const user = await User.findById(userId).select('email').lean();
  if (!user) {
    throw new AppError('User no longer exists', 401);
  }

  const normalizedEmail = user.email.trim().toLowerCase();
  const invitations = await Invitation.find({
    email: normalizedEmail,
    status: 'pending',
    expiresAt: { $gt: new Date() },
  })
    .populate('workspace', 'name description members')
    .populate('invitedBy', 'name email')
    .sort({ createdAt: -1 })
    .lean();

  const items: PendingInvitationDto[] = [];

  for (const inv of invitations) {
    const ws = inv.workspace as unknown as {
      _id: Types.ObjectId;
      name: string;
      description?: string;
      members?: Array<{ user: Types.ObjectId }>;
    } | null;

    if (!ws || !ws._id) {
      continue;
    }

    const alreadyMember = ws.members?.some((m) => m.user.toString() === userId) ?? false;
    if (alreadyMember) {
      continue;
    }

    const inviter = inv.invitedBy as unknown as {
      _id: Types.ObjectId;
      name: string;
      email: string;
    } | null;

    items.push({
      id: inv._id.toString(),
      workspace: {
        id: ws._id.toString(),
        name: ws.name,
        description: ws.description ?? '',
      },
      email: inv.email,
      role: inv.role,
      invitedBy: inviter?._id
        ? {
            id: inviter._id.toString(),
            name: inviter.name,
            email: inviter.email,
          }
        : null,
      status: inv.status,
      expiresAt: inv.expiresAt,
      createdAt: inv.createdAt,
      updatedAt: inv.updatedAt,
    });
  }

  return { invitations: items };
};

export const acceptInvitation = async (
  rawToken: string,
  userId: string
): Promise<WorkspaceDto> => {
  const normalizedToken = rawToken.trim();
  if (!normalizedToken) {
    throw new AppError('Invitation token is required', 400);
  }

  const tokenHash = hashInvitationToken(normalizedToken);
  const invitation = await Invitation.findOne({ tokenHash });
  const user = await ensureValidPendingInvitationForUser(invitation, userId);

  return performAcceptInvitation(invitation!, userId, user.email);
};

export const acceptInvitationById = async (
  invitationId: string,
  userId: string
): Promise<WorkspaceDto> => {
  assertValidObjectId(invitationId, 'invitation ID');

  const invitation = await Invitation.findById(invitationId);
  const user = await ensureValidPendingInvitationForUser(invitation, userId);

  return performAcceptInvitation(invitation!, userId, user.email);
};

export const rejectInvitation = async (
  rawToken: string,
  userId: string
): Promise<InvitationDto> => {
  const normalizedToken = rawToken.trim();
  if (!normalizedToken) {
    throw new AppError('Invitation token is required', 400);
  }

  const tokenHash = hashInvitationToken(normalizedToken);
  const invitation = await Invitation.findOne({ tokenHash });
  const user = await ensureValidPendingInvitationForUser(invitation, userId);

  return performRejectInvitation(invitation!, userId, user.email);
};

export const rejectInvitationById = async (
  invitationId: string,
  userId: string
): Promise<InvitationDto> => {
  assertValidObjectId(invitationId, 'invitation ID');

  const invitation = await Invitation.findById(invitationId);
  const user = await ensureValidPendingInvitationForUser(invitation, userId);

  return performRejectInvitation(invitation!, userId, user.email);
};
