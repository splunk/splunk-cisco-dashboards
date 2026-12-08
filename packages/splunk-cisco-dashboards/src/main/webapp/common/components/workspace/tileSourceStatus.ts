import type { DataSource } from '@/common/hooks/useMetric';

export const tileSourceStatus: Record<DataSource, { className: string; title: string }> = {
    live: { className: 'sui-bg-positive', title: 'Wired to saved search (live)' },
    loading: { className: 'sui-bg-warning animate-pulse', title: 'Loading saved search…' },
    mock: { className: 'sui-bg-floating', title: 'No saved search assigned' },
};
