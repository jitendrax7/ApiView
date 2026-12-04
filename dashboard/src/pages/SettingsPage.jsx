import { useState } from 'react';
import { Palette, UserCheck, Shield, Check, Copy, X } from 'lucide-react';
import {
    Badge,
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    RoleBadge,
} from '../components/ui';
import { ThemeSelector } from '../components/ThemeSelector';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { ROLE_META, ROLES } from '../constants';
import { formatShortDate } from '../lib/utils';
import styles from '../styles/modules/pages/PageComponents.module.scss';

const CAPABILITY_MATRIX = [
    { feature: 'View Overview & Traffic Analytics', superAdmin: false, clientAdmin: true, clientViewer: true },
    { feature: 'Inspect API Keys', superAdmin: false, clientAdmin: true, clientViewer: true },
    { feature: 'Create / Manage API Keys', superAdmin: false, clientAdmin: true, clientViewer: false },
    { feature: 'Create Client Users (Admin / Viewer)', superAdmin: true, clientAdmin: true, clientViewer: false },
    { feature: 'Export Analytics CSV', superAdmin: false, clientAdmin: true, clientViewer: false },
    { feature: 'Onboard Clients & Manage Tenants', superAdmin: true, clientAdmin: false, clientViewer: false },
    { feature: 'Register Platform Super Admins', superAdmin: true, clientAdmin: false, clientViewer: false },
];

export function SettingsPage() {
    const { user, permissions } = useAuth();
    const toast = useToast();
    const [copied, setCopied] = useState(false);

    const handleCopyClientId = async () => {
        if (!user?.clientId) return;
        try {
            await navigator.clipboard.writeText(String(user.clientId));
            setCopied(true);
            toast('Client ID copied', 'success');
            setTimeout(() => setCopied(false), 1800);
        } catch {
            toast('Unable to copy automatically', 'error');
        }
    };

    const permEntries = [
        { key: 'canViewAnalytics', label: 'View Analytics' },
        { key: 'canCreateApiKeys', label: 'Create API Keys' },
        { key: 'canManageUsers', label: 'Manage Users' },
        { key: 'canExportData', label: 'Export Data' },
    ];

    const roleMeta = ROLE_META[user?.role];

    return (
        <div className={styles.pageContainer}>
            <div className={styles.pageHeader}>
                <h2>Settings</h2>
                <p>Manage dashboard appearance, inspect your profile, and review role permissions</p>
            </div>

            {user && (
                <Card className={styles.sectionCard}>
                    <CardHeader>
                        <div className={styles.cardTitleRow}>
                            <UserCheck className={styles.cardTitleIcon} aria-hidden="true" />
                            <CardTitle>Profile &amp; Access Scope</CardTitle>
                        </div>
                        <CardDescription>
                            {roleMeta?.description || 'Your active Apiview session details'}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className={styles.formGroup}>
                        <div className={styles.kpiGrid}>
                            <div>
                                <p className={styles.kpiLabel}>Username</p>
                                <p style={{ margin: 0, fontWeight: 600 }}>{user.username}</p>
                            </div>
                            <div>
                                <p className={styles.kpiLabel}>Email</p>
                                <p style={{ margin: 0, fontWeight: 600 }}>{user.email}</p>
                            </div>
                            <div>
                                <p className={styles.kpiLabel}>Assigned Role</p>
                                <div style={{ marginTop: '0.2rem' }}>
                                    <RoleBadge role={user.role} />
                                </div>
                            </div>
                            <div>
                                <p className={styles.kpiLabel}>Member Since</p>
                                <p style={{ margin: 0, fontWeight: 600 }}>{formatShortDate(user.createdAt)}</p>
                            </div>
                        </div>

                        {user.clientId && (
                            <div className={styles.codeBox}>
                                <span>Client Organization ID: {String(user.clientId)}</span>
                                <button
                                    type="button"
                                    onClick={handleCopyClientId}
                                    style={{
                                        background: 'transparent',
                                        border: 'none',
                                        color: 'hsl(var(--foreground))',
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.3rem',
                                        fontSize: '0.78rem',
                                    }}
                                >
                                    {copied ? <Check size={14} /> : <Copy size={14} />}
                                    Copy
                                </button>
                            </div>
                        )}

                        <div>
                            <p className={styles.kpiLabel} style={{ marginBottom: '0.5rem' }}>
                                Effective Permissions
                            </p>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                                {permEntries.map((item) => {
                                    const allowed = user.role === ROLES.SUPER_ADMIN || Boolean(permissions?.[item.key]);
                                    return (
                                        <Badge key={item.key} variant={allowed ? 'success' : 'secondary'}>
                                            {allowed ? '✓ ' : '✕ '}
                                            {item.label}
                                        </Badge>
                                    );
                                })}
                            </div>
                        </div>
                    </CardContent>
                </Card>
            )}

            <Card className={styles.sectionCard}>
                <CardHeader>
                    <div className={styles.cardTitleRow}>
                        <Palette className={styles.cardTitleIcon} aria-hidden="true" />
                        <CardTitle>Appearance</CardTitle>
                    </div>
                    <CardDescription>Customize the look and feel of your dashboard</CardDescription>
                </CardHeader>
                <CardContent>
                    <ThemeSelector />
                </CardContent>
            </Card>

            <Card className={styles.sectionCard}>
                <CardHeader>
                    <div className={styles.cardTitleRow}>
                        <Shield className={styles.cardTitleIcon} aria-hidden="true" />
                        <CardTitle>Role-Based Access Matrix</CardTitle>
                    </div>
                    <CardDescription>
                        Capabilities across Super Admin, Client Admin, and Client Viewer roles
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className={styles.tableWrapper}>
                        <table className={styles.dataTable}>
                            <thead>
                                <tr>
                                    <th>Capability</th>
                                    <th>Super Admin</th>
                                    <th>Client Admin</th>
                                    <th>Client Viewer</th>
                                </tr>
                            </thead>
                            <tbody>
                                {CAPABILITY_MATRIX.map((row) => (
                                    <tr key={row.feature}>
                                        <td>{row.feature}</td>
                                        <td>
                                            {row.superAdmin ? (
                                                <Check size={16} style={{ color: '#22c55e' }} />
                                            ) : (
                                                <X size={16} style={{ color: 'hsl(var(--muted-foreground))' }} />
                                            )}
                                        </td>
                                        <td>
                                            {row.clientAdmin ? (
                                                <Check size={16} style={{ color: '#22c55e' }} />
                                            ) : (
                                                <X size={16} style={{ color: 'hsl(var(--muted-foreground))' }} />
                                            )}
                                        </td>
                                        <td>
                                            {row.clientViewer ? (
                                                <Check size={16} style={{ color: '#22c55e' }} />
                                            ) : (
                                                <X size={16} style={{ color: 'hsl(var(--muted-foreground))' }} />
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
