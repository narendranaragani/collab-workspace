import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApiError } from '../api/client';
import {
  addTaskComment,
  createTask,
  deleteTask,
  fetchProjectBoard,
  fetchProjectTasks,
  fetchTaskById,
  moveTaskStatus,
  updateTask,
} from '../api/taskApi';
import {
  TASK_STATUSES,
  type AddTaskCommentPayload,
  type BoardFilters,
  type CreateTaskPayload,
  type DeleteTaskResponse,
  type KanbanBoardResponse,
  type MoveTaskStatusPayload,
  type Task,
  type TaskDetailResponse,
  type TaskFilters,
  type TaskListResponse,
  type TaskStatus,
  type UpdateTaskPayload,
} from '../types/task';

export const taskKeys = {
  projectAll: (projectId: string) => ['projects', projectId, 'tasks'] as const,
  projectFiltered: (projectId: string, filters: TaskFilters) =>
    ['projects', projectId, 'tasks', filters] as const,
  boardAll: (projectId: string) => ['projects', projectId, 'board'] as const,
  boardFiltered: (projectId: string, filters: BoardFilters) =>
    ['projects', projectId, 'board', filters] as const,
  detail: (taskId: string) => ['tasks', taskId] as const,
};

const shouldRetryTaskQuery = (failureCount: number, error: ApiError): boolean => {
  return (
    error.status !== 400 &&
    error.status !== 401 &&
    error.status !== 403 &&
    error.status !== 404 &&
    failureCount < 1
  );
};

export const useProjectTasks = (projectId: string, filters: TaskFilters = {}) => {
  return useQuery<TaskListResponse, ApiError>({
    queryKey: taskKeys.projectFiltered(projectId, filters),
    queryFn: () => fetchProjectTasks(projectId, filters),
    enabled: Boolean(projectId),
    retry: shouldRetryTaskQuery,
  });
};

export const useProjectBoard = (projectId: string, filters: BoardFilters = {}) => {
  return useQuery<KanbanBoardResponse, ApiError>({
    queryKey: taskKeys.boardFiltered(projectId, filters),
    queryFn: () => fetchProjectBoard(projectId, filters),
    enabled: Boolean(projectId),
    retry: shouldRetryTaskQuery,
  });
};

export const useTask = (taskId: string) => {
  return useQuery<TaskDetailResponse, ApiError>({
    queryKey: taskKeys.detail(taskId),
    queryFn: () => fetchTaskById(taskId),
    enabled: Boolean(taskId),
    retry: shouldRetryTaskQuery,
  });
};

export const useCreateTask = (projectId: string) => {
  const queryClient = useQueryClient();

  return useMutation<TaskDetailResponse, ApiError, CreateTaskPayload>({
    mutationFn: (payload) => createTask(projectId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: taskKeys.projectAll(projectId) });
      void queryClient.invalidateQueries({ queryKey: taskKeys.boardAll(projectId) });
      void queryClient.invalidateQueries({ predicate: (q) => q.queryKey[2] === 'activities' });
    },
  });
};

