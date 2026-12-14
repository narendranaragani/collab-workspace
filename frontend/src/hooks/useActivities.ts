import { useQuery } from '@tanstack/react-query';
import { fetchWorkspaceActivities } from '../api/activityApi';
import type { ApiError } from '../api/client';
import type { ActivityListResponse, ActivityQueryParams } from '../types/activity';

export const activityKeys = {
  workspaceAll: (workspaceId: string) => ['workspaces', workspaceId, 'activities'] as const,
  workspaceFiltered: (workspaceId: string, params: ActivityQueryParams) =>
    ['workspaces', workspaceId, 'activities', params] as const,
};

export const useWorkspaceActivities = (
  workspaceId: string,
  params: ActivityQueryParams = {},
  enabled = true
) => {
  return useQuery<ActivityListResponse, ApiError>({
    queryKey: activityKeys.workspaceFiltered(workspaceId, params),
    queryFn: () => fetchWorkspaceActivities(workspaceId, params),
    enabled: Boolean(workspaceId) && enabled,
    retry: (failureCount, error) =>
      error.status !== 400 &&
      error.status !== 401 &&
      error.status !== 403 &&
      error.status !== 404 &&
      failureCount < 1,
  });
};
