import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    KeyRound,
    Plus,
    Copy,
    Check,
    Search,
    Shield,
    Ban,
    RotateCcw,
    Trash2,
    Terminal,
    Eye,
    AlertCircle,
    Link2,
} from 'lucide-react';
import { clientApi } from '../api/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { API_ENVIRONMENTS, QUERY_KEYS } from '../constants';
import { localRegistry, useLocalRegistry } from '../lib/localRegistry';
import { extractErrorMessage, formatShortDate } from '../lib/utils';
import {
    Badge,
    Button,
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    ClientScopeSelector,
    ConfirmDialog,
    Input,
    Modal,
    PageStatus,
} from '../components/ui';
import styles from '../styles/modules/pages/PageComponents.module.scss';

const ENV_BADGE = {
    production: 'destructive',
    staging: 'warning',
    development: 'default',
    testing: 'secondary',
};

export function ApiKeysPage() {
    const { isSuperAdmin, isClientAdmin, isClientViewer, effectiveClientId, setSelectedClientId } = useAuth();
    const registry = useLocalRegistry();
    const toast = useToast();
    const queryClient = useQueryClient();

    const canManageKeys = isSuperAdmin || isClientAdmin;

    const [search, setSearch] = useState('');
    const [envFilter, setEnvFilter] = useState('ALL');
    const [copiedId, setCopiedId] = useState('');

    // Create modal
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [keyName, setKeyName] = useState('');
    const [keyDescription, setKeyDescription] = useState('');
    const [keyEnv, setKeyEnv] = useState('production');

    // One-time secret reveal modal
    const [createdKeySecret, setCreatedKeySecret] = useState(null);

    // Link existing client modal for super_admin
    const [isLinkOpen, setIsLinkOpen] = useState(false);
    const [linkClientId, setLinkClientId] = useState('');
    const [linkClientName, setLinkClientName] = useState('');

    // UI-only confirm action
    const [confirmAction, setConfirmAction] = useState(null); // { type: 'revoke' | 'delete', key }

    const keysQuery = useQuery({
        queryKey: [...QUERY_KEYS.API_KEYS, effectiveClientId],
        queryFn: () => clientApi.getClientApiKeys(effectiveClientId),
        enabled: Boolean(effectiveClientId),
    });

    const createKeyMutation = useMutation({
        mutationFn: (payload) => clientApi.createApiKey(effectiveClientId, payload),
        onSuccess: (res) => {
            const created = res?.data;
            toast('API key generated successfully', 'success');
            setIsCreateOpen(false);
            setKeyName('');
            setKeyDescription('');
            setKeyEnv('production');
            setCreatedKeySecret(created);
            queryClient.invalidateQueries({ queryKey: [...QUERY_KEYS.API_KEYS, effectiveClientId] });
        },
        onError: (err) => {
            toast(extractErrorMessage(err, 'Failed to create API key'), 'error');
        },
    });

    const rawKeys = keysQuery.data?.data ?? [];

    const visibleKeys = useMemo(() => {
        const q = search.trim().toLowerCase();
        return rawKeys
            .filter((k) => !registry.deletedKeyIds.includes(k.keyId))
            .filter((k) => {
                if (envFilter !== 'ALL' && k.environment !== envFilter) return false;
                if (
                    q &&
                    !`${k.name} ${k.description} ${k.keyId} ${k.environment}`
                        .toLowerCase()
                        .includes(q)
                ) {
                    return false;
                }
                return true;
            });
    }, [rawKeys, registry.deletedKeyIds, envFilter, search]);

    const summary = useMemo(() => {
        const activeList = rawKeys.filter((k) => !registry.deletedKeyIds.includes(k.keyId));
        const revokedCount = activeList.filter((k) => registry.revokedKeyIds.includes(k.keyId)).length;
        const prodCount = activeList.filter((k) => k.environment === 'production').length;
        const activeCount = activeList.filter(
            (k) => k.isActive && !registry.revokedKeyIds.includes(k.keyId)
        ).length;
        return {
            total: activeList.length,
            active: activeCount,
            production: prodCount,
            revoked: revokedCount,
        };
    }, [rawKeys, registry.deletedKeyIds, registry.revokedKeyIds]);

    const handleCopy = async (text, label = 'Copied to clipboard') => {
        try {
            await navigator.clipboard.writeText(text);
            setCopiedId(text);
            toast(label, 'success');
            setTimeout(() => setCopiedId(''), 1800);
        } catch {
            toast('Unable to copy automatically — please copy manually', 'error');
        }
    };

    const handleCreateSubmit = (e) => {
        e.preventDefault();
        if (!effectiveClientId) {
            toast('Select a client first', 'error');
            return;
        }
        createKeyMutation.mutate({
            name: keyName.trim(),
            description: keyDescription.trim(),
            environment: keyEnv,
        });
    };

    const handleLinkClient = (e) => {
        e.preventDefault();
        const trimmed = linkClientId.trim();
        if (!/^[0-9a-fA-F]{24}$/.test(trimmed)) {
            toast('Client ID must be a valid 24-character MongoDB ObjectId', 'error');
            return;
        }
        localRegistry.upsertClient({
            _id: trimmed,
            name: linkClientName.trim() || `Client ${trimmed.slice(-6)}`,
        });
        setSelectedClientId(trimmed);
        setLinkClientId('');
        setLinkClientName('');
        setIsLinkOpen(false);
        toast('Client linked to scope selector', 'success');
    };

    const handleConfirmUiAction = () => {
        if (!confirmAction) return;
        const { type, key } = confirmAction;
        if (type === 'revoke') {
            const isNowRevoked = localRegistry.toggleRevokeKey(key.keyId);
            toast(
                isNowRevoked
                    ? `API key "${key.name}" marked as revoked (UI)`
                    : `API key "${key.name}" restored (UI)`,
                'info'
            );
        } else if (type === 'delete') {
            localRegistry.deleteKey(key.keyId);
            toast(`API key "${key.name}" removed from UI list`, 'info');
        }
        setConfirmAction(null);
    };

    return (
        <div className={styles.pageContainer}>
            <div className={`${styles.pageHeader} ${styles.headerWithActions}`}>
                <div>
                    <h2>API Keys</h2>
                    <p>
                        {isClientViewer
                            ? 'Inspect your organization API keys, environments, and ingestion permissions'
                            : 'Generate and manage x-api-key credentials for API hit ingestion'}
                    </p>
                </div>

                <div className={styles.toolbar}>
                    {isSuperAdmin && (
                        <>
                            <ClientScopeSelector
                                value={effectiveClientId}
                                onChange={setSelectedClientId}
                                allowAll={false}
                                label="Target Client"
                            />
                            <Button variant="outline" size="sm" onClick={() => setIsLinkOpen(true)}>
                                <Link2 size={15} />
                                Link Client ID
                            </Button>
                        </>
                    )}
                    {canManageKeys && effectiveClientId && (
                        <Button variant="default" onClick={() => setIsCreateOpen(true)}>
                            <Plus size={16} />
                            Create API Key
                        </Button>
                    )}
                </div>
            </div>

            {isClientViewer && (
                <div className={styles.bannerInfo}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        <Eye size={18} style={{ color: 'hsl(var(--primary))', flexShrink: 0 }} />
                        <span>
                            <strong>Read-Only Viewer Mode:</strong> You can view API keys and metadata for your organization,
                            but only <strong>Client Admins</strong> or <strong>Super Admins</strong> can create or manage keys.
                        </span>
                    </div>
                </div>
            )}

            {!effectiveClientId ? (
                <Card className={styles.sectionCard}>
                    <CardContent>
                        <div className={styles.emptyState}>
                            <KeyRound />
                            <h3>Select or Link a Client</h3>
                            <p>
                                {isSuperAdmin
                                    ? 'Choose a client from the Target Client dropdown above, onboard one in Clients, or link an existing 24-character MongoDB Client ID to inspect and create API keys.'
                                    : 'No client organization is associated with your account.'}
                            </p>
                            {isSuperAdmin && (
                                <Button variant="outline" onClick={() => setIsLinkOpen(true)}>
                                    <Link2 size={15} />
                                    Link Existing Client ID
                                </Button>
                            )}
                        </div>
                    </CardContent>
                </Card>
            ) : keysQuery.isPending ? (
                <PageStatus isLoading loadingText="Loading API keys..." />
            ) : keysQuery.error ? (
                <PageStatus
                    error={keysQuery.error}
                    onRetry={keysQuery.refetch}
                    errorText={extractErrorMessage(keysQuery.error, 'Failed to fetch API keys')}
                />
            ) : (
                <>
                    <div className={styles.kpiGrid}>
                        <Card className={styles.sectionCard}>
                            <CardContent className={styles.kpiCard}>
                                <div>
                                    <p className={styles.kpiLabel}>Total API Keys</p>
                                    <p className={styles.kpiValue}>{summary.total}</p>
                                    <p className={styles.kpiSub}>Registered for client</p>
                                </div>
                                <div className={styles.kpiIcon}>
                                    <KeyRound size={20} />
                                </div>
                            </CardContent>
                        </Card>
                        <Card className={styles.sectionCard}>
                            <CardContent className={styles.kpiCard}>
                                <div>
                                    <p className={styles.kpiLabel}>Active Keys</p>
                                    <p className={styles.kpiValue}>{summary.active}</p>
                                    <p className={styles.kpiSub}>Active and ready for ingestion</p>
                                </div>
                                <div className={styles.kpiIcon}>
                                    <Shield size={20} />
                                </div>
                            </CardContent>
                        </Card>
                        <Card className={styles.sectionCard}>
                            <CardContent className={styles.kpiCard}>
                                <div>
                                    <p className={styles.kpiLabel}>Production Keys</p>
                                    <p className={styles.kpiValue}>{summary.production}</p>
                                    <p className={styles.kpiSub}>Live environment</p>
                                </div>
                                <div className={styles.kpiIcon}>
                                    <Terminal size={20} />
                                </div>
                            </CardContent>
                        </Card>
                        <Card className={styles.sectionCard}>
                            <CardContent className={styles.kpiCard}>
                                <div>
                                    <p className={styles.kpiLabel}>Revoked (UI)</p>
                                    <p className={styles.kpiValue}>{summary.revoked}</p>
                                    <p className={styles.kpiSub}>Local UI moderation state</p>
                                </div>
                                <div className={styles.kpiIcon}>
                                    <Ban size={20} />
                                </div>
                            </CardContent>
                        </Card>
                    </div>

                    <div className={styles.filterBar}>
                        <div className={styles.searchWrap}>
                            <Search />
                            <Input
                                placeholder="Search keys by name, Key ID, or description..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </div>
                        <div className={styles.pillGroup} role="group" aria-label="Environment filter">
                            {['ALL', ...API_ENVIRONMENTS].map((env) => (
                                <button
                                    key={env}
                                    type="button"
                                    onClick={() => setEnvFilter(env)}
                                    className={`${styles.pillButton} ${envFilter === env ? styles.active : ''}`}
                                >
                                    {env === 'ALL' ? 'All Envs' : env}
                                </button>
                            ))}
                        </div>
                    </div>

                    <Card className={styles.sectionCard}>
                        <CardHeader>
                            <CardTitle>Client API Keys ({visibleKeys.length})</CardTitle>
                            <CardDescription>
                                Secret key values are hidden by the server after creation for security.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            {visibleKeys.length === 0 ? (
                                <div className={styles.emptyState}>
                                    <KeyRound />
                                    <h3>No API keys found</h3>
                                    <p>
                                        {canManageKeys
                                            ? 'Create your first API key to start tracking API traffic in Apiview.'
                                            : 'No API keys match the current filters.'}
                                    </p>
                                    {canManageKeys && (
                                        <Button variant="default" onClick={() => setIsCreateOpen(true)}>
                                            <Plus size={16} />
                                            Create API Key
                                        </Button>
                                    )}
                                </div>
                            ) : (
                                <div className={styles.tableWrapper}>
                                    <table className={styles.dataTable}>
                                        <thead>
                                            <tr>
                                                <th>Name &amp; Description</th>
                                                <th>Key ID</th>
                                                <th>Environment</th>
                                                <th>Permissions</th>
                                                <th>Status</th>
                                                <th>Expires</th>
                                                <th>Created By</th>
                                                {canManageKeys && <th style={{ textAlign: 'right' }}>Actions</th>}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {visibleKeys.map((key) => {
                                                const isRevokedUi = registry.revokedKeyIds.includes(key.keyId);
                                                const isExpired = key.expiresAt && new Date(key.expiresAt) < new Date();
                                                return (
                                                    <tr key={key.keyId} style={{ opacity: isRevokedUi ? 0.65 : 1 }}>
                                                        <td>
                                                            <div style={{ fontWeight: 600 }}>{key.name}</div>
                                                            {key.description && (
                                                                <div style={{ fontSize: '0.78rem', color: 'hsl(var(--muted-foreground))' }}>
                                                                    {key.description}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td>
                                                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                                                                <code style={{ fontSize: '0.78rem' }}>
                                                                    {String(key.keyId).slice(0, 14)}…
                                                                </code>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleCopy(key.keyId, 'Key ID copied')}
                                                                    aria-label="Copy Key ID"
                                                                    style={{
                                                                        background: 'transparent',
                                                                        border: 'none',
                                                                        color: 'hsl(var(--muted-foreground))',
                                                                        cursor: 'pointer',
                                                                        padding: '0.2rem',
                                                                    }}
                                                                >
                                                                    {copiedId === key.keyId ? <Check size={14} /> : <Copy size={14} />}
                                                                </button>
                                                            </div>
                                                        </td>
                                                        <td>
                                                            <Badge variant={ENV_BADGE[key.environment] || 'secondary'}>
                                                                {key.environment}
                                                            </Badge>
                                                        </td>
                                                        <td>
                                                            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                                                                {key.permissions?.canIngest !== false && (
                                                                    <Badge variant="outline">Ingest</Badge>
                                                                )}
                                                                {key.permissions?.canReadAnalytics && (
                                                                    <Badge variant="outline">Analytics</Badge>
                                                                )}
                                                            </div>
                                                        </td>
                                                        <td>
                                                            {isRevokedUi ? (
                                                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                                                                    <Badge variant="destructive">Revoked</Badge>
                                                                    <span className={styles.uiTag}>UI</span>
                                                                </div>
                                                            ) : isExpired ? (
                                                                <Badge variant="warning">Expired</Badge>
                                                            ) : key.isActive ? (
                                                                <Badge variant="success">Active</Badge>
                                                            ) : (
                                                                <Badge variant="secondary">Inactive</Badge>
                                                            )}
                                                        </td>
                                                        <td style={{ whiteSpace: 'nowrap', color: 'hsl(var(--muted-foreground))' }}>
                                                            {formatShortDate(key.expiresAt)}
                                                        </td>
                                                        <td style={{ color: 'hsl(var(--muted-foreground))' }}>
                                                            {key.createdBy?.username || '--'}
                                                        </td>
                                                        {canManageKeys && (
                                                            <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                                <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                                                                    <Button
                                                                        size="sm"
                                                                        variant="outline"
                                                                        onClick={() => setConfirmAction({ type: 'revoke', key })}
                                                                        title={isRevokedUi ? 'Restore key (UI)' : 'Revoke key (UI)'}
                                                                    >
                                                                        {isRevokedUi ? <RotateCcw size={14} /> : <Ban size={14} />}
                                                                        {isRevokedUi ? 'Restore' : 'Revoke'}
                                                                    </Button>
                                                                    <Button
                                                                        size="sm"
                                                                        variant="destructive"
                                                                        onClick={() => setConfirmAction({ type: 'delete', key })}
                                                                        title="Delete key from UI"
                                                                    >
                                                                        <Trash2 size={14} />
                                                                    </Button>
                                                                </div>
                                                            </td>
                                                        )}
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </>
            )}

            {/* Create API Key Modal */}
            <Modal
                isOpen={isCreateOpen}
                onClose={() => setIsCreateOpen(false)}
                title="Create New API Key"
                description="Generate an API key and copy the secret immediately."
                footer={
                    <>
                        <Button variant="outline" onClick={() => setIsCreateOpen(false)}>
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            form="create-api-key-form"
                            disabled={createKeyMutation.isPending || !keyName.trim()}
                        >
                            {createKeyMutation.isPending ? 'Generating…' : 'Generate API Key'}
                        </Button>
                    </>
                }
            >
                <form id="create-api-key-form" onSubmit={handleCreateSubmit} className={styles.formGroup}>
                    <div className={styles.formRow}>
                        <label className={styles.formLabel} htmlFor="api-key-name">
                            Key Name *
                        </label>
                        <Input
                            id="api-key-name"
                            placeholder="e.g. Apiview Production Gateway"
                            value={keyName}
                            onChange={(e) => setKeyName(e.target.value)}
                            maxLength={100}
                            required
                        />
                    </div>
                    <div className={styles.formRow}>
                        <label className={styles.formLabel} htmlFor="api-key-env">
                            Environment
                        </label>
                        <select
                            id="api-key-env"
                            className={styles.selectInput}
                            value={keyEnv}
                            onChange={(e) => setKeyEnv(e.target.value)}
                        >
                            {API_ENVIRONMENTS.map((env) => (
                                <option key={env} value={env}>
                                    {env}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className={styles.formRow}>
                        <label className={styles.formLabel} htmlFor="api-key-desc">
                            Description
                        </label>
                        <textarea
                            id="api-key-desc"
                            className={styles.textareaInput}
                            placeholder="Optional service purpose or notes..."
                            value={keyDescription}
                            onChange={(e) => setKeyDescription(e.target.value)}
                            maxLength={500}
                        />
                    </div>
                </form>
            </Modal>

            {/* One-Time Key Reveal Modal */}
            <Modal
                isOpen={Boolean(createdKeySecret)}
                onClose={() => setCreatedKeySecret(null)}
                title="API Key Generated"
                description="Store this secret safely — it will only be displayed once."
                wide
                footer={
                    <Button variant="default" onClick={() => setCreatedKeySecret(null)}>
                        I Have Saved This Key
                    </Button>
                }
            >
                {createdKeySecret && (
                    <div className={styles.formGroup}>
                        <div className={styles.bannerWarn}>
                            <AlertCircle size={18} style={{ color: '#eab308', flexShrink: 0 }} />
                            <span>
                                Copy this <code>x-api-key</code> now. For security, the secret cannot be viewed again after closing this dialog.
                            </span>
                        </div>
                        <div className={styles.formRow}>
                            <span className={styles.formLabel}>Secret API Key (x-api-key)</span>
                            <div className={styles.codeBox}>
                                <span>{createdKeySecret.keyValue}</span>
                                <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => handleCopy(createdKeySecret.keyValue, 'API Key copied')}
                                >
                                    {copiedId === createdKeySecret.keyValue ? <Check size={14} /> : <Copy size={14} />}
                                    Copy
                                </Button>
                            </div>
                        </div>
                        <div className={styles.formRow}>
                            <span className={styles.formLabel}>Quick Integration Example</span>
                            <div className={styles.codeBox}>
                                <span>
                                    {`curl -X POST https://apiview.tech/api/hit -H "Content-Type: application/json" -H "x-api-key: ${createdKeySecret.keyValue}" -d '{"serviceName":"apiview-service","endpoint":"/orders","method":"GET","statusCode":200,"latencyMs":42.5,"clientId":"${createdKeySecret.clientId}"}'`}
                                </span>
                            </div>
                        </div>
                    </div>
                )}
            </Modal>

            {/* Link Client ID Modal */}
            <Modal
                isOpen={isLinkOpen}
                onClose={() => setIsLinkOpen(false)}
                title="Link Existing Client ID"
                description="Attach a MongoDB Client ObjectId so you can inspect or create its API keys."
                footer={
                    <>
                        <Button variant="outline" onClick={() => setIsLinkOpen(false)}>
                            Cancel
                        </Button>
                        <Button type="submit" form="link-client-form">
                            Link Client
                        </Button>
                    </>
                }
            >
                <form id="link-client-form" onSubmit={handleLinkClient} className={styles.formGroup}>
                    <div className={styles.formRow}>
                        <label className={styles.formLabel} htmlFor="link-cid">
                            MongoDB Client ID *
                        </label>
                        <Input
                            id="link-cid"
                            placeholder="24-char hex ObjectId (e.g. 671f...)"
                            value={linkClientId}
                            onChange={(e) => setLinkClientId(e.target.value)}
                            required
                        />
                    </div>
                    <div className={styles.formRow}>
                        <label className={styles.formLabel} htmlFor="link-cname">
                            Display Label
                        </label>
                        <Input
                            id="link-cname"
                            placeholder="e.g. Apiview"
                            value={linkClientName}
                            onChange={(e) => setLinkClientName(e.target.value)}
                        />
                    </div>
                </form>
            </Modal>

            {/* UI-only Confirm Dialog */}
            <ConfirmDialog
                isOpen={Boolean(confirmAction)}
                onClose={() => setConfirmAction(null)}
                onConfirm={handleConfirmUiAction}
                title={
                    confirmAction?.type === 'delete'
                        ? 'Delete API Key (UI Simulation)'
                        : registry.revokedKeyIds.includes(confirmAction?.key?.keyId)
                        ? 'Restore API Key (UI Simulation)'
                        : 'Revoke API Key (UI Simulation)'
                }
                confirmLabel={
                    confirmAction?.type === 'delete'
                        ? 'Delete in UI'
                        : registry.revokedKeyIds.includes(confirmAction?.key?.keyId)
                        ? 'Restore in UI'
                        : 'Revoke in UI'
                }
                variant={confirmAction?.type === 'delete' ? 'destructive' : 'default'}
            >
                <p style={{ margin: 0 }}>
                    Updates the key status in your dashboard workspace for <strong>{confirmAction?.key?.name}</strong>.
                </p>
            </ConfirmDialog>
        </div>
    );
}
