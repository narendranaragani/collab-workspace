import { ClientSession, Types } from 'mongoose';
import {
  ITask,
  ITaskComment,
  ITaskDocument,
  TASK_PRIORITIES,
  TASK_STATUSES,
  Task,
  TaskCommentKind,
  TaskPriority,
  TaskStatus,
} from '../models/Task';
import { User } from '../models/User';
import { IWorkspaceDocument, WorkspaceRole } from '../models/Workspace';
import { AppError } from '../utils/AppError';
import { runInTransaction } from '../utils/transaction';
import {
  assertValidObjectId,
  buildPaginationMeta,
  PaginationMeta,
  parsePagination,
} from '../utils/validation';
import {
  AddTaskCommentInput,
  CreateTaskInput,
  UpdateTaskInput,
  UpdateTaskStatusInput,
} from '../validators/taskValidator';
import { emitWorkspaceEvent } from '../socket';
import { recordActivity } from './activityService';
import { requireProjectAccess } from './projectService';
import { isWorkspaceMember, requireWorkspaceAccess } from './workspaceAccessService';

export interface TaskCommentDto {
  id: string;
  author: string;
  authorName: string;
  body: string;
  kind: TaskCommentKind;
  createdAt: Date;
}

export interface TaskChecklistItemDto {
  id: string;
  text: string;
  done: boolean;
}

