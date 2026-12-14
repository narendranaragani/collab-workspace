import type { OwnerAnalyticsResponse, OwnerFilters } from '../types/ownerAnalytics';
import { apiClient } from './client';

export const fetchOwnerAnalytics = (filters: OwnerFilters): Promise<OwnerAnalyticsResponse> => {
  const params = new URLSearchParams({ range: filters.range, granularity: filters.granularity });
  if (filters.range === 'custom') {
    params.set('from', filters.from);
    params.set('to', filters.to);
  }
  if (filters.workspaceId) params.set('workspaceId', filters.workspaceId);
  if (filters.projectId) params.set('projectId', filters.projectId);
  return apiClient<OwnerAnalyticsResponse>(`/analytics/owner?${params.toString()}`);
};
