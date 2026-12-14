import type { ProjectStatus } from './project';
import type { WorkspaceRole } from './workspace';

export type RangePreset = 'all' | '7d' | '30d' | 'custom';
export type Granularity = 'week' | 'month';

export interface OwnerFilters {
  range: RangePreset;
  from: string;
  to: string;
  workspaceId: string;
  projectId: string;
  granularity: Granularity;
}

export interface Counters {
  total: number;
  done: number;
  inProgress: number;
  pending: number;
  overdue: number;
}

export interface OwnerProject extends Counters {
  id: string;
  name: string;
  workspaceId: string;
  workspaceName: string;
  status: ProjectStatus;
  dueDate: string | null;
  completionPercent: number;
}

export interface OwnerWorkspace extends Counters {
  id: string;
  name: string;
  projects: number;
  members: number;
  completionPercent: number;
}

export interface OwnerTeamMember {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  roles: Array<{ workspaceId: string; workspaceName: string; role: WorkspaceRole }>;
  assigned: number;
  completed: number;
  inProgress: number;
  pending: number;
  overdue: number;
  completionPercent: number;
}

export interface OwnerTask {
  id: string;
  title: string;
  status: string;
  priority: string;
  dueDate: string | null;
  projectId: string;
  projectName: string;
  workspaceId: string;
  workspaceName: string;
  assignee: { id: string; name: string } | null;
  blockerNote: string;
}

export interface OwnerAnalytics {
  generatedAt: string;
  filters: {
    range: RangePreset;
    granularity: Granularity;
    workspaceId: string | null;
    projectId: string | null;
    workspaceOptions: Array<{ id: string; name: string }>;
    projectOptions: Array<{ id: string; name: string; workspaceId: string }>;
  };
  kpis: {
    workspaces: number;
    projects: number;
    members: number;
    tasks: number;
    completed: number;
    inProgress: number;
    pending: number;
    overdue: number;
    completionPercent: number;
  };
  statusDistribution: Array<{ status: 'todo' | 'in_progress' | 'done'; count: number }>;
  timeline: Array<{ date: string; completed: number; created: number }>;
  projects: OwnerProject[];
  workspaces: OwnerWorkspace[];
  team: OwnerTeamMember[];
  upcomingDeadlines: OwnerTask[];
  overdueTasks: OwnerTask[];
  attention: {
    projects: Array<OwnerProject & { reasons: string[]; severity: 'high' | 'medium' }>;
    blockedTasks: OwnerTask[];
  };
  recentActivity: Array<{
    id: string;
    action: string;
    description: string;
    actor: string;
    workspaceId: string;
    workspaceName: string;
    projectId: string | null;
    createdAt: string;
  }>;
}

export interface OwnerAnalyticsResponse {
  success: boolean;
  data: OwnerAnalytics;
}
