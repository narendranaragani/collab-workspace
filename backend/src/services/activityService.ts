import { ClientSession, Types } from 'mongoose';
import { ACTIVITY_ACTIONS, Activity, ActivityAction } from '../models/Activity';
import { User } from '../models/User';
import {
  buildPaginationMeta,
  PaginationMeta,
  parsePagination,
} from '../utils/validation';
import { requireWorkspaceAccess } from './workspaceAccessService';

export interface RecordActivityInput {
  workspaceId: string | Types.ObjectId;
  projectId?: string | Types.ObjectId | null;
  taskId?: string | Types.ObjectId | null;
  actorId: string | Types.ObjectId;
  action: ActivityAction;
  description: string;
  session?: ClientSession;
}

export interface ActivityActorDto {
  id: string;
  name: string;
  email: string;
}

export interface ActivityDto {
  id: string;
  workspace: string;
  project: string | null;
  task: string | null;
  actor: ActivityActorDto | string;
  action: ActivityAction;
  description: string;
  createdAt: Date;
}

export interface ActivityListResult {
  activities: ActivityDto[];
  pagination: PaginationMeta;
}

interface PopulatedActor {
  _id: Types.ObjectId;
  name: string;
  email: string;
}

export const recordActivity = async ({
  workspaceId,
  projectId = null,
  taskId = null,
  actorId,
  action,
  description,
  session,
}: RecordActivityInput): Promise<ActivityDto> => {
  const [created] = await Activity.create(
    [
      {
        workspace: workspaceId,
        project: projectId ?? null,
        task: taskId ?? null,
        actor: actorId,
        action,
        description,
      },
    ],
    session ? { session } : undefined
  );

  const actorQuery = User.findById(actorId).select('name email');
  if (session) {
    actorQuery.session(session);
  }
  const actorUser = await actorQuery.lean();

  const actor: ActivityActorDto | string = actorUser
    ? {
        id: actorUser._id.toString(),
        name: actorUser.name,
        email: actorUser.email,
      }
    : actorId.toString();

  return {
    id: created._id.toString(),
    workspace: created.workspace.toString(),
    project: created.project ? created.project.toString() : null,
    task: created.task ? created.task.toString() : null,
    actor,
    action: created.action,
    description: created.description,
    createdAt: created.createdAt,
  };
};

export const ACTIVITY_CATEGORIES = ['workspace', 'member', 'project', 'task'] as const;
export type ActivityCategory = (typeof ACTIVITY_CATEGORIES)[number];

export const getWorkspaceActivities = async (
  workspaceId: string,
  userId: string,
  query: { page?: unknown; limit?: unknown; category?: unknown }
): Promise<ActivityListResult> => {
  await requireWorkspaceAccess(workspaceId, userId);

  const { page, limit, skip } = parsePagination(query);
  const filter: Record<string, unknown> = { workspace: workspaceId };

  if (
    typeof query.category === 'string' &&
    ACTIVITY_CATEGORIES.includes(query.category as ActivityCategory)
  ) {
    const prefix = `${query.category}.`;
    const matchingActions = ACTIVITY_ACTIONS.filter((action) => action.startsWith(prefix));
    filter.action = { $in: matchingActions };
  }

  const [rows, total] = await Promise.all([
    Activity.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate<{ actor: PopulatedActor | Types.ObjectId }>('actor', 'name email')
      .lean(),
    Activity.countDocuments(filter),
  ]);

  const activities: ActivityDto[] = rows.map((row) => {
    const actorValue = row.actor;
    const actor: ActivityActorDto | string =
      actorValue && typeof actorValue === 'object' && 'email' in actorValue
        ? {
            id: actorValue._id.toString(),
            name: actorValue.name,
            email: actorValue.email,
          }
        : String(actorValue);

    return {
      id: row._id.toString(),
      workspace: row.workspace.toString(),
      project: row.project ? row.project.toString() : null,
      task: row.task ? row.task.toString() : null,
      actor,
      action: row.action,
      description: row.description,
      createdAt: row.createdAt,
    };
  });

  return {
    activities,
    pagination: buildPaginationMeta(page, limit, total),
  };
};
