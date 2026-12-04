import { useState } from 'react';
import { Sidebar } from './Sidebar';
import { Menu, X, LogOut, Clock, RefreshCw } from 'lucide-react';
import { useQueryClient, useIsFetching } from '@tanstack/react-query';
import { useTheme } from '../../contexts/ThemeContext';
import { useAuth } from '../../contexts/AuthContext';
import { useDashboardQuery } from '../../hooks/useDashboardQuery';
import { QUERY_KEYS } from '../../constants';
import { RoleBadge } from '../ui';
import styles from '../../styles/modules/layout/DashboardLayout.module.scss';

export function DashboardLayout({ children }) {
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const { currentTheme } = useTheme();
    const { user, logout, effectiveClientId, isSuperAdmin } = useAuth();
    const queryClient = useQueryClient();
    const isFetching = useIsFetching({ queryKey: QUERY_KEYS.DASHBOARD }) > 0;
    const { dataUpdatedAt } = useDashboardQuery(
        { clientId: effectiveClientId || undefined },
        { enabled: !isSuperAdmin, notifyOnChangeProps: ['dataUpdatedAt'] }
    );

    const lastUpdated = dataUpdatedAt
        ? new Date(dataUpdatedAt).toLocaleTimeString()
        : '--';

    const handleRefresh = () => {
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.DASHBOARD });
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.STATS });
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.API_KEYS });
    };

    const themeClass = currentTheme === 'light' ? styles.themeLight : styles.themeBlack;

    return (
        <div className={`${styles.container} ${themeClass}`}>
            <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
            <div className={styles.mainContent}>
                <header className={styles.header}>
                    <div className={styles.headerContent}>
                        <button
                            className={styles.mobileMenuButton}
                            onClick={() => setSidebarOpen(!sidebarOpen)}
                            aria-label={sidebarOpen ? 'Close menu' : 'Open menu'}
                        >
                            {sidebarOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
                        </button>
                        <div className={styles.pageTitle}>
                            {!isSuperAdmin ? (
                                <p>
                                    <Clock aria-hidden="true" />
                                    Last updated: {lastUpdated}
                                </p>
                            ) : (
                                <p>Apiview Admin Console</p>
                            )}
                        </div>
                        <div className={styles.actionButtons}>
                            {user?.role && (
                                <span className={styles.hiddenText}>
                                    <RoleBadge role={user.role} />
                                </span>
                            )}
                            {!isSuperAdmin && user?.clientId && (
                                <span
                                    className={styles.hiddenText}
                                    style={{
                                        fontSize: '0.75rem',
                                        color: 'hsl(var(--muted-foreground))',
                                        padding: '0.2rem 0.5rem',
                                        borderRadius: '0.375rem',
                                        border: '1px solid hsl(var(--border) / 0.6)',
                                    }}
                                    title={`Client ID: ${user.clientId}`}
                                >
                                    Client: {String(user.clientId).slice(-6)}
                                </span>
                            )}
                            {!isSuperAdmin && (
                                <button
                                    className={styles.refreshButton}
                                    onClick={handleRefresh}
                                    disabled={isFetching}
                                    aria-label="Refresh data"
                                >
                                    <RefreshCw
                                        className={isFetching ? styles.spinning : ''}
                                        aria-hidden="true"
                                    />
                                    <span className={styles.hiddenText}>Refresh</span>
                                </button>
                            )}
                            <button
                                className={styles.logoutButton}
                                onClick={logout}
                                aria-label="Log out"
                            >
                                <LogOut aria-hidden="true" />
                                <span className={styles.hiddenText}>Logout</span>
                            </button>
                        </div>
                    </div>
                </header>
                <main className={styles.pageContent}>
                    {children}
                </main>
            </div>
        </div>
    );
}
