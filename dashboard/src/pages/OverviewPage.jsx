import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, KeyRound, Users, BarChart3 } from 'lucide-react';
import { useDashboardQuery } from '../hooks/useDashboardQuery';
import { useAuth } from '../contexts/AuthContext';
import { TIME_RANGES } from '../constants';
import { getTimeRangeParams } from '../lib/utils';
import StatsGrid from '../components/StatsGrid';
import TopEndpoints from '../components/TopEndpoints';
import { ApiHitsChart, StatusDistributionChart } from '../components/charts';
import { Button, ClientScopeSelector, PageStatus, RoleBadge } from '../components/ui';
import styles from '../styles/modules/pages/PageComponents.module.scss';

export function OverviewPage() {
    const navigate = useNavigate();
    const { user, isSuperAdmin, isClientAdmin, effectiveClientId, setSelectedClientId } = useAuth();
    const [rangeId, setRangeId] = useState('24h');

    const timeParams = useMemo(() => getTimeRangeParams(rangeId, TIME_RANGES), [rangeId]);

    const { data, isPending, error, refetch } = useDashboardQuery({
        clientId: effectiveClientId || undefined,
        ...timeParams,
    });

    const stats = data?.data?.stats ?? null;
    const topEndpoints = data?.data?.topEndpoints ?? [];

    const statusData = useMemo(() => {
        if (!stats) return null;
        return {
            labels: ['Success (2xx)', 'Errors (4xx/5xx)'],
            values: [stats.successHits, stats.errorHits],
        };
    }, [stats]);

    if (isPending || error || !data) {
        return (
            <PageStatus
                isLoading={isPending || !data}
                error={error}
                onRetry={refetch}
                loadingText="Loading dashboard..."
                errorText="Failed to load dashboard data"
            />
        );
    }

    return (
        <div className={styles.pageContainer}>
            <div className={`${styles.pageHeader} ${styles.headerWithActions}`}>
                <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                        <h2 style={{ marginBottom: 0 }}>Overview</h2>
                        {user?.role && <RoleBadge role={user.role} />}
                    </div>
                    <p style={{ marginTop: '0.35rem' }}>
                        {isSuperAdmin
                            ? effectiveClientId
                                ? `Monitoring traffic for selected client (${effectiveClientId.slice(-6)})`
                                : 'Platform-wide API monitoring across all onboarded clients'
                            : `Real-time API monitoring for your organization`}
                    </p>
                </div>

                <div className={styles.toolbar}>
                    <ClientScopeSelector
                        value={effectiveClientId}
                        onChange={setSelectedClientId}
                        allowAll
                    />
                    <div className={styles.pillGroup} role="group" aria-label="Time range">
                        {TIME_RANGES.map((range) => (
                            <button
                                key={range.id}
                                type="button"
                                onClick={() => setRangeId(range.id)}
                                className={`${styles.pillButton} ${rangeId === range.id ? styles.active : ''}`}
                            >
                                {range.label}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            <div className={styles.bannerInfo}>
                <div>
                    <strong>Quick Actions:</strong>{' '}
                    {isSuperAdmin && 'Onboard new client organizations, provision client admins, or inspect global traffic.'}
                    {isClientAdmin && 'Create API keys for your services, invite client viewers/admins, and inspect traffic analytics.'}
                    {!isSuperAdmin && !isClientAdmin && 'Read-only access enabled. Explore live traffic analytics and inspect registered API keys.'}
                </div>
                <div className={styles.actionRow}>
                    <Button size="sm" variant="outline" onClick={() => navigate('/analytics')}>
                        <BarChart3 size={14} />
                        Full Analytics
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => navigate('/api-keys')}>
                        <KeyRound size={14} />
                        API Keys
                    </Button>
                    {isSuperAdmin && (
                        <Button size="sm" variant="default" onClick={() => navigate('/clients')}>
                            <Building2 size={14} />
                            Manage Clients
                        </Button>
                    )}
                    {(isSuperAdmin || isClientAdmin) && (
                        <Button size="sm" variant="secondary" onClick={() => navigate('/users')}>
                            <Users size={14} />
                            Team Users
                        </Button>
                    )}
                </div>
            </div>

            <StatsGrid stats={stats} />

            <div className={styles.gridTwoCols}>
                <ApiHitsChart stats={stats} />
                <StatusDistributionChart data={statusData} />
            </div>

            <TopEndpoints endpoints={topEndpoints} />
        </div>
    );
}
