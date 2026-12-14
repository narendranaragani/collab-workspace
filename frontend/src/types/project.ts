import type { PaginationMeta } from './workspace';

export const PROJECT_STATUSES = [
  'planning',
  'active',
  'on_hold',
  'completed',
  'archived',
] as const;

export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  planning: 'Planning',
  active: 'Active',
  on_hold: 'On Hold',
  completed: 'Completed',
  archived: 'Archived',
};

export interface Project {
  id: string;
  name: string;
  description: string;
  workspace: string;
  createdBy: string;
  status: ProjectStatus;
  startDate: string | null;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateProjectPayload {
  name: string;
  description?: string;
  status?: ProjectStatus;
  startDate?: string | null;
  dueDate?: string | null;
}

export interface UpdateProjectPayload {
  name?: string;
  description?: string;
  status?: ProjectStatus;
  startDate?: string | null;
  dueDate?: string | null;
}

export interface ProjectListResponse {
  success: boolean;
  data: {
    projects: Project[];
    pagination: PaginationMeta;
  };
}

export interface ProjectDetailResponse {
  success: boolean;
  message?: string;
  data: {
    project: Project;
  };
}

export interface DeleteProjectResponse {
  success: boolean;
  message: string;
}
