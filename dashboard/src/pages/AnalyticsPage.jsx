import { useMemo, useState } from 'react';
import {
    Activity,
    Clock,
    Download,
    Filter,
    Search,
    TrendingUp,
    AlertTriangle,
} from 'lucide-react';
import { useDashboardQuery } from '../hooks/useDashboardQuery';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { TIME_RANGES } from '../constants';
import { formatDateTime, getMethodColor, getTimeRangeParams } from '../lib/utils';
import {
    ApiHitsChart,
    EndpointPerformanceChart,
    LatencyChart,
    StatusDistributionChart,
} from '../components/charts';
import {
    Badge,
    Button,
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    ClientScopeSelector,
    Input,
    PageStatus,
} from '../components/ui';
import StatsGrid from '../components/StatsGrid';
import styles from '../styles/modules/pages/PageComponents.module.scss';

export function AnalyticsPage() {
    const { isSuperAdmin, isClientAdmin, permissions, effectiveClientId, setSelectedClientId } = useAuth();
    const toast = useToast();

    const [rangeId, setRangeId] = useState('24h');
    const [search, setSearch] = useState('');
    const [serviceFilter, setServiceFilter] = useState('ALL');
    const [methodFilter, setMethodFilter] = useState('ALL');

    const timeParams = useMemo(() => getTimeRangeParams(rangeId, TIME_RANGES), [rangeId]);

    const { data, isPending, error, refetch } = useDashboardQuery({
        clientId: effectiveClientId || undefined,
        ...timeParams,
    });

    const stats = data?.data?.stats ?? null;
    const topEndpoints = data?.data?.topEndpoints ?? [];
    const recentActivity = data?.data?.recentActivity ?? [];

    const canExport = Boolean(isSuperAdmin || isClientAdmin || permissions?.canExportData);

    const services = useMemo(() => {
        const set = new Set();
        topEndpoints.forEach((e) => e.serviceName && set.add(e.serviceName));
        recentActivity.forEach((a) => a.serviceName && set.add(a.serviceName));
        return Array.from(set).sort();
    }, [topEndpoints, recentActivity]);

    const filteredActivity = useMemo(() => {
        const q = search.trim().toLowerCase();
        return recentActivity.filter((item) => {
            if (serviceFilter !== 'ALL' && item.serviceName !== serviceFilter) return false;
            if (methodFilter !== 'ALL' && item.method !== methodFilter) return false;
            if (
                q &&
                !`${item.serviceName} ${item.endpoint} ${item.method}`.toLowerCase().includes(q)
            ) {
                return false;
            }
            return true;
        });
    }, [recentActivity, serviceFilter, methodFilter, search]);

    const statusData = useMemo(() => {
        if (!stats) return null;
        return {
            labels: ['Success (2xx)', 'Errors (4xx/5xx)'],
            values: [stats.successHits, stats.errorHits],
        };
    }, [stats]);

    const endpointPerfData = useMemo(() => {
        const filtered = topEndpoints.filter((e) => {
            if (serviceFilter !== 'ALL' && e.serviceName !== serviceFilter) return false;
            if (methodFilter !== 'ALL' && e.method !== methodFilter) return false;
            return true;
        });
        return {
            endpoints: filtered.map((e) => `${e.method} ${e.endpoint}`),
            hits: filtered.map((e) => Number(e.totalHits) || 0),
        };
    }, [topEndpoints, serviceFilter, methodFilter]);

    const latencyChartData = useMemo(() => {
        if (!filteredActivity.length) {
            return { categories: [], avgLatency: [], p95Latency: [], secondaryLabel: 'Max Latency' };
        }
        const buckets = [...filteredActivity]
            .slice(0, 24)
            .reverse();
        return {
            categories: buckets.map((b) =>
                b.timeBucket
                    ? new Date(b.timeBucket).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                    : b.endpoint
            ),
            avgLatency: buckets.map((b) => Number(b.avgLatency) || 0),
            p95Latency: buckets.map((b) => Number(b.maxLatency) || 0),
            secondaryLabel: 'Max Latency',
        };
    }, [filteredActivity]);

    const latencyBounds = useMemo(() => {
        if (!filteredActivity.length) return { min: 0, max: 0, buckets: 0 };
        const mins = filteredActivity.map((a) => Number(a.minLatency) || 0);
        const maxs = filteredActivity.map((a) => Number(a.maxLatency) || 0);
        return {
            min: Math.min(...mins),
            max: Math.max(...maxs),
            buckets: filteredActivity.length,
        };
    }, [filteredActivity]);

    const handleExportCsv = () => {
        if (!canExport) {
            toast('Export permission is restricted to Client Admins and Super Admins', 'error');
            return;
        }
        if (!filteredActivity.length) {
            toast('No time-series records to export for current filters', 'info');
            return;
        }
        const headers = [
            'TimeBucket',
            'ServiceName',
            'Method',
            'Endpoint',
            'TotalHits',
            'ErrorHits',
            'AvgLatencyMs',
            'MinLatencyMs',
            'MaxLatencyMs',
        ];
        const rows = filteredActivity.map((r) => [
            r.timeBucket || '',
            r.serviceName || '',
            r.method || '',
            `"${String(r.endpoint || '').replace(/"/g, '""')}"`,
            r.totalHits ?? 0,
            r.errorHits ?? 0,
            r.avgLatency ?? 0,
            r.minLatency ?? 0,
            r.maxLatency ?? 0,
        ]);
        const csv = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `api-analytics-${rangeId}.csv`;
        link.click();
        URL.revokeObjectURL(url);
        toast('Exported analytics CSV', 'success');
    };

    if (isPending || error || !data) {
        return (
            <PageStatus
                isLoading={isPending || !data}
                error={error}
                onRetry={refetch}
                loadingText="Loading analytics..."
                errorText="Failed to load analytics data"
            />
        );
    }

    return (
        <div className={styles.pageContainer}>
            <div className={`${styles.pageHeader} ${styles.headerWithActions}`}>
                <div>
                    <h2>Analytics</h2>
                    <p>
                        Deep-dive latency, endpoint throughput, error trends, and hourly time-bucket telemetry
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
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={handleExportCsv}
                        disabled={!canExport}
                        title={canExport ? 'Export filtered metrics as CSV' : 'Requires export permission'}
                    >
                        <Download size={15} />
                        Export CSV
                    </Button>
                </div>
            </div>

            <StatsGrid stats={stats} />

            <div className={styles.kpiGrid}>
                <Card className={styles.sectionCard}>
                    <CardContent className={styles.kpiCard}>
                        <div>
                            <p className={styles.kpiLabel}>Min Observed Latency</p>
                            <p className={styles.kpiValue}>{latencyBounds.min.toFixed(2)} ms</p>
                            <p className={styles.kpiSub}>Fastest time-bucket floor</p>
                        </div>
                        <div className={styles.kpiIcon}>
                            <Clock size={20} />
                        </div>
                    </CardContent>
                </Card>
                <Card className={styles.sectionCard}>
                    <CardContent className={styles.kpiCard}>
                        <div>
                            <p className={styles.kpiLabel}>Peak Observed Latency</p>
                            <p className={styles.kpiValue}>{latencyBounds.max.toFixed(2)} ms</p>
                            <p className={styles.kpiSub}>Highest time-bucket ceiling</p>
                        </div>
                        <div className={styles.kpiIcon}>
                            <AlertTriangle size={20} />
                        </div>
                    </CardContent>
                </Card>
                <Card className={styles.sectionCard}>
                    <CardContent className={styles.kpiCard}>
                        <div>
                            <p className={styles.kpiLabel}>Active Time Buckets</p>
                            <p className={styles.kpiValue}>{latencyBounds.buckets}</p>
                            <p className={styles.kpiSub}>Filtered hourly windows</p>
                        </div>
                        <div className={styles.kpiIcon}>
                            <Activity size={20} />
                        </div>
                    </CardContent>
                </Card>
                <Card className={styles.sectionCard}>
                    <CardContent className={styles.kpiCard}>
                        <div>
                            <p className={styles.kpiLabel}>Tracked Services</p>
                            <p className={styles.kpiValue}>{services.length}</p>
                            <p className={styles.kpiSub}>In selected window</p>
                        </div>
                        <div className={styles.kpiIcon}>
                            <TrendingUp size={20} />
                        </div>
                    </CardContent>
                </Card>
            </div>

            <div className={styles.filterBar}>
                <div className={styles.searchWrap}>
                    <Search />
                    <Input
                        placeholder="Filter by endpoint or service..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                </div>
                <div className={styles.toolbar}>
                    <Filter size={15} style={{ color: 'hsl(var(--muted-foreground))' }} />
                    <select
                        aria-label="Filter by service"
                        className={styles.selectInput}
                        value={serviceFilter}
                        onChange={(e) => setServiceFilter(e.target.value)}
                    >
                        <option value="ALL">All Services</option>
                        {services.map((svc) => (
                            <option key={svc} value={svc}>
                                {svc}
                            </option>
                        ))}
                    </select>
                    <select
                        aria-label="Filter by HTTP method"
                        className={styles.selectInput}
                        value={methodFilter}
                        onChange={(e) => setMethodFilter(e.target.value)}
                    >
                        <option value="ALL">All Methods</option>
                        {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => (
                            <option key={m} value={m}>
                                {m}
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            <div className={styles.gridTwoCols}>
                <LatencyChart
                    data={latencyChartData}
                    title="Latency Trend (Time Buckets)"
                    description="Average and max latency across hourly buckets"
                />
                <EndpointPerformanceChart data={endpointPerfData} />
            </div>

            <div className={styles.gridTwoCols}>
                <ApiHitsChart stats={stats} />
                <StatusDistributionChart data={statusData} />
            </div>

            <Card className={styles.sectionCard}>
                <CardHeader>
                    <CardTitle>Time-Bucket Telemetry Breakdown</CardTitle>
                    <CardDescription>
                        Aggregated endpoint metrics ({filteredActivity.length} records)
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {filteredActivity.length === 0 ? (
                        <div className={styles.emptyState}>
                            <Activity />
                            <h3>No telemetry buckets found</h3>
                            <p>
                                Send traffic using a valid API key or broaden your time range and filters.
                            </p>
                        </div>
                    ) : (
                        <div className={styles.tableWrapper}>
                            <table className={styles.dataTable}>
                                <thead>
                                    <tr>
                                        <th>Time Bucket</th>
                                        <th>Service</th>
                                        <th>Method</th>
                                        <th>Endpoint</th>
                                        <th>Hits</th>
                                        <th>Errors</th>
                                        <th>Avg Latency</th>
                                        <th>Min / Max</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredActivity.map((row, idx) => (
                                        <tr key={`${row.timeBucket}-${row.serviceName}-${row.method}-${row.endpoint}-${idx}`}>
                                            <td style={{ whiteSpace: 'nowrap' }}>{formatDateTime(row.timeBucket)}</td>
                                            <td>
                                                <Badge variant="secondary">{row.serviceName}</Badge>
                                            </td>
                                            <td>
                                                <Badge variant="outline" style={getMethodColor(row.method)}>
                                                    {row.method}
                                                </Badge>
                                            </td>
                                            <td>
                                                <code>{row.endpoint}</code>
                                            </td>
                                            <td>{Number(row.totalHits).toLocaleString()}</td>
                                            <td>
                                                <span style={{ color: row.errorHits > 0 ? '#ef4444' : 'inherit' }}>
                                                    {Number(row.errorHits).toLocaleString()}
                                                </span>
                                            </td>
                                            <td>{row.avgLatency} ms</td>
                                            <td style={{ color: 'hsl(var(--muted-foreground))', whiteSpace: 'nowrap' }}>
                                                {row.minLatency} / {row.maxLatency} ms
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
