import { useQuery } from '@tanstack/react-query';
import { analyticsApi } from '../api/api';
import { QUERY_KEYS, REFETCH_INTERVAL } from '../constants';

export function useDashboardQuery(params = {}, options = {}) {
    const queryKey = [
        ...QUERY_KEYS.DASHBOARD,
        params.clientId || 'default',
        params.startTime || 'default',
        params.endTime || 'default',
    ];

    return useQuery({
        queryKey,
        queryFn: () => analyticsApi.getDashboard(params),
        refetchInterval: REFETCH_INTERVAL,
        ...options,
    });
}
