import { useQuery } from '@tanstack/react-query';
import { fetchHealthStatus } from '../api/healthApi';

export const useHealthCheck = () => {
  return useQuery({
    queryKey: ['health'],
    queryFn: fetchHealthStatus,
    retry: 1,
    refetchOnWindowFocus: false,
  });
};
