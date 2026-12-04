import { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
    Building2,
    Plus,
    Search,
    UserPlus,
    Ban,
    CheckCircle2,
    Trash2,
    Copy,
    Check,
    Globe,
    Mail,
    SlidersHorizontal,
    Link2,
    RefreshCw,
    Circle,
} from 'lucide-react';
import { clientApi } from '../api/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { ROLES } from '../constants';
import { localRegistry, useLocalRegistry } from '../lib/localRegistry';
import {
    extractErrorMessage,
    formatShortDate,
    generateSlugPreview,
    generateStrongPassword,
    validateStrongPassword,
} from '../lib/utils';
import {
    Badge,
    Button,
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    ConfirmDialog,
    Input,
    Modal,
} from '../components/ui';
import styles from '../styles/modules/pages/PageComponents.module.scss';

export function ClientsPage() {
    const { setSelectedClientId } = useAuth();
    const registry = useLocalRegistry();
    const toast = useToast();

    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('ALL'); // ALL | ACTIVE | BANNED
    const [copiedId, setCopiedId] = useState('');

    // Onboard Client + Step 2 Initial Client Admin wizard
    const [isOnboardOpen, setIsOnboardOpen] = useState(false);
    const [onboardStep, setOnboardStep] = useState(1); // 1: Client, 2: Client Admin
    const [createdClient, setCreatedClient] = useState(null);
    const [clientForm, setClientForm] = useState({
        name: '',
        email: '',
        description: '',
        website: '',
    });

    // User creation modal (shared for Step 2 or "Add User/Admin" on any client)
    const [userModalClient, setUserModalClient] = useState(null);
    const [userForm, setUserForm] = useState({
        username: '',
        email: '',
        password: '',
        role: ROLES.CLIENT_ADMIN,
        isnotify: true,
    });

    // Link existing client ID modal
    const [isLinkOpen, setIsLinkOpen] = useState(false);
    const [linkForm, setLinkForm] = useState({ id: '', name: '', email: '' });

    // UI-only moderation & settings modals
    const [banTarget, setBanTarget] = useState(null);
    const [banReason, setBanReason] = useState('Policy / billing suspension (UI)');
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [settingsTarget, setSettingsTarget] = useState(null);
    const [settingsForm, setSettingsForm] = useState({
        dataRetentionDays: 30,
        alertsEnabled: true,
        timezone: 'UTC',
    });

    const passwordValidation = validateStrongPassword(userForm.password);

    const onboardClientMutation = useMutation({
        mutationFn: clientApi.onboardClient,
        onSuccess: (res) => {
            const client = res?.data;
            localRegistry.upsertClient(client);
            setSelectedClientId(client._id);
            setCreatedClient(client);
            setOnboardStep(2);
            setUserForm({
                username: '',
                email: client.email || '',
                password: '',
                role: ROLES.CLIENT_ADMIN,
                isnotify: true,
            });
            toast(`Client "${client.name}" onboarded! Now create its Client Admin.`, 'success');
        },
        onError: (err) => {
            toast(extractErrorMessage(err, 'Failed to onboard client'), 'error');
        },
    });

    const createClientAdminMutation = useMutation({
        mutationFn: ({ clientId, payload }) => clientApi.createClientUser(clientId, payload),
        onSuccess: (res) => {
            const user = res?.data;
            localRegistry.upsertUser(user);
            toast(`Created ${user.role === ROLES.CLIENT_ADMIN ? 'Client Admin' : 'Client Viewer'} "${user.username}"`, 'success');
            setIsOnboardOpen(false);
            setUserModalClient(null);
            setOnboardStep(1);
            setCreatedClient(null);
            setClientForm({ name: '', email: '', description: '', website: '' });
            setUserForm({ username: '', email: '', password: '', role: ROLES.CLIENT_ADMIN, isnotify: true });
        },
        onError: (err) => {
            toast(extractErrorMessage(err, 'Failed to create client user'), 'error');
        },
    });

    const clients = useMemo(() => {
        const q = search.trim().toLowerCase();
        return registry.clients
            .filter((c) => !registry.deletedClientIds.includes(c._id))
            .map((c) => ({
                ...c,
                isBannedUi: Boolean(registry.bannedClients[c._id]),
                banInfo: registry.bannedClients[c._id] || null,
                settings: {
                    ...(c.settings || { dataRetentionDays: 30, alertsEnabled: true, timezone: 'UTC' }),
                    ...(registry.clientSettingsOverrides[c._id] || {}),
                },
            }))
            .filter((c) => {
                if (statusFilter === 'ACTIVE' && c.isBannedUi) return false;
                if (statusFilter === 'BANNED' && !c.isBannedUi) return false;
                if (
                    q &&
                    !`${c.name} ${c.slug} ${c.email} ${c._id}`.toLowerCase().includes(q)
                ) {
                    return false;
                }
                return true;
            });
    }, [registry, search, statusFilter]);

    const summary = useMemo(() => {
        const visible = registry.clients.filter((c) => !registry.deletedClientIds.includes(c._id));
        const banned = visible.filter((c) => Boolean(registry.bannedClients[c._id])).length;
        return {
            total: visible.length,
            active: visible.length - banned,
            banned,
            usersKnown: registry.users.filter((u) => !registry.deletedUserIds.includes(u._id)).length,
        };
    }, [registry]);

    const handleCopy = async (text) => {
        try {
            await navigator.clipboard.writeText(text);
            setCopiedId(text);
            toast('Client ID copied', 'success');
            setTimeout(() => setCopiedId(''), 1800);
        } catch {
            toast('Could not copy automatically', 'error');
        }
    };

    const openOnboardWizard = () => {
        setOnboardStep(1);
        setCreatedClient(null);
        setClientForm({ name: '', email: '', description: '', website: '' });
        setIsOnboardOpen(true);
    };

    const handleOnboardSubmit = (e) => {
        e.preventDefault();
        onboardClientMutation.mutate({
            name: clientForm.name.trim(),
            email: clientForm.email.trim(),
            description: clientForm.description.trim(),
            website: clientForm.website.trim(),
        });
    };

    const handleCreateUserSubmit = (e, targetClientId) => {
        e.preventDefault();
        createClientAdminMutation.mutate({
            clientId: targetClientId,
            payload: {
                username: userForm.username.trim(),
                email: userForm.email.trim(),
                password: userForm.password,
                role: userForm.role,
                isnotify: Boolean(userForm.isnotify),
            },
        });
    };

    const handleLinkSubmit = (e) => {
        e.preventDefault();
        const id = linkForm.id.trim();
        if (!/^[0-9a-fA-F]{24}$/.test(id)) {
            toast('Client ID must be a 24-character MongoDB ObjectId', 'error');
            return;
        }
        localRegistry.upsertClient({
            _id: id,
            name: linkForm.name.trim() || `Client ${id.slice(-6)}`,
            email: linkForm.email.trim(),
            slug: generateSlugPreview(linkForm.name || id.slice(-6)),
        });
        setSelectedClientId(id);
        setLinkForm({ id: '', name: '', email: '' });
        setIsLinkOpen(false);
        toast('Client added to directory', 'success');
    };

    const openSettingsModal = (client) => {
        setSettingsTarget(client);
        setSettingsForm({
            dataRetentionDays: client.settings?.dataRetentionDays ?? 30,
            alertsEnabled: client.settings?.alertsEnabled ?? true,
            timezone: client.settings?.timezone ?? 'UTC',
        });
    };

    const handleSaveSettingsUi = (e) => {
        e.preventDefault();
        if (!settingsTarget) return;
        localRegistry.updateClientSettings(settingsTarget._id, {
            dataRetentionDays: Number(settingsForm.dataRetentionDays) || 30,
            alertsEnabled: Boolean(settingsForm.alertsEnabled),
            timezone: settingsForm.timezone || 'UTC',
        });
        toast(`Updated settings for "${settingsTarget.name}" (UI)`, 'success');
        setSettingsTarget(null);
    };

    return (
        <div className={styles.pageContainer}>
            <div className={`${styles.pageHeader} ${styles.headerWithActions}`}>
                <div>
                    <h2>Client Organizations</h2>
                    <p>
                        Onboard client organizations, assign Client Admins, and manage tenants on Apiview
                    </p>
                </div>

                <div className={styles.toolbar}>
                    <Button variant="outline" onClick={() => setIsLinkOpen(true)}>
                        <Link2 size={16} />
                        Link Client ID
                    </Button>
                    <Button variant="default" onClick={openOnboardWizard}>
                        <Plus size={16} />
                        Onboard Client
                    </Button>
                </div>
            </div>

            <div className={styles.kpiGrid}>
                <Card className={styles.sectionCard}>
                    <CardContent className={styles.kpiCard}>
                        <div>
                            <p className={styles.kpiLabel}>Total Clients</p>
                            <p className={styles.kpiValue}>{summary.total}</p>
                            <p className={styles.kpiSub}>Tracked in workspace</p>
                        </div>
                        <div className={styles.kpiIcon}>
                            <Building2 size={20} />
                        </div>
                    </CardContent>
                </Card>
                <Card className={styles.sectionCard}>
                    <CardContent className={styles.kpiCard}>
                        <div>
                            <p className={styles.kpiLabel}>Active Organizations</p>
                            <p className={styles.kpiValue}>{summary.active}</p>
                            <p className={styles.kpiSub}>Operational tenants</p>
                        </div>
                        <div className={styles.kpiIcon}>
                            <CheckCircle2 size={20} />
                        </div>
                    </CardContent>
                </Card>
                <Card className={styles.sectionCard}>
                    <CardContent className={styles.kpiCard}>
                        <div>
                            <p className={styles.kpiLabel}>Banned / Suspended</p>
                            <p className={styles.kpiValue}>{summary.banned}</p>
                            <p className={styles.kpiSub}>UI moderation state</p>
                        </div>
                        <div className={styles.kpiIcon}>
                            <Ban size={20} />
                        </div>
                    </CardContent>
                </Card>
                <Card className={styles.sectionCard}>
                    <CardContent className={styles.kpiCard}>
                        <div>
                            <p className={styles.kpiLabel}>Tracked Users</p>
                            <p className={styles.kpiValue}>{summary.usersKnown}</p>
                            <p className={styles.kpiSub}>Admins &amp; viewers</p>
                        </div>
                        <div className={styles.kpiIcon}>
                            <UserPlus size={20} />
                        </div>
                    </CardContent>
                </Card>
            </div>

            <div className={styles.filterBar}>
                <div className={styles.searchWrap}>
                    <Search />
                    <Input
                        placeholder="Search clients by name, slug, email, or ID..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                </div>
                <div className={styles.pillGroup} role="group" aria-label="Client status filter">
                    {[
                        { id: 'ALL', label: 'All' },
                        { id: 'ACTIVE', label: 'Active' },
                        { id: 'BANNED', label: 'Banned (UI)' },
                    ].map((tab) => (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => setStatusFilter(tab.id)}
                            className={`${styles.pillButton} ${statusFilter === tab.id ? styles.active : ''}`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>
            </div>

            {clients.length === 0 ? (
                <Card className={styles.sectionCard}>
                    <CardContent>
                        <div className={styles.emptyState}>
                            <Building2 />
                            <h3>No Clients Onboarded Yet</h3>
                            <p>
                                Click <strong>Onboard Client</strong> to create an organization on the server and provision its first Client Admin, or link an existing Client ID.
                            </p>
                            <div className={styles.actionRow}>
                                <Button variant="outline" onClick={() => setIsLinkOpen(true)}>
                                    <Link2 size={15} />
                                    Link Client ID
                                </Button>
                                <Button variant="default" onClick={openOnboardWizard}>
                                    <Plus size={15} />
                                    Onboard First Client
                                </Button>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            ) : (
                <div className={styles.cardsGrid}>
                    {clients.map((client) => {
                        const userCount = registry.users.filter(
                            (u) => u.clientId === client._id && !registry.deletedUserIds.includes(u._id)
                        ).length;

                        return (
                            <Card
                                key={client._id}
                                className={`${styles.clientCard} ${client.isBannedUi ? styles.bannedCard : ''}`}
                            >
                                <CardHeader style={{ paddingBottom: '0.75rem' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
                                        <div>
                                            <CardTitle style={{ fontSize: '1.15rem' }}>{client.name}</CardTitle>
                                            <CardDescription style={{ marginTop: '0.25rem' }}>
                                                {client.slug ? `@${client.slug}` : 'Linked Organization'} • Created{' '}
                                                {formatShortDate(client.createdAt)}
                                            </CardDescription>
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                            {client.isBannedUi ? (
                                                <>
                                                    <Badge variant="destructive">Banned</Badge>
                                                    <span className={styles.uiTag}>UI</span>
                                                </>
                                            ) : (
                                                <Badge variant="success">Active</Badge>
                                            )}
                                        </div>
                                    </div>
                                </CardHeader>

                                <CardContent style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                                    {client.description && (
                                        <p style={{ margin: 0, fontSize: '0.85rem', color: 'hsl(var(--muted-foreground))' }}>
                                            {client.description}
                                        </p>
                                    )}

                                    {client.isBannedUi && client.banInfo?.reason && (
                                        <div className={styles.bannerWarn} style={{ padding: '0.5rem 0.75rem' }}>
                                            <Ban size={15} style={{ color: '#ef4444', flexShrink: 0, marginTop: '2px' }} />
                                            <span>
                                                <strong>Suspended (UI):</strong> {client.banInfo.reason}
                                            </span>
                                        </div>
                                    )}

                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', fontSize: '0.8rem', color: 'hsl(var(--muted-foreground))' }}>
                                        {client.email && (
                                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                                                <Mail size={13} />
                                                {client.email}
                                            </span>
                                        )}
                                        {client.website && (
                                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                                                <Globe size={13} />
                                                {client.website}
                                            </span>
                                        )}
                                    </div>

                                    <div
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: '0.5rem',
                                            padding: '0.5rem 0.75rem',
                                            borderRadius: '0.5rem',
                                            background: 'hsl(var(--background) / 0.5)',
                                            border: '1px solid hsl(var(--border) / 0.5)',
                                            fontSize: '0.78rem',
                                        }}
                                    >
                                        <span>
                                            ID: <code>{client._id}</code>
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => handleCopy(client._id)}
                                            aria-label="Copy client ID"
                                            style={{
                                                background: 'transparent',
                                                border: 'none',
                                                color: 'hsl(var(--muted-foreground))',
                                                cursor: 'pointer',
                                            }}
                                        >
                                            {copiedId === client._id ? <Check size={14} /> : <Copy size={14} />}
                                        </button>
                                    </div>

                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                                        <Badge variant="outline">Retention: {client.settings?.dataRetentionDays ?? 30}d</Badge>
                                        <Badge variant="outline">TZ: {client.settings?.timezone ?? 'UTC'}</Badge>
                                        <Badge variant="outline">
                                            Alerts: {client.settings?.alertsEnabled === false ? 'Off' : 'On'}
                                        </Badge>
                                        <Badge variant="secondary">{userCount} tracked users</Badge>
                                    </div>

                                    <div className={styles.actionRow} style={{ paddingTop: '0.35rem', borderTop: '1px solid hsl(var(--border) / 0.4)' }}>
                                        <Button
                                            size="sm"
                                            variant="default"
                                            onClick={() => {
                                                setUserModalClient(client);
                                                setUserForm({
                                                    username: '',
                                                    email: '',
                                                    password: '',
                                                    role: ROLES.CLIENT_ADMIN,
                                                    isnotify: true,
                                                });
                                            }}
                                        >
                                            <UserPlus size={14} />
                                            Create User
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            onClick={() => openSettingsModal(client)}
                                            title="Edit settings (UI)"
                                        >
                                            <SlidersHorizontal size={14} />
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={() => {
                                                if (client.isBannedUi) {
                                                    localRegistry.toggleBanClient(client._id);
                                                    toast(`Unbanned "${client.name}" (UI)`, 'success');
                                                } else {
                                                    setBanReason('Policy / billing suspension (UI)');
                                                    setBanTarget(client);
                                                }
                                            }}
                                        >
                                            <Ban size={14} />
                                            {client.isBannedUi ? 'Unban' : 'Ban'}
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="destructive"
                                            onClick={() => setDeleteTarget(client)}
                                            title="Delete client (UI)"
                                        >
                                            <Trash2 size={14} />
                                        </Button>
                                    </div>
                                </CardContent>
                            </Card>
                        );
                    })}
                </div>
            )}

            {/* Onboard Client + Initial Admin 2-Step Wizard */}
            <Modal
                isOpen={isOnboardOpen}
                onClose={() => setIsOnboardOpen(false)}
                title={
                    onboardStep === 1
                        ? 'Step 1 of 2 — Onboard Client Organization'
                        : `Step 2 of 2 — Create Client Admin for ${createdClient?.name}`
                }
                description={
                    onboardStep === 1
                        ? 'Create a new client organization in Apiview'
                        : 'Provision the primary Client Admin account for this organization'
                }
                footer={
                    onboardStep === 1 ? (
                        <>
                            <Button variant="outline" onClick={() => setIsOnboardOpen(false)}>
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                form="onboard-client-form"
                                disabled={onboardClientMutation.isPending}
                            >
                                {onboardClientMutation.isPending ? 'Onboarding…' : 'Create Client & Continue'}
                            </Button>
                        </>
                    ) : (
                        <>
                            <Button
                                variant="outline"
                                onClick={() => {
                                    setIsOnboardOpen(false);
                                    setOnboardStep(1);
                                }}
                            >
                                Skip for Now
                            </Button>
                            <Button
                                type="submit"
                                form="step2-admin-form"
                                disabled={createClientAdminMutation.isPending || !passwordValidation.isValid}
                            >
                                {createClientAdminMutation.isPending ? 'Creating Admin…' : 'Create Client Admin'}
                            </Button>
                        </>
                    )
                }
            >
                {onboardStep === 1 ? (
                    <form id="onboard-client-form" onSubmit={handleOnboardSubmit} className={styles.formGroup}>
                        <div className={styles.formRow}>
                            <label className={styles.formLabel} htmlFor="client-name">
                                Organization Name *
                            </label>
                            <Input
                                id="client-name"
                                placeholder="e.g. Apiview"
                                value={clientForm.name}
                                onChange={(e) => setClientForm({ ...clientForm, name: e.target.value })}
                                minLength={2}
                                maxLength={100}
                                required
                            />
                            {clientForm.name && (
                                <p className={styles.helperText}>
                                    Generated slug: <code>{generateSlugPreview(clientForm.name) || 'n/a'}</code>
                                </p>
                            )}
                        </div>
                        <div className={styles.formRow}>
                            <label className={styles.formLabel} htmlFor="client-email">
                                Contact Email *
                            </label>
                            <Input
                                id="client-email"
                                type="email"
                                placeholder="ops@apiview.tech"
                                value={clientForm.email}
                                onChange={(e) => setClientForm({ ...clientForm, email: e.target.value })}
                                required
                            />
                        </div>
                        <div className={styles.formRow}>
                            <label className={styles.formLabel} htmlFor="client-website">
                                Website
                            </label>
                            <Input
                                id="client-website"
                                placeholder="https://apiview.tech"
                                value={clientForm.website}
                                onChange={(e) => setClientForm({ ...clientForm, website: e.target.value })}
                            />
                        </div>
                        <div className={styles.formRow}>
                            <label className={styles.formLabel} htmlFor="client-desc">
                                Description
                            </label>
                            <textarea
                                id="client-desc"
                                className={styles.textareaInput}
                                placeholder="Optional organization summary..."
                                value={clientForm.description}
                                onChange={(e) => setClientForm({ ...clientForm, description: e.target.value })}
                                maxLength={500}
                            />
                        </div>
                    </form>
                ) : (
                    <form
                        id="step2-admin-form"
                        onSubmit={(e) => handleCreateUserSubmit(e, createdClient?._id)}
                        className={styles.formGroup}
                    >
                        <div className={styles.bannerInfo}>
                            <span>
                                Client <strong>{createdClient?.name}</strong> created (ID:{' '}
                                <code>{createdClient?._id}</code>). Provision its primary{' '}
                                <strong>Client Admin</strong> now.
                            </span>
                        </div>
                        <div className={styles.formGridTwo}>
                            <div className={styles.formRow}>
                                <label className={styles.formLabel} htmlFor="s2-username">
                                    Admin Username *
                                </label>
                                <Input
                                    id="s2-username"
                                    placeholder="apiview_admin"
                                    value={userForm.username}
                                    onChange={(e) => setUserForm({ ...userForm, username: e.target.value })}
                                    minLength={3}
                                    required
                                />
                            </div>
                            <div className={styles.formRow}>
                                <label className={styles.formLabel} htmlFor="s2-email">
                                    Admin Email *
                                </label>
                                <Input
                                    id="s2-email"
                                    type="email"
                                    placeholder="admin@apiview.tech"
                                    value={userForm.email}
                                    onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                                    required
                                />
                            </div>
                        </div>
                        <div className={styles.formRow}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <label className={styles.formLabel} htmlFor="s2-password">
                                    Password *
                                </label>
                                <button
                                    type="button"
                                    onClick={() => setUserForm({ ...userForm, password: generateStrongPassword() })}
                                    style={{
                                        background: 'transparent',
                                        border: 'none',
                                        color: 'hsl(var(--primary))',
                                        fontSize: '0.78rem',
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.3rem',
                                    }}
                                >
                                    <RefreshCw size={12} />
                                    Generate Strong Password
                                </button>
                            </div>
                            <Input
                                id="s2-password"
                                type="text"
                                placeholder="Min 8 chars, upper, lower, number, symbol"
                                value={userForm.password}
                                onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                                required
                            />
                        </div>
                        <div
                            style={{
                                display: 'grid',
                                gridTemplateColumns: '1fr 1fr',
                                gap: '0.35rem 0.75rem',
                                padding: '0.65rem 0.75rem',
                                borderRadius: '0.5rem',
                                background: 'hsl(var(--muted) / 0.35)',
                                fontSize: '0.75rem',
                            }}
                        >
                            {passwordValidation.checks.map((c) => (
                                <div
                                    key={c.id}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '0.35rem',
                                        color: c.valid ? '#22c55e' : 'hsl(var(--muted-foreground))',
                                    }}
                                >
                                    {c.valid ? <CheckCircle2 size={12} /> : <Circle size={12} />}
                                    <span>{c.label}</span>
                                </div>
                            ))}
                        </div>
                        <label
                            htmlFor="s2-isnotify"
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.5rem',
                                fontSize: '0.85rem',
                                cursor: 'pointer',
                            }}
                        >
                            <input
                                id="s2-isnotify"
                                type="checkbox"
                                checked={Boolean(userForm.isnotify)}
                                onChange={(e) => setUserForm({ ...userForm, isnotify: e.target.checked })}
                            />
                            Notify user via email with login credentials
                        </label>
                    </form>
                )}
            </Modal>

            {/* Create Client User Modal for existing client */}
            <Modal
                isOpen={Boolean(userModalClient)}
                onClose={() => setUserModalClient(null)}
                title={`Create User for ${userModalClient?.name}`}
                description="Add a Client Admin or Client Viewer to this organization"
                footer={
                    <>
                        <Button variant="outline" onClick={() => setUserModalClient(null)}>
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            form="client-user-modal-form"
                            disabled={createClientAdminMutation.isPending || !passwordValidation.isValid}
                        >
                            {createClientAdminMutation.isPending ? 'Creating…' : 'Create User'}
                        </Button>
                    </>
                }
            >
                <form
                    id="client-user-modal-form"
                    onSubmit={(e) => handleCreateUserSubmit(e, userModalClient?._id)}
                    className={styles.formGroup}
                >
                    <div className={styles.formGridTwo}>
                        <div className={styles.formRow}>
                            <label className={styles.formLabel} htmlFor="cu-username">
                                Username *
                            </label>
                            <Input
                                id="cu-username"
                                placeholder="e.g. apiview_ops"
                                value={userForm.username}
                                onChange={(e) => setUserForm({ ...userForm, username: e.target.value })}
                                required
                            />
                        </div>
                        <div className={styles.formRow}>
                            <label className={styles.formLabel} htmlFor="cu-role">
                                Role *
                            </label>
                            <select
                                id="cu-role"
                                className={styles.selectInput}
                                value={userForm.role}
                                onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                            >
                                <option value={ROLES.CLIENT_ADMIN}>client_admin (Full Client Access)</option>
                                <option value={ROLES.CLIENT_VIEWER}>client_viewer (Read-Only)</option>
                            </select>
                        </div>
                    </div>
                    <div className={styles.formRow}>
                        <label className={styles.formLabel} htmlFor="cu-email">
                            Email Address *
                        </label>
                        <Input
                            id="cu-email"
                            type="email"
                            placeholder="user@apiview.tech"
                            value={userForm.email}
                            onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                            required
                        />
                    </div>
                    <div className={styles.formRow}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <label className={styles.formLabel} htmlFor="cu-password">
                                Password *
                            </label>
                            <button
                                type="button"
                                onClick={() => setUserForm({ ...userForm, password: generateStrongPassword() })}
                                style={{
                                    background: 'transparent',
                                    border: 'none',
                                    color: 'hsl(var(--primary))',
                                    fontSize: '0.78rem',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.3rem',
                                }}
                            >
                                <RefreshCw size={12} />
                                Generate Strong Password
                            </button>
                        </div>
                        <Input
                            id="cu-password"
                            type="text"
                            value={userForm.password}
                            onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                            required
                        />
                    </div>
                    <div
                        style={{
                            display: 'grid',
                            gridTemplateColumns: '1fr 1fr',
                            gap: '0.35rem 0.75rem',
                            padding: '0.65rem 0.75rem',
                            borderRadius: '0.5rem',
                            background: 'hsl(var(--muted) / 0.35)',
                            fontSize: '0.75rem',
                        }}
                    >
                        {passwordValidation.checks.map((c) => (
                            <div
                                key={c.id}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '0.35rem',
                                    color: c.valid ? '#22c55e' : 'hsl(var(--muted-foreground))',
                                }}
                            >
                                {c.valid ? <CheckCircle2 size={12} /> : <Circle size={12} />}
                                <span>{c.label}</span>
                            </div>
                        ))}
                    </div>
                    <label
                        htmlFor="cu-isnotify"
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.5rem',
                            fontSize: '0.85rem',
                            cursor: 'pointer',
                        }}
                    >
                        <input
                            id="cu-isnotify"
                            type="checkbox"
                            checked={Boolean(userForm.isnotify)}
                            onChange={(e) => setUserForm({ ...userForm, isnotify: e.target.checked })}
                        />
                        Notify user via email with login credentials
                    </label>
                </form>
            </Modal>

            {/* Link Existing Client ID Modal */}
            <Modal
                isOpen={isLinkOpen}
                onClose={() => setIsLinkOpen(false)}
                title="Link Existing Client ID"
                description="Add a client created directly in MongoDB to this UI directory."
                footer={
                    <>
                        <Button variant="outline" onClick={() => setIsLinkOpen(false)}>
                            Cancel
                        </Button>
                        <Button type="submit" form="link-existing-client-form">
                            Add to Directory
                        </Button>
                    </>
                }
            >
                <form id="link-existing-client-form" onSubmit={handleLinkSubmit} className={styles.formGroup}>
                    <div className={styles.formRow}>
                        <label className={styles.formLabel} htmlFor="le-id">
                            Client ObjectId *
                        </label>
                        <Input
                            id="le-id"
                            placeholder="24-char hex ObjectId"
                            value={linkForm.id}
                            onChange={(e) => setLinkForm({ ...linkForm, id: e.target.value })}
                            required
                        />
                    </div>
                    <div className={styles.formRow}>
                        <label className={styles.formLabel} htmlFor="le-name">
                            Organization Name
                        </label>
                        <Input
                            id="le-name"
                            placeholder="e.g. Apiview"
                            value={linkForm.name}
                            onChange={(e) => setLinkForm({ ...linkForm, name: e.target.value })}
                        />
                    </div>
                    <div className={styles.formRow}>
                        <label className={styles.formLabel} htmlFor="le-email">
                            Email
                        </label>
                        <Input
                            id="le-email"
                            type="email"
                            placeholder="contact@apiview.tech"
                            value={linkForm.email}
                            onChange={(e) => setLinkForm({ ...linkForm, email: e.target.value })}
                        />
                    </div>
                </form>
            </Modal>

            {/* UI-only Client Settings Modal */}
            <Modal
                isOpen={Boolean(settingsTarget)}
                onClose={() => setSettingsTarget(null)}
                title={`Tenant Settings — ${settingsTarget?.name}`}
                description="Configure retention and alert preferences for this organization"
                footer={
                    <>
                        <Button variant="outline" onClick={() => setSettingsTarget(null)}>
                            Cancel
                        </Button>
                        <Button type="submit" form="client-settings-ui-form">
                            Save Settings (UI)
                        </Button>
                    </>
                }
            >
                <form id="client-settings-ui-form" onSubmit={handleSaveSettingsUi} className={styles.formGroup}>
                    <div className={styles.formRow}>
                        <label className={styles.formLabel} htmlFor="cs-ret">
                            Data Retention Days (7–365)
                        </label>
                        <Input
                            id="cs-ret"
                            type="number"
                            min={7}
                            max={365}
                            value={settingsForm.dataRetentionDays}
                            onChange={(e) =>
                                setSettingsForm({ ...settingsForm, dataRetentionDays: e.target.value })
                            }
                        />
                    </div>
                    <div className={styles.formRow}>
                        <label className={styles.formLabel} htmlFor="cs-tz">
                            Timezone
                        </label>
                        <select
                            id="cs-tz"
                            className={styles.selectInput}
                            value={settingsForm.timezone}
                            onChange={(e) => setSettingsForm({ ...settingsForm, timezone: e.target.value })}
                        >
                            {['UTC', 'America/New_York', 'Europe/London', 'Asia/Kolkata', 'Asia/Tokyo'].map((tz) => (
                                <option key={tz} value={tz}>
                                    {tz}
                                </option>
                            ))}
                        </select>
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
                        <input
                            type="checkbox"
                            checked={settingsForm.alertsEnabled}
                            onChange={(e) =>
                                setSettingsForm({ ...settingsForm, alertsEnabled: e.target.checked })
                            }
                        />
                        Enable anomaly &amp; latency threshold alerts
                    </label>
                </form>
            </Modal>

            {/* UI-only Ban Client Confirm */}
            <ConfirmDialog
                isOpen={Boolean(banTarget)}
                onClose={() => setBanTarget(null)}
                onConfirm={() => {
                    localRegistry.toggleBanClient(banTarget._id, banReason.trim() || 'Suspended in UI');
                    toast(`Client "${banTarget.name}" banned (UI)`, 'info');
                    setBanTarget(null);
                }}
                title={`Ban Client "${banTarget?.name}" (UI)`}
                confirmLabel="Ban Client (UI)"
            >
                <div className={styles.formGroup}>
                    <p style={{ margin: 0 }}>
                        Marks this client organization as suspended in the dashboard.
                    </p>
                    <Input
                        value={banReason}
                        onChange={(e) => setBanReason(e.target.value)}
                        placeholder="Suspension reason..."
                    />
                </div>
            </ConfirmDialog>

            {/* UI-only Delete Client Confirm */}
            <ConfirmDialog
                isOpen={Boolean(deleteTarget)}
                onClose={() => setDeleteTarget(null)}
                onConfirm={() => {
                    localRegistry.deleteClient(deleteTarget._id);
                    toast(`Removed "${deleteTarget.name}" from UI directory`, 'info');
                    setDeleteTarget(null);
                }}
                title={`Delete Client "${deleteTarget?.name}" (UI)`}
                confirmLabel="Delete in UI"
            >
                <p style={{ margin: 0 }}>
                    Removes <strong>{deleteTarget?.name}</strong> from this workspace directory.
                </p>
            </ConfirmDialog>
        </div>
    );
}
