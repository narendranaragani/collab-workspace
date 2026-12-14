import type {
  AddTaskCommentPayload,
  BoardFilters,
  CreateTaskPayload,
  DeleteTaskResponse,
  KanbanBoardResponse,
  MoveTaskStatusPayload,
  TaskDetailResponse,
  TaskFilters,
  TaskListResponse,
  UpdateTaskPayload,
} from '../types/task';
import { apiClient } from './client';

export const fetchProjectTasks = (
  projectId: string,
  filters: TaskFilters = {}
): Promise<TaskListResponse> => {
  const params = new URLSearchParams();

  if (filters.status && filters.status !== 'all') {
    params.set('status', filters.status);
  }
  if (filters.priority && filters.priority !== 'all') {
    params.set('priority', filters.priority);
  }
  if (filters.assignedTo && filters.assignedTo !== 'all') {
    params.set('assignedTo', filters.assignedTo);
  }
  if (filters.sortBy) {
    params.set('sortBy', filters.sortBy);
  }
  if (filters.order) {
    params.set('order', filters.order);
  }

  const queryString = params.toString();
  const suffix = queryString ? `?${queryString}` : '';
  return apiClient<TaskListResponse>(`/projects/${projectId}/tasks${suffix}`);
};

export const createTask = (
  projectId: string,
  payload: CreateTaskPayload
): Promise<TaskDetailResponse> => {
  return apiClient<TaskDetailResponse>(`/projects/${projectId}/tasks`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
};

export const fetchTaskById = (taskId: string): Promise<TaskDetailResponse> => {
  return apiClient<TaskDetailResponse>(`/tasks/${taskId}`);
};

export const updateTask = (
  taskId: string,
  payload: UpdateTaskPayload
): Promise<TaskDetailResponse> => {
  return apiClient<TaskDetailResponse>(`/tasks/${taskId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
};

export const deleteTask = (taskId: string): Promise<DeleteTaskResponse> => {
  return apiClient<DeleteTaskResponse>(`/tasks/${taskId}`, {
    method: 'DELETE',
  });
};

export const fetchProjectBoard = (
  projectId: string,
  filters: BoardFilters = {}
): Promise<KanbanBoardResponse> => {
  const params = new URLSearchParams();

  if (filters.priority && filters.priority !== 'all') {
    params.set('priority', filters.priority);
  }
  if (filters.assignedTo && filters.assignedTo !== 'all') {
    params.set('assignedTo', filters.assignedTo);
  }

  const queryString = params.toString();
  const suffix = queryString ? `?${queryString}` : '';
  return apiClient<KanbanBoardResponse>(`/projects/${projectId}/board${suffix}`);
};

export const moveTaskStatus = (
  taskId: string,
  payload: MoveTaskStatusPayload
): Promise<TaskDetailResponse> => {
  return apiClient<TaskDetailResponse>(`/tasks/${taskId}/status`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
};

export const addTaskComment = (
  taskId: string,
  payload: AddTaskCommentPayload
): Promise<TaskDetailResponse> => {
  return apiClient<TaskDetailResponse>(`/tasks/${taskId}/comments`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
};
