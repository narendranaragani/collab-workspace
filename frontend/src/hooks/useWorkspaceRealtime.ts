import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import {
  type ActivityCreatedEvent,
  type JoinWorkspaceAck,
  type TaskCreatedEvent,
  type TaskDeletedEvent,
  type TaskMovedEvent,
  type TaskUpdatedEvent,
  type WorkspaceRemovedEvent,
  acquireSocket,
  getSocket,
  releaseSocket,
} from '../lib/socket';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { setActiveWorkspaceId } from '../store/workspaceSlice';
import type { KanbanBoardResponse, TaskDetailResponse, TaskListResponse } from '../types/task';
import { activityKeys } from './useActivities';
import { projectKeys } from './useProjects';
import { taskKeys } from './useTasks';
import { workspaceKeys } from './useWorkspaces';

export const useWorkspaceRealtime = (workspaceId: string | null, enabled = true) => {
  const queryClient = useQueryClient();
  const dispatch = useAppDispatch();
  const accessToken = useAppSelector((state) => state.auth.accessToken);

  const desiredWorkspaceRef = useRef<string>(workspaceId ?? '');
  const joinedWorkspaceRef = useRef<string>('');
  const hasConnectedOnceRef = useRef(false);

  useEffect(() => {
    if (!enabled || !accessToken) {
      joinedWorkspaceRef.current = '';
      hasConnectedOnceRef.current = false;
      releaseSocket();
      return;
    }

    const socket = acquireSocket(accessToken);

    const joinDesiredWorkspace = () => {
      const targetId = desiredWorkspaceRef.current;
      if (!targetId) {
        return;
      }

      socket.emit('workspace:join', targetId, (ack?: JoinWorkspaceAck) => {
        if (ack?.ok) {
          joinedWorkspaceRef.current = targetId;
        }
      });
    };

    const handleConnect = () => {
      const isReconnect = hasConnectedOnceRef.current;
      hasConnectedOnceRef.current = true;
      joinDesiredWorkspace();

      if (isReconnect && desiredWorkspaceRef.current) {
        const wsId = desiredWorkspaceRef.current;
        void queryClient.invalidateQueries({ queryKey: activityKeys.workspaceAll(wsId) });
        void queryClient.invalidateQueries({ queryKey: projectKeys.workspaceAll(wsId) });
        void queryClient.invalidateQueries({
          predicate: (query) =>
            query.queryKey[0] === 'projects' || query.queryKey[0] === 'tasks',
        });
      }
    };

    const handleDisconnect = () => {
      joinedWorkspaceRef.current = '';
    };

    const handleTaskCreated = ({ projectId, task }: TaskCreatedEvent) => {
      queryClient.setQueryData<TaskDetailResponse>(taskKeys.detail(task.id), {
        success: true,
        data: { task },
      });
      void queryClient.invalidateQueries({ queryKey: taskKeys.projectAll(projectId) });
      void queryClient.invalidateQueries({ queryKey: taskKeys.boardAll(projectId) });
    };

    const handleTaskUpdated = ({ projectId, task }: TaskUpdatedEvent) => {
      queryClient.setQueryData<TaskDetailResponse>(taskKeys.detail(task.id), (existing) => ({
        success: existing?.success ?? true,
        message: existing?.message,
        data: { task },
      }));

      queryClient.setQueriesData<TaskListResponse>(
        { queryKey: taskKeys.projectAll(projectId) },
        (existing) => {
          if (!existing) return existing;
          return {
            ...existing,
            data: {
              ...existing.data,
              tasks: existing.data.tasks.map((item) => (item.id === task.id ? task : item)),
            },
          };
        }
      );

      queryClient.setQueriesData<KanbanBoardResponse>(
        { queryKey: taskKeys.boardAll(projectId) },
        (existing) => {
          if (!existing) return existing;
          return {
            ...existing,
            data: {
              ...existing.data,
              columns: {
                todo: existing.data.columns.todo.map((t) => (t.id === task.id ? task : t)),
                in_progress: existing.data.columns.in_progress.map((t) =>
                  t.id === task.id ? task : t
                ),
                review: existing.data.columns.review.map((t) => (t.id === task.id ? task : t)),
                done: existing.data.columns.done.map((t) => (t.id === task.id ? task : t)),
              },
            },
          };
        }
      );

      void queryClient.invalidateQueries({ queryKey: taskKeys.projectAll(projectId) });
      void queryClient.invalidateQueries({ queryKey: taskKeys.boardAll(projectId) });
    };

    const handleTaskMoved = ({ projectId, task }: TaskMovedEvent) => {
      queryClient.setQueryData<TaskDetailResponse>(taskKeys.detail(task.id), (existing) => ({
        success: existing?.success ?? true,
        message: existing?.message,
        data: { task },
      }));
      void queryClient.invalidateQueries({ queryKey: taskKeys.boardAll(projectId) });
      void queryClient.invalidateQueries({ queryKey: taskKeys.projectAll(projectId) });
    };

    const handleTaskDeleted = ({ projectId, taskId }: TaskDeletedEvent) => {
      queryClient.removeQueries({ queryKey: taskKeys.detail(taskId) });
      void queryClient.invalidateQueries({ queryKey: taskKeys.projectAll(projectId) });
      void queryClient.invalidateQueries({ queryKey: taskKeys.boardAll(projectId) });
    };

    const handleActivityCreated = ({ workspaceId: eventWsId, activity }: ActivityCreatedEvent) => {
      void queryClient.invalidateQueries({ queryKey: activityKeys.workspaceAll(eventWsId) });

      if (
        activity.action === 'workspace.updated' ||
        activity.action === 'member.joined' ||
        activity.action === 'member.removed' ||
        activity.action === 'member.role_updated'
      ) {
        void queryClient.invalidateQueries({ queryKey: workspaceKeys.detail(eventWsId) });
        void queryClient.invalidateQueries({ queryKey: workspaceKeys.all });
      }

      if (
        activity.action === 'project.created' ||
        activity.action === 'project.updated' ||
        activity.action === 'project.deleted'
      ) {
        void queryClient.invalidateQueries({ queryKey: projectKeys.workspaceAll(eventWsId) });
        if (activity.project) {
          void queryClient.invalidateQueries({ queryKey: projectKeys.detail(activity.project) });
        }
      }
    };

    const handleWorkspaceRemoved = ({ workspaceId: removedWsId }: WorkspaceRemovedEvent) => {
      queryClient.removeQueries({ queryKey: workspaceKeys.detail(removedWsId) });
      void queryClient.invalidateQueries({ queryKey: workspaceKeys.all });
      if (desiredWorkspaceRef.current === removedWsId) {
        joinedWorkspaceRef.current = '';
        dispatch(setActiveWorkspaceId(null));
      }
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('task:created', handleTaskCreated);
    socket.on('task:updated', handleTaskUpdated);
    socket.on('task:moved', handleTaskMoved);
    socket.on('task:deleted', handleTaskDeleted);
    socket.on('activity:created', handleActivityCreated);
    socket.on('workspace:removed', handleWorkspaceRemoved);

    if (socket.connected) {
      hasConnectedOnceRef.current = true;
      joinDesiredWorkspace();
    }

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('task:created', handleTaskCreated);
      socket.off('task:updated', handleTaskUpdated);
      socket.off('task:moved', handleTaskMoved);
      socket.off('task:deleted', handleTaskDeleted);
      socket.off('activity:created', handleActivityCreated);
      socket.off('workspace:removed', handleWorkspaceRemoved);
    };
  }, [accessToken, enabled, queryClient, dispatch]);

  useEffect(() => {
    const nextId = workspaceId ?? '';
    const previousJoinedId = joinedWorkspaceRef.current;
    desiredWorkspaceRef.current = nextId;

    if (!enabled || !accessToken) {
      return;
    }

    const socket = getSocket();
    if (!socket || !socket.connected) {
      return;
    }

    if (previousJoinedId && previousJoinedId !== nextId) {
      socket.emit('workspace:leave', previousJoinedId);
      joinedWorkspaceRef.current = '';
    }

    if (nextId && joinedWorkspaceRef.current !== nextId) {
      socket.emit('workspace:join', nextId, (ack?: JoinWorkspaceAck) => {
        if (ack?.ok) {
          joinedWorkspaceRef.current = nextId;
        }
      });
    }
  }, [workspaceId, accessToken, enabled]);
};
