export type ActivityCategory = 'all' | 'workspace' | 'member' | 'project' | 'task';

export type ActivityAction =
  | 'workspace.created'
  | 'workspace.updated'
  | 'workspace.deleted'
  | 'member.invited'
  | 'member.joined'
  | 'member.invitation_rejected'
  | 'member.removed'
  | 'member.role_updated'
  | 'project.created'
  | 'project.updated'
  | 'project.deleted'
  | 'task.created'
  | 'task.updated'
  | 'task.deleted'
  | 'task.status_changed';

export interface ActivityActor {
  id: string;
  name: string;
  email: string;
}

export interface ActivityItem {
  id: string;
  workspace: string;
  project: string | null;
  task: string | null;
  actor: ActivityActor | string;
  action: ActivityAction;
  description: string;
  createdAt: string;
}

export interface ActivityQueryParams {
  page?: number;
  limit?: number;
  category?: ActivityCategory;
}

export interface ActivityListResponse {
  success: boolean;
  data: {
    activities: ActivityItem[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  };
}
