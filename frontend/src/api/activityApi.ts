import type { ActivityListResponse, ActivityQueryParams } from '../types/activity';
import { apiClient } from './client';

export const fetchWorkspaceActivities = (
  workspaceId: string,
  params: ActivityQueryParams = {}
): Promise<ActivityListResponse> => {
  const searchParams = new URLSearchParams();

  if (params.page) {
    searchParams.set('page', String(params.page));
  }
  if (params.limit) {
    searchParams.set('limit', String(params.limit));
  }
  if (params.category && params.category !== 'all') {
    searchParams.set('category', params.category);
  }

  const query = searchParams.toString();
  return apiClient<ActivityListResponse>(
    `/workspaces/${workspaceId}/activities${query ? `?${query}` : ''}`
  );
};
