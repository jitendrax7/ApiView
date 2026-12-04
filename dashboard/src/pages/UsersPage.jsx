import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    Users,
    UserPlus,
    ShieldCheck,
    Search,
    Ban,
    Trash2,
    CheckCircle2,
    Circle,
    RefreshCw,
    ArrowLeftRight,
    AlertTriangle,
} from 'lucide-react';
import { authApi, clientApi } from '../api/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { QUERY_KEYS, ROLES } from '../constants';
import { localRegistry, useLocalRegistry } from '../lib/localRegistry';
import {
    extractErrorMessage,
    formatShortDate,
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
    ClientScopeSelector,
    ConfirmDialog,
    Input,
    Modal,
    PageStatus,
    RoleBadge,
} from '../components/ui';
import styles from '../styles/modules/pages/PageComponents.module.scss';

export function UsersPage() {
    const { user: currentUser, isSuperAdmin, effectiveClientId, setSelectedClientId, refreshProfile } = useAuth();
    const registry = useLocalRegistry();
    const toast = useToast();
    const queryClient = useQueryClient();

    const [search, setSearch] = useState('');
    const [roleFilter, setRoleFilter] = useState('ALL');
    const [statusFilter, setStatusFilter] = useState('ALL');

    // Create client user modal
    const [isCreateUserOpen, setIsCreateUserOpen] = useState(false);
    const [targetClientId, setTargetClientId] = useState('');
    const [userForm, setUserForm] = useState({
        username: '',
        email: '',
        password: '',
        role: ROLES.CLIENT_VIEWER,
        isnotify: true,
    });

    // Register super admin modal (/api/auth/register)
    const [isRegisterSuperOpen, setIsRegisterSuperOpen] = useState(false);
    const [superForm, setSuperForm] = useState({
        username: '',
        email: '',
        password: '',
        role: ROLES.SUPER_ADMIN,
    });

    // UI-only moderation dialogs
    const [confirmAction, setConfirmAction] = useState(null); // { type: 'ban' | 'delete' | 'role', target }
    const [banReason, setBanReason] = useState('Access suspended by administrator (UI)');

    const clientUserPwCheck = validateStrongPassword(userForm.password);
    const superPwCheck = validateStrongPassword(superForm.password);

    const createClientUserMutation = useMutation({
        mutationFn: ({ clientId, payload }) => clientApi.createClientUser(clientId, payload),
        onSuccess: (res) => {
            const created = res?.data;
            localRegistry.upsertUser(created);
            queryClient.invalidateQueries({ queryKey: QUERY_KEYS.CLIENT_USERS });
            toast(`Created ${created.role} user "${created.username}"`, 'success');
            setIsCreateUserOpen(false);
            setUserForm({ username: '', email: '', password: '', role: ROLES.CLIENT_VIEWER, isnotify: true });
        },
        onError: (err) => {
            toast(extractErrorMessage(err, 'Failed to create client user'), 'error');
        },
    });

    const registerMutation = useMutation({
        mutationFn: authApi.register,
        onSuccess: async (res) => {
            const created = res?.data;
            localRegistry.upsertUser(created);
            toast(`Registered "${created.username}" (${created.role})`, 'success');
            setIsRegisterSuperOpen(false);
            setSuperForm({ username: '', email: '', password: '', role: ROLES.SUPER_ADMIN });
            await refreshProfile();
        },
        onError: (err) => {
            toast(extractErrorMessage(err, 'Failed to register user'), 'error');
        },
    });

    const clientMap = useMemo(() => {
        const map = {};
        registry.clients.forEach((c) => {
            map[c._id] = c.name;
        });
        return map;
    }, [registry.clients]);

    const activeClients = useMemo(
        () => registry.clients.filter((c) => !registry.deletedClientIds.includes(c._id)),
        [registry.clients, registry.deletedClientIds]
    );

    const clientIdsToFetch = useMemo(() => {
        if (!isSuperAdmin) {
            return currentUser?.clientId ? [String(currentUser.clientId)] : [];
        }
        if (effectiveClientId) {
            return [String(effectiveClientId)];
        }
        return activeClients.map((c) => String(c._id));
    }, [isSuperAdmin, currentUser?.clientId, effectiveClientId, activeClients]);

    const clientUsersQuery = useQuery({
        queryKey: [
            ...QUERY_KEYS.CLIENT_USERS,
            isSuperAdmin ? effectiveClientId || 'ALL' : currentUser?.clientId || 'NONE',
            clientIdsToFetch.join(','),
        ],
        queryFn: async () => {
            if (clientIdsToFetch.length === 1) {
                const res = await clientApi.getClientUsers(clientIdsToFetch[0]);
                return res?.data ?? [];
            }
            const results = await Promise.allSettled(
                clientIdsToFetch.map((cid) => clientApi.getClientUsers(cid))
            );
            return results.flatMap((r) => (r.status === 'fulfilled' ? r.value?.data ?? [] : []));
        },
        enabled: clientIdsToFetch.length > 0,
    });

    const serverUsers = clientUsersQuery.data ?? [];

    useEffect(() => {
        if (!serverUsers.length) return;
        serverUsers.forEach((u) => localRegistry.upsertUser(u));
    }, [serverUsers]);

    const usersList = useMemo(() => {
        const q = search.trim().toLowerCase();
        const mergedById = new Map();
        registry.users.forEach((u) => {
            if (u?._id) mergedById.set(String(u._id), u);
        });
        serverUsers.forEach((u) => {
            if (u?._id) mergedById.set(String(u._id), u);
        });

        return Array.from(mergedById.values())
            .filter((u) => !registry.deletedUserIds.includes(u._id))
            .filter((u) => {
                // Client Admin only sees users in their own organization
                if (!isSuperAdmin && currentUser?.clientId) {
                    return String(u.clientId) === String(currentUser.clientId);
                }
                if (isSuperAdmin && effectiveClientId) {
                    return String(u.clientId) === String(effectiveClientId);
                }
                return true;
            })
            .map((u) => {
                const effectiveRole = registry.userRoleOverrides[u._id] || u.role;
                const isBannedUi = Boolean(registry.bannedUsers[u._id]);
                return {
                    ...u,
                    effectiveRole,
                    isBannedUi,
                    banInfo: registry.bannedUsers[u._id] || null,
                    permissions:
                        effectiveRole === ROLES.CLIENT_ADMIN || effectiveRole === ROLES.SUPER_ADMIN
                            ? {
                                  canCreateApiKeys: true,
                                  canManageUsers: true,
                                  canViewAnalytics: true,
                                  canExportData: true,
                              }
                            : u.permissions || {
                                  canCreateApiKeys: false,
                                  canManageUsers: false,
                                  canViewAnalytics: true,
                                  canExportData: false,
                              },
                };
            })
            .filter((u) => {
                if (roleFilter !== 'ALL' && u.effectiveRole !== roleFilter) return false;
                if (statusFilter === 'ACTIVE' && u.isBannedUi) return false;
                if (statusFilter === 'BANNED' && !u.isBannedUi) return false;
                if (q && !`${u.username} ${u.email} ${u.effectiveRole}`.toLowerCase().includes(q)) {
                    return false;
                }
                return true;
            });
    }, [registry, serverUsers, isSuperAdmin, currentUser?.clientId, effectiveClientId, search, roleFilter, statusFilter]);

    const summary = useMemo(() => {
        return {
            total: usersList.length,
            admins: usersList.filter((u) => u.effectiveRole === ROLES.CLIENT_ADMIN || u.effectiveRole === ROLES.SUPER_ADMIN).length,
            viewers: usersList.filter((u) => u.effectiveRole === ROLES.CLIENT_VIEWER).length,
            banned: usersList.filter((u) => u.isBannedUi).length,
        };
    }, [usersList]);

    const openCreateUserModal = () => {
        const defaultCid = isSuperAdmin
            ? effectiveClientId || activeClients[0]?._id || ''
            : String(currentUser?.clientId || '');
        setTargetClientId(defaultCid);
        setUserForm({
            username: '',
            email: '',
            password: '',
            role: ROLES.CLIENT_VIEWER,
            isnotify: true,
        });
        setIsCreateUserOpen(true);
    };

    const handleCreateUserSubmit = (e) => {
        e.preventDefault();
        const cid = isSuperAdmin ? targetClientId : String(currentUser?.clientId || '');
        if (!cid) {
            toast('Please select or onboard a client first', 'error');
            return;
        }
        createClientUserMutation.mutate({
            clientId: cid,
            payload: {
                username: userForm.username.trim(),
                email: userForm.email.trim(),
                password: userForm.password,
                role: userForm.role,
                isnotify: Boolean(userForm.isnotify),
            },
        });
    };

    const handleRegisterSuperSubmit = (e) => {
        e.preventDefault();
        registerMutation.mutate({
            username: superForm.username.trim(),
            email: superForm.email.trim(),
            password: superForm.password,
            role: superForm.role,
        });
    };

    const handleConfirmUiAction = () => {
        if (!confirmAction) return;
        const { type, target } = confirmAction;
        if (type === 'ban') {
            const isNowBanned = localRegistry.toggleBanUser(target._id, banReason.trim() || 'Suspended (UI)');
            toast(
                isNowBanned
                    ? `User "${target.username}" banned (UI)`
                    : `User "${target.username}" unbanned (UI)`,
                'info'
            );
        } else if (type === 'delete') {
            localRegistry.deleteUser(target._id);
            toast(`Removed "${target.username}" from UI user roster`, 'info');
        } else if (type === 'role') {
            const nextRole =
                target.effectiveRole === ROLES.CLIENT_ADMIN ? ROLES.CLIENT_VIEWER : ROLES.CLIENT_ADMIN;
            localRegistry.setUserRoleOverride(target._id, nextRole);
            toast(`Updated "${target.username}" role to ${nextRole} (UI)`, 'info');
        }
        setConfirmAction(null);
    };

    return (
        <div className={styles.pageContainer}>
            <div className={`${styles.pageHeader} ${styles.headerWithActions}`}>
                <div>
                    <h2>Users &amp; Access Control</h2>
                    <p>
                        {isSuperAdmin
                            ? 'Create Client Admins & Viewers across organizations, or register Super Admins'
                            : 'Create Client Viewers or Client Admins for your organization and manage access'}
                    </p>
                </div>

                <div className={styles.toolbar}>
                    {isSuperAdmin && (
                        <>
                            <ClientScopeSelector
                                value={effectiveClientId}
                                onChange={setSelectedClientId}
                                allowAll
                                allLabel="All Organizations"
                            />
                            <Button variant="outline" onClick={() => setIsRegisterSuperOpen(true)}>
                                <ShieldCheck size={16} />
                                Register Admin
                            </Button>
                        </>
                    )}
                    <Button variant="default" onClick={openCreateUserModal}>
                        <UserPlus size={16} />
                        Create Client User
                    </Button>
                </div>
            </div>

            <div className={styles.kpiGrid}>
                <Card className={styles.sectionCard}>
                    <CardContent className={styles.kpiCard}>
                        <div>
                            <p className={styles.kpiLabel}>Total Users</p>
                            <p className={styles.kpiValue}>{summary.total}</p>
                            <p className={styles.kpiSub}>In current scope</p>
                        </div>
                        <div className={styles.kpiIcon}>
                            <Users size={20} />
                        </div>
                    </CardContent>
                </Card>
                <Card className={styles.sectionCard}>
                    <CardContent className={styles.kpiCard}>
                        <div>
                            <p className={styles.kpiLabel}>Admins</p>
                            <p className={styles.kpiValue}>{summary.admins}</p>
                            <p className={styles.kpiSub}>Super &amp; Client Admins</p>
                        </div>
                        <div className={styles.kpiIcon}>
                            <ShieldCheck size={20} />
                        </div>
                    </CardContent>
                </Card>
                <Card className={styles.sectionCard}>
                    <CardContent className={styles.kpiCard}>
                        <div>
                            <p className={styles.kpiLabel}>Client Viewers</p>
                            <p className={styles.kpiValue}>{summary.viewers}</p>
                            <p className={styles.kpiSub}>Read-only analytics</p>
                        </div>
                        <div className={styles.kpiIcon}>
                            <Users size={20} />
                        </div>
                    </CardContent>
                </Card>
                <Card className={styles.sectionCard}>
                    <CardContent className={styles.kpiCard}>
                        <div>
                            <p className={styles.kpiLabel}>Banned (UI)</p>
                            <p className={styles.kpiValue}>{summary.banned}</p>
                            <p className={styles.kpiSub}>Suspended in UI</p>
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
                        placeholder="Search users by username or email..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                </div>
                <div className={styles.toolbar}>
                    <select
                        aria-label="Filter by role"
                        className={styles.selectInput}
                        value={roleFilter}
                        onChange={(e) => setRoleFilter(e.target.value)}
                    >
                        <option value="ALL">All Roles</option>
                        {isSuperAdmin && <option value={ROLES.SUPER_ADMIN}>Super Admin</option>}
                        <option value={ROLES.CLIENT_ADMIN}>Client Admin</option>
                        <option value={ROLES.CLIENT_VIEWER}>Client Viewer</option>
                    </select>
                    <div className={styles.pillGroup}>
                        {[
                            { id: 'ALL', label: 'All' },
                            { id: 'ACTIVE', label: 'Active' },
                            { id: 'BANNED', label: 'Banned (UI)' },
                        ].map((s) => (
                            <button
                                key={s.id}
                                type="button"
                                onClick={() => setStatusFilter(s.id)}
                                className={`${styles.pillButton} ${statusFilter === s.id ? styles.active : ''}`}
                            >
                                {s.label}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            <Card className={styles.sectionCard}>
                <CardHeader>
                    <CardTitle>Team &amp; Role Directory ({usersList.length})</CardTitle>
                    <CardDescription>
                        Users provisioned for your organizations appear here.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {clientUsersQuery.isPending && usersList.length === 0 ? (
                        <PageStatus isLoading loadingText="Loading users..." />
                    ) : clientUsersQuery.error && usersList.length === 0 ? (
                        <PageStatus
                            error={clientUsersQuery.error}
                            onRetry={clientUsersQuery.refetch}
                            errorText={extractErrorMessage(clientUsersQuery.error, 'Failed to fetch client users')}
                        />
                    ) : usersList.length === 0 ? (
                        <div className={styles.emptyState}>
                            <Users />
                            <h3>No Users Found</h3>
                            <p>Create a Client Viewer or Client Admin to grant team access.</p>
                            <Button variant="default" onClick={openCreateUserModal}>
                                <UserPlus size={15} />
                                Create Client User
                            </Button>
                        </div>
                    ) : (
                        <div className={styles.tableWrapper}>
                            <table className={styles.dataTable}>
                                <thead>
                                    <tr>
                                        <th>User</th>
                                        <th>Role</th>
                                        {isSuperAdmin && <th>Organization</th>}
                                        <th>Permissions</th>
                                        <th>Status</th>
                                        <th>Added</th>
                                        <th style={{ textAlign: 'right' }}>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {usersList.map((u) => {
                                        const isSelf = String(u._id) === String(currentUser?._id);
                                        const canToggleClientRole =
                                            u.effectiveRole === ROLES.CLIENT_ADMIN ||
                                            u.effectiveRole === ROLES.CLIENT_VIEWER;

                                        return (
                                            <tr key={u._id} style={{ opacity: u.isBannedUi ? 0.65 : 1 }}>
                                                <td>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                        <span style={{ fontWeight: 600 }}>{u.username}</span>
                                                        {isSelf && <Badge variant="outline">You</Badge>}
                                                    </div>
                                                    <div style={{ fontSize: '0.78rem', color: 'hsl(var(--muted-foreground))' }}>
                                                        {u.email}
                                                    </div>
                                                </td>
                                                <td>
                                                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                                                        <RoleBadge role={u.effectiveRole} />
                                                        {registry.userRoleOverrides[u._id] && (
                                                            <span className={styles.uiTag}>UI</span>
                                                        )}
                                                    </div>
                                                </td>
                                                {isSuperAdmin && (
                                                    <td>
                                                        {u.clientId ? (
                                                            <span style={{ fontSize: '0.82rem' }}>
                                                                {clientMap[u.clientId] || String(u.clientId).slice(-6)}
                                                            </span>
                                                        ) : (
                                                            <span style={{ color: 'hsl(var(--muted-foreground))', fontSize: '0.8rem' }}>
                                                                Platform-wide
                                                            </span>
                                                        )}
                                                    </td>
                                                )}
                                                <td>
                                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
                                                        {u.permissions?.canViewAnalytics && (
                                                            <Badge variant="outline">Analytics</Badge>
                                                        )}
                                                        {u.permissions?.canCreateApiKeys && (
                                                            <Badge variant="outline">API Keys</Badge>
                                                        )}
                                                        {u.permissions?.canManageUsers && (
                                                            <Badge variant="outline">Users</Badge>
                                                        )}
                                                        {u.permissions?.canExportData && (
                                                            <Badge variant="outline">Export</Badge>
                                                        )}
                                                    </div>
                                                </td>
                                                <td>
                                                    {u.isBannedUi ? (
                                                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                                                            <Badge variant="destructive">Banned</Badge>
                                                            <span className={styles.uiTag}>UI</span>
                                                        </div>
                                                    ) : (
                                                        <Badge variant="success">Active</Badge>
                                                    )}
                                                </td>
                                                <td style={{ whiteSpace: 'nowrap', color: 'hsl(var(--muted-foreground))' }}>
                                                    {formatShortDate(u.createdAt)}
                                                </td>
                                                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                    {isSelf ? (
                                                        <span style={{ fontSize: '0.78rem', color: 'hsl(var(--muted-foreground))' }}>
                                                            Current session
                                                        </span>
                                                    ) : (
                                                        <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                                                            {canToggleClientRole && (
                                                                <Button
                                                                    size="sm"
                                                                    variant="outline"
                                                                    onClick={() => setConfirmAction({ type: 'role', target: u })}
                                                                    title="Switch client role (UI)"
                                                                >
                                                                    <ArrowLeftRight size={14} />
                                                                    Role
                                                                </Button>
                                                            )}
                                                            <Button
                                                                size="sm"
                                                                variant="outline"
                                                                onClick={() => {
                                                                    setBanReason('Access suspended by administrator (UI)');
                                                                    setConfirmAction({ type: 'ban', target: u });
                                                                }}
                                                            >
                                                                <Ban size={14} />
                                                                {u.isBannedUi ? 'Unban' : 'Ban'}
                                                            </Button>
                                                            <Button
                                                                size="sm"
                                                                variant="destructive"
                                                                onClick={() => setConfirmAction({ type: 'delete', target: u })}
                                                                title="Delete user (UI)"
                                                            >
                                                                <Trash2 size={14} />
                                                            </Button>
                                                        </div>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Create Client User Modal */}
            <Modal
                isOpen={isCreateUserOpen}
                onClose={() => setIsCreateUserOpen(false)}
                title="Create Client User"
                description="Add a new user to an organization"
                footer={
                    <>
                        <Button variant="outline" onClick={() => setIsCreateUserOpen(false)}>
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            form="create-client-user-form"
                            disabled={createClientUserMutation.isPending || !clientUserPwCheck.isValid}
                        >
                            {createClientUserMutation.isPending ? 'Creating…' : 'Create User'}
                        </Button>
                    </>
                }
            >
                <form id="create-client-user-form" onSubmit={handleCreateUserSubmit} className={styles.formGroup}>
                    {isSuperAdmin && (
                        <div className={styles.formRow}>
                            <label className={styles.formLabel} htmlFor="cu-client-select">
                                Target Client Organization *
                            </label>
                            <select
                                id="cu-client-select"
                                className={styles.selectInput}
                                value={targetClientId}
                                onChange={(e) => setTargetClientId(e.target.value)}
                                required
                            >
                                <option value="">Select a client…</option>
                                {activeClients.map((c) => (
                                    <option key={c._id} value={c._id}>
                                        {c.name} ({c._id.slice(-6)})
                                    </option>
                                ))}
                            </select>
                            {activeClients.length === 0 && (
                                <p className={styles.helperText}>
                                    No clients found yet — onboard a client on the Clients page first.
                                </p>
                            )}
                        </div>
                    )}

                    <div className={styles.formGridTwo}>
                        <div className={styles.formRow}>
                            <label className={styles.formLabel} htmlFor="u-name">
                                Username *
                            </label>
                            <Input
                                id="u-name"
                                placeholder="e.g. apiview_viewer"
                                value={userForm.username}
                                onChange={(e) => setUserForm({ ...userForm, username: e.target.value })}
                                minLength={3}
                                required
                            />
                        </div>
                        <div className={styles.formRow}>
                            <label className={styles.formLabel} htmlFor="u-role">
                                Role *
                            </label>
                            <select
                                id="u-role"
                                className={styles.selectInput}
                                value={userForm.role}
                                onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                            >
                                <option value={ROLES.CLIENT_VIEWER}>client_viewer (Read-Only)</option>
                                <option value={ROLES.CLIENT_ADMIN}>client_admin (Client Admin)</option>
                            </select>
                        </div>
                    </div>

                    <div className={styles.formRow}>
                        <label className={styles.formLabel} htmlFor="u-email">
                            Email Address *
                        </label>
                        <Input
                            id="u-email"
                            type="email"
                            placeholder="viewer@apiview.tech"
                            value={userForm.email}
                            onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                            required
                        />
                    </div>

                    <div className={styles.formRow}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <label className={styles.formLabel} htmlFor="u-pw">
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
                            id="u-pw"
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
                        {clientUserPwCheck.checks.map((c) => (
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
                        htmlFor="u-isnotify"
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.5rem',
                            fontSize: '0.85rem',
                            cursor: 'pointer',
                        }}
                    >
                        <input
                            id="u-isnotify"
                            type="checkbox"
                            checked={Boolean(userForm.isnotify)}
                            onChange={(e) => setUserForm({ ...userForm, isnotify: e.target.checked })}
                        />
                        Notify user via email with login credentials
                    </label>
                </form>
            </Modal>

            {/* Register Super Admin Modal (Super Admin Only) */}
            <Modal
                isOpen={isRegisterSuperOpen}
                onClose={() => setIsRegisterSuperOpen(false)}
                title="Register Platform Admin"
                description="Create another Super Admin account for Apiview."
                footer={
                    <>
                        <Button variant="outline" onClick={() => setIsRegisterSuperOpen(false)}>
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            form="register-super-form"
                            disabled={registerMutation.isPending || !superPwCheck.isValid}
                        >
                            {registerMutation.isPending ? 'Registering…' : 'Register Super Admin'}
                        </Button>
                    </>
                }
            >
                <form id="register-super-form" onSubmit={handleRegisterSuperSubmit} className={styles.formGroup}>
                    <div className={styles.bannerWarn}>
                        <AlertTriangle size={18} style={{ color: '#eab308', flexShrink: 0 }} />
                        <span>
                            Note: registering a new Super Admin switches your active session to the newly created account. To add organization members without switching sessions, use <strong>Create Client User</strong>.
                        </span>
                    </div>
                    <div className={styles.formRow}>
                        <label className={styles.formLabel} htmlFor="sa-username">
                            Username *
                        </label>
                        <Input
                            id="sa-username"
                            placeholder="apiview_admin_2"
                            value={superForm.username}
                            onChange={(e) => setSuperForm({ ...superForm, username: e.target.value })}
                            required
                        />
                    </div>
                    <div className={styles.formRow}>
                        <label className={styles.formLabel} htmlFor="sa-email">
                            Email *
                        </label>
                        <Input
                            id="sa-email"
                            type="email"
                            placeholder="admin2@apiview.tech"
                            value={superForm.email}
                            onChange={(e) => setSuperForm({ ...superForm, email: e.target.value })}
                            required
                        />
                    </div>
                    <div className={styles.formRow}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <label className={styles.formLabel} htmlFor="sa-pw">
                                Password *
                            </label>
                            <button
                                type="button"
                                onClick={() => setSuperForm({ ...superForm, password: generateStrongPassword() })}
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
                            id="sa-pw"
                            type="text"
                            value={superForm.password}
                            onChange={(e) => setSuperForm({ ...superForm, password: e.target.value })}
                            required
                        />
                    </div>
                </form>
            </Modal>

            {/* UI-only Moderation Confirmation */}
            <ConfirmDialog
                isOpen={Boolean(confirmAction)}
                onClose={() => setConfirmAction(null)}
                onConfirm={handleConfirmUiAction}
                title={
                    confirmAction?.type === 'delete'
                        ? `Delete User "${confirmAction?.target?.username}" (UI)`
                        : confirmAction?.type === 'role'
                        ? `Switch Role for "${confirmAction?.target?.username}" (UI)`
                        : confirmAction?.target?.isBannedUi
                        ? `Unban User "${confirmAction?.target?.username}" (UI)`
                        : `Ban User "${confirmAction?.target?.username}" (UI)`
                }
                confirmLabel={
                    confirmAction?.type === 'delete'
                        ? 'Delete in UI'
                        : confirmAction?.type === 'role'
                        ? 'Switch Role (UI)'
                        : confirmAction?.target?.isBannedUi
                        ? 'Unban in UI'
                        : 'Ban in UI'
                }
                variant={confirmAction?.type === 'delete' ? 'destructive' : 'default'}
            >
                {confirmAction?.type === 'ban' && !confirmAction?.target?.isBannedUi ? (
                    <div className={styles.formGroup}>
                        <p style={{ margin: 0 }}>
                            Marks <strong>{confirmAction?.target?.username}</strong> as suspended in the dashboard.
                        </p>
                        <Input
                            value={banReason}
                            onChange={(e) => setBanReason(e.target.value)}
                            placeholder="Reason for suspension..."
                        />
                    </div>
                ) : (
                    <p style={{ margin: 0 }}>
                        {confirmAction?.type === 'delete' &&
                            `Removes ${confirmAction?.target?.username} from the local UI user directory.`}
                        {confirmAction?.type === 'role' &&
                            `Toggles ${confirmAction?.target?.username} between Client Admin and Client Viewer in the UI preview.`}
                        {confirmAction?.type === 'ban' &&
                            confirmAction?.target?.isBannedUi &&
                            `Restores active status in the UI for ${confirmAction?.target?.username}.`}
                    </p>
                )}
            </ConfirmDialog>
        </div>
    );
}
