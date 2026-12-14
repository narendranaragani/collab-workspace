import type { HealthResponse } from '../types/health';
import { apiClient } from './client';

export const fetchHealthStatus = (): Promise<HealthResponse> => {
  return apiClient<HealthResponse>('/health');
};
