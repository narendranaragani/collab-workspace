import type { PaginationMeta } from './workspace';

export const TASK_STATUSES = ['todo', 'in_progress', 'review', 'done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  review: 'Review',
  done: 'Done',
};

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
};

export const TASK_COMMENT_KINDS = ['comment', 'note', 'blocker'] as const;
export type TaskCommentKind = (typeof TASK_COMMENT_KINDS)[number];

export interface TaskComment {
  id: string;
  author: string;
  authorName: string;
  body: string;
  kind: TaskCommentKind;
  createdAt: string;
}

export interface TaskChecklistItem {
  id?: string;
  text: string;
  done: boolean;
}

export interface Task {
  labels: string[];
  checklist: TaskChecklistItem[];
  id: string;
  title: string;
  description: string;
  implementationNotes: string;
  blockerNote: string;
  comments: TaskComment[];
  project: string;
  workspace: string;
  assignedTo: string | null;
  createdBy: string;
  status: TaskStatus;
  priority: TaskPriority;
  position: number;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TaskFilters {
  status?: TaskStatus | 'all';
  priority?: TaskPriority | 'all';
  assignedTo?: string | 'all';
  sortBy?: 'position' | 'dueDate' | 'createdAt';
  order?: 'asc' | 'desc';
}

export interface CreateTaskPayload {
  title: string;
  description?: string;
  implementationNotes?: string;
  blockerNote?: string;
  assignedTo?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string | null;
  labels?: string[];
  checklist?: TaskChecklistItem[];
}

export interface UpdateTaskPayload {
  title?: string;
  description?: string;
  implementationNotes?: string;
  blockerNote?: string;
  assignedTo?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string | null;
  labels?: string[];
  checklist?: TaskChecklistItem[];
}

export interface AddTaskCommentPayload {
  body: string;
  kind?: TaskCommentKind;
}

export interface TaskListResponse {
  success: boolean;
  data: {
    tasks: Task[];
    pagination: PaginationMeta;
  };
}

export interface TaskDetailResponse {
  success: boolean;
  message?: string;
  data: {
    task: Task;
  };
}

export interface DeleteTaskResponse {
  success: boolean;
  message: string;
}

export interface BoardFilters {
  priority?: TaskPriority | 'all';
  assignedTo?: string | 'all';
}

export interface MoveTaskStatusPayload {
  status: TaskStatus;
  position?: number;
}

export interface KanbanBoardResponse {
  success: boolean;
  data: {
    projectId: string;
    columns: Record<TaskStatus, Task[]>;
  };
}
