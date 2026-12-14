import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { fetchOwnerAnalytics } from '../api/ownerAnalyticsApi';
import type { ApiError } from '../api/client';
import type { OwnerAnalyticsResponse, OwnerFilters } from '../types/ownerAnalytics';

export const ownerAnalyticsKey = (filters: OwnerFilters) => ['owner-analytics', filters] as const;

/** Refetches automatically whenever any filter changes (the filters are part of the query key). */
export const useOwnerAnalytics = (filters: OwnerFilters, enabled: boolean) =>
  useQuery<OwnerAnalyticsResponse, ApiError>({
    queryKey: ownerAnalyticsKey(filters),
    queryFn: () => fetchOwnerAnalytics(filters),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    retry: (count, error) => ![400, 401, 403, 404].includes(error.status) && count < 1,
  });