export interface TaskDto {
  id: string;
  title: string;
  description: string;
  implementationNotes: string;
  blockerNote: string;
  labels: string[];
  checklist: TaskChecklistItemDto[];
  comments: TaskCommentDto[];
  project: string;
  workspace: string;
  assignedTo: string | null;
  createdBy: string;
  status: TaskStatus;
  priority: TaskPriority;
  position: number;
  dueDate: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface TaskListResult {
  tasks: TaskDto[];
  pagination: PaginationMeta;
}

export interface KanbanBoardDto {
  projectId: string;
  columns: Record<TaskStatus, TaskDto[]>;
}

interface TaskAccessContext {
  task: ITaskDocument;
  workspace: IWorkspaceDocument;
  role: WorkspaceRole;
}

type TaskRecord = Pick<
  ITask,
  | 'title'
  | 'description'
  | 'implementationNotes'
  | 'blockerNote'
  | 'labels'
  | 'checklist'
  | 'comments'
  | 'project'
  | 'workspace'
  | 'assignedTo'
  | 'createdBy'
  | 'status'
  | 'priority'
  | 'position'
  | 'dueDate'
  | 'createdAt'
  | 'updatedAt'
> & {
  _id: Types.ObjectId;
};

const toTaskCommentDto = (comment: ITaskComment): TaskCommentDto => ({
  id: comment._id.toString(),
  author: comment.author.toString(),
  authorName: comment.authorName,
  body: comment.body,
  kind: comment.kind ?? 'comment',
  createdAt: comment.createdAt,
});

const toTaskDto = (task: TaskRecord): TaskDto => ({
  id: task._id.toString(),
  title: task.title,
  description: task.description ?? '',
  implementationNotes: task.implementationNotes ?? '',
  blockerNote: task.blockerNote ?? '',
  labels: Array.isArray(task.labels) ? [...task.labels] : [],
  checklist: Array.isArray(task.checklist)
    ? task.checklist.map((item) => ({ id: item._id.toString(), text: item.text, done: item.done }))
    : [],
  comments: Array.isArray(task.comments) ? task.comments.map(toTaskCommentDto) : [],
  project: task.project.toString(),
  workspace: task.workspace.toString(),
  assignedTo: task.assignedTo ? task.assignedTo.toString() : null,
  createdBy: task.createdBy.toString(),
  status: task.status,
  priority: task.priority,
  position: task.position,
  dueDate: task.dueDate ?? null,
  createdAt: task.createdAt,
  updatedAt: task.updatedAt,
});

const assertMemberTaskMutationAllowed = (
  task: ITaskDocument,
  userId: string,
  role: WorkspaceRole,
  options: {
    hasManagementFields?: boolean;
    targetStatus?: TaskStatus;
  }
): void => {
  if (role === 'owner' || role === 'admin') {
    return;
  }

  if (!task.assignedTo || task.assignedTo.toString() !== userId) {
    throw new AppError('Members can only update tasks assigned to them', 403);
  }

  if (options.hasManagementFields) {
    throw new AppError(
      'Members cannot edit task title, description, assignment, priority, or deadlines',
      403
    );
  }

  const { targetStatus } = options;
  if (targetStatus !== undefined) {
    if (targetStatus === 'done' && task.status !== 'done') {
      throw new AppError(
        'Only workspace owners or admins can mark tasks as Done. Submit your task for Review instead.',
        403
      );
    }

    if (task.status === 'done' && targetStatus !== 'done') {
      throw new AppError('Only workspace owners or admins can reopen completed tasks', 403);
    }
  }
};

const validateAssigneeInWorkspace = (
  workspace: IWorkspaceDocument,
  assignedTo: string | null | undefined
): string | null => {
  if (assignedTo === undefined || assignedTo === null || assignedTo === '') {
    return null;
  }

  assertValidObjectId(assignedTo, 'assignee ID');

  if (!isWorkspaceMember(workspace, assignedTo)) {
    throw new AppError('Assignee must be a member of this workspace', 400);
  }

  return assignedTo;
};

const requireTaskAccess = async (
  taskId: string,
  userId: string,
  allowedRoles?: readonly WorkspaceRole[],
  session?: ClientSession
): Promise<TaskAccessContext> => {
  assertValidObjectId(taskId, 'task ID');

  const query = Task.findById(taskId);
  if (session) {
    query.session(session);
  }

  const task = await query;
  if (!task) {
    throw new AppError('Task not found', 404);
  }

  const { workspace, role } = await requireWorkspaceAccess(
    task.workspace.toString(),
    userId,
    allowedRoles,
    session
  );

  return { task, workspace, role };
};

export const createTask = async (
  projectId: string,
  userId: string,
  input: CreateTaskInput
): Promise<TaskDto> => {
  const { taskDto, activity } = await runInTransaction(async (session) => {
    const { project, workspace } = await requireProjectAccess(
      projectId,
      userId,
      ['owner', 'admin'],
      session
    );

    const assignedTo = validateAssigneeInWorkspace(workspace, input.assignedTo);
    const status: TaskStatus = input.status ?? 'todo';
    const sessionOpts = session ? { session } : undefined;

    const position =
      input.position !== undefined
        ? input.position
        : await Task.countDocuments({ project: project._id, status }, sessionOpts);

    const [task] = await Task.create(
      [
        {
          title: input.title,
          description: input.description ?? '',
          implementationNotes: input.implementationNotes ?? '',
          blockerNote: input.blockerNote ?? '',
          labels: input.labels ?? [],
          checklist: (input.checklist ?? []).map(({ text, done }) => ({ text, done })),
          project: project._id,
          workspace: workspace._id,
          assignedTo,
          createdBy: userId,
          status,
          priority: input.priority ?? 'medium',
          position,
          dueDate: input.dueDate ?? null,
        },
      ],
      sessionOpts
    );

    const recordedActivity = await recordActivity({
      workspaceId: workspace._id,
      projectId: project._id,
      taskId: task._id,
      actorId: userId,
      action: 'task.created',
      description: `Task "${task.title}" created`,
      session,
    });

    return {
      taskDto: toTaskDto(task),
      activity: recordedActivity,
    };
  });

  emitWorkspaceEvent(taskDto.workspace, 'task:created', {
    workspaceId: taskDto.workspace,
    projectId: taskDto.project,
    task: taskDto,
    actorId: userId,
  });
  emitWorkspaceEvent(taskDto.workspace, 'activity:created', {
    workspaceId: taskDto.workspace,
    activity,
  });

  return taskDto;
};

export const getProjectTasks = async (
  projectId: string,
  userId: string,
  query: {
    page?: unknown;
    limit?: unknown;
    status?: unknown;
    priority?: unknown;
    assignedTo?: unknown;
    sortBy?: unknown;
    order?: unknown;
  }
): Promise<TaskListResult> => {
  await requireProjectAccess(projectId, userId);

  const { page, limit, skip } = parsePagination(query);
  const filter: Record<string, unknown> = { project: projectId };

  if (typeof query.status === 'string' && TASK_STATUSES.includes(query.status as TaskStatus)) {
    filter.status = query.status;
  }

  if (
    typeof query.priority === 'string' &&
    TASK_PRIORITIES.includes(query.priority as TaskPriority)
  ) {
    filter.priority = query.priority;
  }

  if (typeof query.assignedTo === 'string' && query.assignedTo.trim()) {
    assertValidObjectId(query.assignedTo, 'assignee filter ID');
    filter.assignedTo = query.assignedTo;
  }

  const sortOrder = query.order === 'desc' ? -1 : 1;
  const sortField =
    query.sortBy === 'dueDate' || query.sortBy === 'createdAt' || query.sortBy === 'position'
      ? query.sortBy
      : 'position';

  const sortSpec: Record<string, 1 | -1> =
    sortField === 'position'
      ? { position: 1, createdAt: 1 }
      : { [sortField]: sortOrder, createdAt: -1 };

  const [tasks, total] = await Promise.all([
    Task.find(filter).sort(sortSpec).skip(skip).limit(limit).lean(),
    Task.countDocuments(filter),
  ]);

  return {
    tasks: tasks.map(toTaskDto),
    pagination: buildPaginationMeta(page, limit, total),
  };
};

export const getTaskById = async (taskId: string, userId: string): Promise<TaskDto> => {
  const { task } = await requireTaskAccess(taskId, userId);
  return toTaskDto(task);
};

export const updateTask = async (
  taskId: string,
  userId: string,
  input: UpdateTaskInput
): Promise<TaskDto> => {
  const { taskDto, previousStatus, statusChanged, activity } = await runInTransaction(
    async (session) => {
      const { task, workspace, role } = await requireTaskAccess(
        taskId,
        userId,
        undefined,
        session
      );
      const sessionOpts = session ? { session } : undefined;

      const hasManagementFields =
        input.title !== undefined ||
        input.description !== undefined ||
        input.assignedTo !== undefined ||
        input.priority !== undefined ||
        input.dueDate !== undefined;

      assertMemberTaskMutationAllowed(task, userId, role, {
        hasManagementFields,
        targetStatus: input.status,
      });

      if (input.assignedTo !== undefined) {
        const validAssignee = validateAssigneeInWorkspace(workspace, input.assignedTo);
        task.assignedTo = validAssignee ? new Types.ObjectId(validAssignee) : null;
      }

      const prevStatus = task.status;
      if (input.title !== undefined) {
        task.title = input.title;
      }
      if (input.description !== undefined) {
        task.description = input.description;
      }
      if (input.implementationNotes !== undefined) {
        task.implementationNotes = input.implementationNotes;
      }
      if (input.blockerNote !== undefined) {
        task.blockerNote = input.blockerNote;
      }
      if (input.labels !== undefined) {
        task.labels = input.labels;
      }
      if (input.checklist !== undefined) {
        task.checklist = input.checklist.map(({ id, text, done }) => ({
          ...(id && Types.ObjectId.isValid(id) ? { _id: new Types.ObjectId(id) } : {}),
          text,
          done,
        })) as typeof task.checklist;
      }
      if (input.priority !== undefined) {
        task.priority = input.priority;
      }
      if (input.dueDate !== undefined) {
        task.dueDate = input.dueDate;
      }

      if (input.status !== undefined && input.status !== prevStatus) {
        task.status = input.status;
        task.position =
          input.position !== undefined
            ? input.position
            : await Task.countDocuments(
                { project: task.project, status: input.status, _id: { $ne: task._id } },
                sessionOpts
              );
      } else if (input.position !== undefined) {
        task.position = input.position;
      }

      await task.save(sessionOpts);

      const didStatusChange = input.status !== undefined && input.status !== prevStatus;
      const recordedActivity = await recordActivity({
        workspaceId: task.workspace,
        projectId: task.project,
        taskId: task._id,
        actorId: userId,
        action: didStatusChange ? 'task.status_changed' : 'task.updated',
        description: didStatusChange
          ? `Moved "${task.title}" from ${prevStatus} to ${task.status}`
          : `Task "${task.title}" updated`,
        session,
      });

      return {
        taskDto: toTaskDto(task),
        previousStatus: prevStatus,
        statusChanged: didStatusChange,
        activity: recordedActivity,
      };
    }
  );

  emitWorkspaceEvent(taskDto.workspace, statusChanged ? 'task:moved' : 'task:updated', {
    workspaceId: taskDto.workspace,
    projectId: taskDto.project,
    task: taskDto,
    ...(statusChanged ? { previousStatus } : {}),
    actorId: userId,
  });
  emitWorkspaceEvent(taskDto.workspace, 'activity:created', {
    workspaceId: taskDto.workspace,
    activity,
  });

  return taskDto;
};

export const deleteTask = async (taskId: string, userId: string): Promise<void> => {
  const { workspaceId, projectId, deletedTaskId, activity } = await runInTransaction(
    async (session) => {
      const { task } = await requireTaskAccess(taskId, userId, ['owner', 'admin'], session);
      const sessionOpts = session ? { session } : undefined;

      await Task.deleteOne({ _id: task._id }, sessionOpts);

      const recordedActivity = await recordActivity({
        workspaceId: task.workspace,
        projectId: task.project,
        taskId: task._id,
        actorId: userId,
        action: 'task.deleted',
        description: `Task "${task.title}" deleted`,
        session,
      });

      return {
        workspaceId: task.workspace.toString(),
        projectId: task.project.toString(),
        deletedTaskId: task._id.toString(),
        activity: recordedActivity,
      };
    }
  );

  emitWorkspaceEvent(workspaceId, 'task:deleted', {
    workspaceId,
    projectId,
    taskId: deletedTaskId,
    actorId: userId,
  });
  emitWorkspaceEvent(workspaceId, 'activity:created', {
    workspaceId,
    activity,
  });
};

export const getProjectBoard = async (
  projectId: string,
  userId: string,
  query: { priority?: unknown; assignedTo?: unknown } = {}
): Promise<KanbanBoardDto> => {
  await requireProjectAccess(projectId, userId);

  const filter: Record<string, unknown> = { project: projectId };
  if (
    typeof query.priority === 'string' &&
    TASK_PRIORITIES.includes(query.priority as TaskPriority)
  ) {
    filter.priority = query.priority;
  }
  if (typeof query.assignedTo === 'string' && query.assignedTo.trim()) {
    assertValidObjectId(query.assignedTo, 'assignee filter ID');
    filter.assignedTo = query.assignedTo;
  }

  const tasks = await Task.find(filter).sort({ position: 1, createdAt: 1 }).lean();

  const columns: Record<TaskStatus, TaskDto[]> = {
    todo: [],
    in_progress: [],
    review: [],
    done: [],
  };

  for (const task of tasks) {
    columns[task.status].push(toTaskDto(task));
  }

  return {
    projectId,
    columns,
  };
};

export const moveTaskStatus = async (
  taskId: string,
  userId: string,
  input: UpdateTaskStatusInput
): Promise<TaskDto> => {
  const { taskDto, previousStatus, activity } = await runInTransaction(async (session) => {
    const { task, role } = await requireTaskAccess(taskId, userId, undefined, session);
    const sessionOpts = session ? { session } : undefined;
    const prevStatus = task.status;
    const targetStatus = input.status;

    assertMemberTaskMutationAllowed(task, userId, role, {
      targetStatus,
    });

    const targetColumnQuery = Task.find({
      project: task.project,
      status: targetStatus,
      _id: { $ne: task._id },
    }).sort({ position: 1, createdAt: 1 });

    if (session) {
      targetColumnQuery.session(session);
    }

    const targetSiblings = await targetColumnQuery.lean();
    const targetIndex =
      input.position !== undefined
        ? Math.min(Math.max(input.position, 0), targetSiblings.length)
        : targetSiblings.length;

    const orderedTargetIds = targetSiblings.map((t) => t._id);
    orderedTargetIds.splice(targetIndex, 0, task._id);

    const bulkOps = orderedTargetIds.map((id, idx) => ({
      updateOne: {
        filter: { _id: id },
        update: {
          $set: {
            position: idx,
            ...(id.equals(task._id)
              ? {
                  status: targetStatus,
                  ...(prevStatus !== targetStatus
                    ? { completedAt: targetStatus === 'done' ? new Date() : null }
                    : {}),
                }
              : {}),
          },
        },
      },
    }));

    if (prevStatus !== targetStatus) {
      const sourceQuery = Task.find({
        project: task.project,
        status: prevStatus,
        _id: { $ne: task._id },
      }).sort({ position: 1, createdAt: 1 });

      if (session) {
        sourceQuery.session(session);
      }

      const sourceSiblings = await sourceQuery.lean();
      sourceSiblings.forEach((sibling, idx) => {
        if (sibling.position !== idx) {
          bulkOps.push({
            updateOne: {
              filter: { _id: sibling._id },
              update: { $set: { position: idx } },
            },
          });
        }
      });
    }

    if (bulkOps.length > 0) {
      await Task.bulkWrite(bulkOps, sessionOpts);
    }

    const recordedActivity = await recordActivity({
      workspaceId: task.workspace,
      projectId: task.project,
      taskId: task._id,
      actorId: userId,
      action: 'task.status_changed',
      description: `Moved "${task.title}" from ${prevStatus} to ${targetStatus}`,
      session,
    });

    const refreshedQuery = Task.findById(task._id);
    if (session) {
      refreshedQuery.session(session);
    }
    const updatedTask = await refreshedQuery.lean();
    if (!updatedTask) {
      throw new AppError('Task not found', 404);
    }

    return {
      taskDto: toTaskDto(updatedTask),
      previousStatus: prevStatus,
      activity: recordedActivity,
    };
  });

  emitWorkspaceEvent(taskDto.workspace, 'task:moved', {
    workspaceId: taskDto.workspace,
    projectId: taskDto.project,
    task: taskDto,
    previousStatus,
    actorId: userId,
  });
  emitWorkspaceEvent(taskDto.workspace, 'activity:created', {
    workspaceId: taskDto.workspace,
    activity,
  });

  return taskDto;
};

export const addTaskComment = async (
  taskId: string,
  userId: string,
  input: AddTaskCommentInput
): Promise<TaskDto> => {
  const { taskDto, activity } = await runInTransaction(async (session) => {
    const { task, role } = await requireTaskAccess(taskId, userId, undefined, session);
    const sessionOpts = session ? { session } : undefined;

    const userQuery = User.findById(userId).select('name email');
    if (session) {
      userQuery.session(session);
    }
    const actor = await userQuery.lean();
    if (!actor) {
      throw new AppError('User no longer exists', 401);
    }

    const kind: TaskCommentKind = input.kind ?? 'comment';
    task.comments.push({
      _id: new Types.ObjectId(),
      author: new Types.ObjectId(userId),
      authorName: actor.name || actor.email,
      body: input.body,
      kind,
      createdAt: new Date(),
    });

    if (
      kind === 'blocker' &&
      (role === 'owner' || role === 'admin' || task.assignedTo?.toString() === userId)
    ) {
      task.blockerNote = input.body.slice(0, 1000);
    }

    await task.save(sessionOpts);

    const label =
      kind === 'blocker' ? 'Reported blocker on' : kind === 'note' ? 'Added note to' : 'Commented on';

    const recordedActivity = await recordActivity({
      workspaceId: task.workspace,
      projectId: task.project,
      taskId: task._id,
      actorId: userId,
      action: 'task.updated',
      description: `${label} "${task.title}"`,
      session,
    });

    return {
      taskDto: toTaskDto(task),
      activity: recordedActivity,
    };
  });

  emitWorkspaceEvent(taskDto.workspace, 'task:updated', {
    workspaceId: taskDto.workspace,
    projectId: taskDto.project,
    task: taskDto,
    actorId: userId,
  });
  emitWorkspaceEvent(taskDto.workspace, 'activity:created', {
    workspaceId: taskDto.workspace,
    activity,
  });

  return taskDto;
};