export const useUpdateTask = (projectId?: string) => {
  const queryClient = useQueryClient();

  return useMutation<
    TaskDetailResponse,
    ApiError,
    { taskId: string; payload: UpdateTaskPayload },
    {
      previousDetail?: TaskDetailResponse;
      previousLists: Array<[readonly unknown[], TaskListResponse | undefined]>;
      targetProjectId?: string;
    }
  >({
    mutationFn: ({ taskId, payload }) => updateTask(taskId, payload),
    onMutate: async ({ taskId, payload }) => {
      await queryClient.cancelQueries({ queryKey: taskKeys.detail(taskId) });

      const previousDetail = queryClient.getQueryData<TaskDetailResponse>(taskKeys.detail(taskId));
      const targetProjectId = projectId ?? previousDetail?.data.task.project;

      if (targetProjectId) {
        await queryClient.cancelQueries({ queryKey: taskKeys.projectAll(targetProjectId) });
      }

      const previousLists = targetProjectId
        ? queryClient.getQueriesData<TaskListResponse>({
            queryKey: taskKeys.projectAll(targetProjectId),
          })
        : [];

      if (previousDetail) {
        queryClient.setQueryData<TaskDetailResponse>(taskKeys.detail(taskId), {
          ...previousDetail,
          data: {
            task: {
              ...previousDetail.data.task,
              ...payload,
            },
          },
        });
      }

      if (targetProjectId) {
        queryClient.setQueriesData<TaskListResponse>(
          { queryKey: taskKeys.projectAll(targetProjectId) },
          (old) => {
            if (!old) return old;
            return {
              ...old,
              data: {
                ...old.data,
                tasks: old.data.tasks.map((task) =>
                  task.id === taskId ? { ...task, ...payload } : task
                ),
              },
            };
          }
        );
      }

      return { previousDetail, previousLists, targetProjectId };
    },
    onError: (_err, { taskId }, context) => {
      if (context?.previousDetail) {
        queryClient.setQueryData(taskKeys.detail(taskId), context.previousDetail);
      }
      if (context?.previousLists) {
        for (const [key, snapshot] of context.previousLists) {
          queryClient.setQueryData(key, snapshot);
        }
      }
    },
    onSuccess: (response, { taskId }) => {
      queryClient.setQueryData(taskKeys.detail(taskId), response);
    },
    onSettled: (_data, _error, { taskId }, context) => {
      void queryClient.invalidateQueries({ queryKey: taskKeys.detail(taskId) });
      const resolvedProjectId = projectId ?? context?.targetProjectId;
      if (resolvedProjectId) {
        void queryClient.invalidateQueries({ queryKey: taskKeys.projectAll(resolvedProjectId) });
        void queryClient.invalidateQueries({ queryKey: taskKeys.boardAll(resolvedProjectId) });
      }
      void queryClient.invalidateQueries({ predicate: (q) => q.queryKey[2] === 'activities' });
    },
  });
};

const applyBoardMove = (
  columns: Record<TaskStatus, Task[]>,
  taskId: string,
  targetStatus: TaskStatus,
  requestedPosition?: number
): Record<TaskStatus, Task[]> => {
  let movingTask: Task | null = null;
  const nextColumns: Record<TaskStatus, Task[]> = {
    todo: [],
    in_progress: [],
    review: [],
    done: [],
  };

  for (const status of TASK_STATUSES) {
    nextColumns[status] = columns[status].filter((t) => {
      if (t.id === taskId) {
        movingTask = t;
        return false;
      }
      return true;
    });
  }

  if (!movingTask) {
    return columns;
  }

  const targetList = [...nextColumns[targetStatus]];
  const insertAt =
    requestedPosition !== undefined
      ? Math.min(Math.max(requestedPosition, 0), targetList.length)
      : targetList.length;

  targetList.splice(insertAt, 0, {
    ...(movingTask as Task),
    status: targetStatus,
    position: insertAt,
  });

  nextColumns[targetStatus] = targetList.map((t, index) => ({ ...t, position: index }));

  for (const status of TASK_STATUSES) {
    if (status !== targetStatus) {
      nextColumns[status] = nextColumns[status].map((t, index) => ({ ...t, position: index }));
    }
  }

  return nextColumns;
};

export const useMoveTaskStatus = (projectId: string) => {
  const queryClient = useQueryClient();

  return useMutation<
    TaskDetailResponse,
    ApiError,
    { taskId: string; payload: MoveTaskStatusPayload },
    {
      previousBoards: Array<[readonly unknown[], KanbanBoardResponse | undefined]>;
    }
  >({
    mutationFn: ({ taskId, payload }) => moveTaskStatus(taskId, payload),
    onMutate: async ({ taskId, payload }) => {
      await queryClient.cancelQueries({ queryKey: taskKeys.boardAll(projectId) });

      const previousBoards = queryClient.getQueriesData<KanbanBoardResponse>({
        queryKey: taskKeys.boardAll(projectId),
      });

      queryClient.setQueriesData<KanbanBoardResponse>(
        { queryKey: taskKeys.boardAll(projectId) },
        (old) => {
          if (!old) return old;
          return {
            ...old,
            data: {
              ...old.data,
              columns: applyBoardMove(
                old.data.columns,
                taskId,
                payload.status,
                payload.position
              ),
            },
          };
        }
      );

      return { previousBoards };
    },
    onError: (_error, _vars, context) => {
      if (context?.previousBoards) {
        for (const [key, snapshot] of context.previousBoards) {
          queryClient.setQueryData(key, snapshot);
        }
      }
    },
    onSuccess: (response, { taskId }) => {
      queryClient.setQueryData(taskKeys.detail(taskId), response);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: taskKeys.boardAll(projectId) });
      void queryClient.invalidateQueries({ queryKey: taskKeys.projectAll(projectId) });
      void queryClient.invalidateQueries({ predicate: (q) => q.queryKey[2] === 'activities' });
    },
  });
};

