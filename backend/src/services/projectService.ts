import { ClientSession, Types } from 'mongoose';
import {
  IProject,
  IProjectDocument,
  PROJECT_STATUSES,
  Project,
  ProjectStatus,
} from '../models/Project';
import { Task } from '../models/Task';
import { IWorkspaceDocument, WorkspaceRole } from '../models/Workspace';
import { AppError } from '../utils/AppError';
import { runInTransaction } from '../utils/transaction';
import {
  assertValidObjectId,
  buildPaginationMeta,
  PaginationMeta,
  parsePagination,
} from '../utils/validation';
import { CreateProjectInput, UpdateProjectInput } from '../validators/projectValidator';
import { emitWorkspaceEvent } from '../socket';
import { deleteConversationData } from './chatService';
import { recordActivity } from './activityService';
import { requireWorkspaceAccess } from './workspaceAccessService';

export interface ProjectDto {
  id: string;
  name: string;
  description: string;
  workspace: string;
  createdBy: string;
  status: ProjectStatus;
  startDate: Date | null;
  dueDate: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProjectListResult {
  projects: ProjectDto[];
  pagination: PaginationMeta;
}

export interface ProjectAccessContext {
  project: IProjectDocument;
  workspace: IWorkspaceDocument;
  role: WorkspaceRole;
}

type ProjectRecord = Pick<
  IProject,
  | 'name'
  | 'description'
  | 'workspace'
  | 'createdBy'
  | 'status'
  | 'startDate'
  | 'dueDate'
  | 'createdAt'
  | 'updatedAt'
> & {
  _id: Types.ObjectId;
};

const toProjectDto = (project: ProjectRecord): ProjectDto => ({
  id: project._id.toString(),
  name: project.name,
  description: project.description ?? '',
  workspace: project.workspace.toString(),
  createdBy: project.createdBy.toString(),
  status: project.status,
  startDate: project.startDate ?? null,
  dueDate: project.dueDate ?? null,
  createdAt: project.createdAt,
  updatedAt: project.updatedAt,
});

export const requireProjectAccess = async (
  projectId: string,
  userId: string,
  allowedRoles?: readonly WorkspaceRole[],
  session?: ClientSession
): Promise<ProjectAccessContext> => {
  assertValidObjectId(projectId, 'project ID');

  const query = Project.findById(projectId);
  if (session) {
    query.session(session);
  }

  const project = await query;
  if (!project) {
    throw new AppError('Project not found', 404);
  }

  const { workspace, role } = await requireWorkspaceAccess(
    project.workspace.toString(),
    userId,
    allowedRoles,
    session
  );

  return { project, workspace, role };
};

export const createProject = async (
  workspaceId: string,
  userId: string,
  input: CreateProjectInput
): Promise<ProjectDto> => {
  const { projectDto, activity } = await runInTransaction(async (session) => {
    const { workspace } = await requireWorkspaceAccess(
      workspaceId,
      userId,
      ['owner', 'admin'],
      session
    );

    const [project] = await Project.create(
      [
        {
          name: input.name,
          description: input.description ?? '',
          workspace: workspace._id,
          createdBy: userId,
          status: input.status ?? 'active',
          startDate: input.startDate ?? null,
          dueDate: input.dueDate ?? null,
        },
      ],
      session ? { session } : undefined
    );

    const recordedActivity = await recordActivity({
      workspaceId: workspace._id,
      projectId: project._id,
      actorId: userId,
      action: 'project.created',
      description: `Project "${project.name}" created`,
      session,
    });

    return {
      projectDto: toProjectDto(project),
      activity: recordedActivity,
    };
  });

  emitWorkspaceEvent(projectDto.workspace, 'activity:created', {
    workspaceId: projectDto.workspace,
    activity,
  });

  return projectDto;
};

export const getWorkspaceProjects = async (
  workspaceId: string,
  userId: string,
  query: { page?: unknown; limit?: unknown; status?: unknown }
): Promise<ProjectListResult> => {
  await requireWorkspaceAccess(workspaceId, userId);

  const { page, limit, skip } = parsePagination(query);
  const filter: Record<string, unknown> = { workspace: workspaceId };

  if (
    typeof query.status === 'string' &&
    PROJECT_STATUSES.includes(query.status as ProjectStatus)
  ) {
    filter.status = query.status;
  }

  const [projects, total] = await Promise.all([
    Project.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Project.countDocuments(filter),
  ]);

  return {
    projects: projects.map(toProjectDto),
    pagination: buildPaginationMeta(page, limit, total),
  };
};

export const getProjectById = async (projectId: string, userId: string): Promise<ProjectDto> => {
  const { project } = await requireProjectAccess(projectId, userId);
  return toProjectDto(project);
};

export const updateProject = async (
  projectId: string,
  userId: string,
  input: UpdateProjectInput
): Promise<ProjectDto> => {
  const { projectDto, activity } = await runInTransaction(async (session) => {
    const { project } = await requireProjectAccess(
      projectId,
      userId,
      ['owner', 'admin'],
      session
    );

    const nextStartDate =
      input.startDate !== undefined ? input.startDate : project.startDate ?? null;
    const nextDueDate = input.dueDate !== undefined ? input.dueDate : project.dueDate ?? null;

    if (nextStartDate && nextDueDate && nextDueDate.getTime() < nextStartDate.getTime()) {
      throw new AppError('Due date cannot be earlier than start date', 400);
    }

    if (input.name !== undefined) {
      project.name = input.name;
    }
    if (input.description !== undefined) {
      project.description = input.description;
    }
    if (input.status !== undefined) {
      project.status = input.status;
    }
    if (input.startDate !== undefined) {
      project.startDate = input.startDate;
    }
    if (input.dueDate !== undefined) {
      project.dueDate = input.dueDate;
    }

    await project.save(session ? { session } : undefined);

    const recordedActivity = await recordActivity({
      workspaceId: project.workspace,
      projectId: project._id,
      actorId: userId,
      action: 'project.updated',
      description: `Project "${project.name}" updated`,
      session,
    });

    return {
      projectDto: toProjectDto(project),
      activity: recordedActivity,
    };
  });

  emitWorkspaceEvent(projectDto.workspace, 'activity:created', {
    workspaceId: projectDto.workspace,
    activity,
  });

  return projectDto;
};

export const deleteProject = async (projectId: string, userId: string): Promise<void> => {
  const { workspaceId, activity } = await runInTransaction(async (session) => {
    const { project } = await requireProjectAccess(
      projectId,
      userId,
      ['owner', 'admin'],
      session
    );
    const sessionOpts = session ? { session } : undefined;

    await Task.deleteMany({ project: project._id }, sessionOpts);
    await Project.deleteOne({ _id: project._id }, sessionOpts);

    const recordedActivity = await recordActivity({
      workspaceId: project.workspace,
      projectId: project._id,
      actorId: userId,
      action: 'project.deleted',
      description: `Project "${project.name}" deleted`,
      session,
    });

    return {
      workspaceId: project.workspace.toString(),
      activity: recordedActivity,
    };
  });

  await deleteConversationData({ project: projectId });

  emitWorkspaceEvent(workspaceId, 'activity:created', {
    workspaceId,
    activity,
  });
};
