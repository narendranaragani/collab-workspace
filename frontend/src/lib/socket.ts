import { io, type Socket } from 'socket.io-client';
import type { ActivityItem } from '../types/activity';
import type { Task, TaskStatus } from '../types/task';

export interface TaskCreatedEvent {
  workspaceId: string;
  projectId: string;
  task: Task;
  actorId: string;
}

export interface TaskUpdatedEvent {
  workspaceId: string;
  projectId: string;
  task: Task;
  actorId: string;
}

export interface TaskMovedEvent {
  workspaceId: string;
  projectId: string;
  task: Task;
  previousStatus: TaskStatus;
  actorId: string;
}

export interface TaskDeletedEvent {
  workspaceId: string;
  projectId: string;
  taskId: string;
  actorId: string;
}

export interface ActivityCreatedEvent {
  workspaceId: string;
  activity: ActivityItem;
}

export interface WorkspaceRemovedEvent {
  workspaceId: string;
}

export interface JoinWorkspaceAck {
  ok: boolean;
  workspaceId?: string;
  error?: string;
}

const resolveSocketUrl = (): string => {
  const explicit = import.meta.env.VITE_SOCKET_URL?.trim();
  if (explicit) {
    return explicit.replace(/\/+$/, '');
  }

  const apiBase =
    import.meta.env.VITE_API_BASE_URL?.trim() || 'http://localhost:5000/api';
  return apiBase.replace(/\/api\/?$/, '').replace(/\/+$/, '');
};

let socketInstance: Socket | null = null;
let socketToken: string | null = null;

export const acquireSocket = (token: string): Socket => {
  if (socketInstance && socketToken === token) {
    if (!socketInstance.connected) {
      socketInstance.connect();
    }
    return socketInstance;
  }

  if (socketInstance) {
    socketInstance.removeAllListeners();
    socketInstance.disconnect();
  }

  socketToken = token;
  socketInstance = io(resolveSocketUrl(), {
    auth: { token },
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10000,
  });

  return socketInstance;
};

export const getSocket = (): Socket | null => socketInstance;

export const releaseSocket = (): void => {
  if (!socketInstance) {
    return;
  }

  socketInstance.removeAllListeners();
  socketInstance.disconnect();
  socketInstance = null;
  socketToken = null;
};