export const useDeleteTask = (projectId?: string) => {
  const queryClient = useQueryClient();

  return useMutation<
    DeleteTaskResponse,
    ApiError,
    string,
    {
      previousLists: Array<[readonly unknown[], TaskListResponse | undefined]>;
      previousBoards: Array<[readonly unknown[], KanbanBoardResponse | undefined]>;
    }
  >({
    mutationFn: deleteTask,
    onMutate: async (taskId) => {
      if (!projectId) {
        return { previousLists: [], previousBoards: [] };
      }

      await Promise.all([
        queryClient.cancelQueries({ queryKey: taskKeys.projectAll(projectId) }),
        queryClient.cancelQueries({ queryKey: taskKeys.boardAll(projectId) }),
      ]);

      const previousLists = queryClient.getQueriesData<TaskListResponse>({
        queryKey: taskKeys.projectAll(projectId),
      });
      const previousBoards = queryClient.getQueriesData<KanbanBoardResponse>({
        queryKey: taskKeys.boardAll(projectId),
      });

      queryClient.setQueriesData<TaskListResponse>(
        { queryKey: taskKeys.projectAll(projectId) },
        (old) => {
          if (!old) return old;
          return {
            ...old,
            data: {
              ...old.data,
              tasks: old.data.tasks.filter((task) => task.id !== taskId),
            },
          };
        }
      );

      queryClient.setQueriesData<KanbanBoardResponse>(
        { queryKey: taskKeys.boardAll(projectId) },
        (old) => {
          if (!old) return old;
          const nextCols: Record<TaskStatus, Task[]> = {
            todo: old.data.columns.todo.filter((t) => t.id !== taskId),
            in_progress: old.data.columns.in_progress.filter((t) => t.id !== taskId),
            review: old.data.columns.review.filter((t) => t.id !== taskId),
            done: old.data.columns.done.filter((t) => t.id !== taskId),
          };
          return {
            ...old,
            data: { ...old.data, columns: nextCols },
          };
        }
      );

      return { previousLists, previousBoards };
    },
    onError: (_err, _taskId, context) => {
      if (context?.previousLists) {
        for (const [key, snapshot] of context.previousLists) {
          queryClient.setQueryData(key, snapshot);
        }
      }
      if (context?.previousBoards) {
        for (const [key, snapshot] of context.previousBoards) {
          queryClient.setQueryData(key, snapshot);
        }
      }
    },
    onSuccess: (_res, taskId) => {
      queryClient.removeQueries({ queryKey: taskKeys.detail(taskId) });
      if (projectId) {
        void queryClient.invalidateQueries({ queryKey: taskKeys.projectAll(projectId) });
        void queryClient.invalidateQueries({ queryKey: taskKeys.boardAll(projectId) });
      }
      void queryClient.invalidateQueries({ predicate: (q) => q.queryKey[2] === 'activities' });
    },
  });
};

export const useAddTaskComment = (projectId?: string) => {
  const queryClient = useQueryClient();

  return useMutation<
    TaskDetailResponse,
    ApiError,
    { taskId: string; payload: AddTaskCommentPayload }
  >({
    mutationFn: ({ taskId, payload }) => addTaskComment(taskId, payload),
    onSuccess: (response, { taskId }) => {
      queryClient.setQueryData(taskKeys.detail(taskId), response);
      const resolvedProjectId = projectId ?? response.data.task.project;
      if (resolvedProjectId) {
        void queryClient.invalidateQueries({ queryKey: taskKeys.projectAll(resolvedProjectId) });
        void queryClient.invalidateQueries({ queryKey: taskKeys.boardAll(resolvedProjectId) });
      }
      void queryClient.invalidateQueries({ predicate: (q) => q.queryKey[2] === 'activities' });
    },
  });
};
