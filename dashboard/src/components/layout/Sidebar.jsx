import { NavLink } from 'react-router-dom';
import {
    LayoutDashboard,
    BarChart3,
    KeyRound,
    Building2,
    Users,
    Settings,
    Zap,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { useAuth } from '../../contexts/AuthContext';
import { ROLES } from '../../constants';
import { RoleBadge } from '../ui';
import styles from '../../styles/modules/layout/Sidebar.module.scss';

export function Sidebar({ isOpen, onClose }) {
    const { user, role, isSuperAdmin, isClientAdmin, isClientViewer } = useAuth();

    const monitorItems = [
        {
            title: 'Overview',
            href: '/',
            icon: LayoutDashboard,
            end: true,
        },
        {
            title: 'Analytics',
            href: '/analytics',
            icon: BarChart3,
        },
        {
            title: 'API Keys',
            href: '/api-keys',
            icon: KeyRound,
            tag: isClientViewer ? 'View' : undefined,
        },
    ];

    const managementItems = [
        ...(isSuperAdmin
            ? [
                  {
                      title: 'Clients',
                      href: '/clients',
                      icon: Building2,
                  },
              ]
            : []),
        ...(isSuperAdmin || isClientAdmin
            ? [
                  {
                      title: 'Users & Access',
                      href: '/users',
                      icon: Users,
                  },
              ]
            : []),
    ];

    const bottomNavItems = [
        {
            title: 'Settings',
            href: '/settings',
            icon: Settings,
        },
    ];

    const initials = (user?.username || 'U')
        .slice(0, 2)
        .toUpperCase();

    return (
        <>
            {isOpen && (
                <div
                    className={styles.mobileOverlay}
                    onClick={onClose}
                    aria-hidden="true"
                />
            )}
            <aside
                className={cn(styles.sidebar, !isOpen && styles.closed)}
                aria-label="Sidebar"
                aria-expanded={isOpen}
            >
                <div className={styles.sidebarContainer}>
                    <div className={styles.logoSection}>
                        <div className={cn(styles.logoIcon, 'theme-logo-bg')}>
                            <Zap aria-hidden="true" />
                        </div>
                        <div className={styles.logoText}>
                            <h2 className="theme-text-gradient">Apiview</h2>
                            <p>API Monitoring Dashboard</p>
                        </div>
                    </div>

                    <nav className={styles.navigation} aria-label="Main navigation">
                        {!isSuperAdmin && (
                            <div className={styles.navGroup}>
                                <div className={styles.navGroupLabel}>Monitoring</div>
                                <div className={styles.navList}>
                                    {monitorItems.map((item) => {
                                        const Icon = item.icon;
                                        return (
                                            <NavLink
                                                key={item.href}
                                                to={item.href}
                                                end={item.end}
                                                onClick={onClose}
                                                className={({ isActive }) =>
                                                    cn(styles.navLink, isActive && styles.active)
                                                }
                                            >
                                                <Icon aria-hidden="true" />
                                                <div className={styles.navItem}>
                                                    <span>{item.title}</span>
                                                    {item.tag && (
                                                        <span className={styles.navSubTag}>{item.tag}</span>
                                                    )}
                                                </div>
                                            </NavLink>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {managementItems.length > 0 && (
                            <div className={styles.navGroup}>
                                <div className={styles.navGroupLabel}>
                                    {role === ROLES.SUPER_ADMIN ? 'Platform Admin' : 'Organization'}
                                </div>
                                <div className={styles.navList}>
                                    {managementItems.map((item) => {
                                        const Icon = item.icon;
                                        return (
                                            <NavLink
                                                key={item.href}
                                                to={item.href}
                                                onClick={onClose}
                                                className={({ isActive }) =>
                                                    cn(styles.navLink, isActive && styles.active)
                                                }
                                            >
                                                <Icon aria-hidden="true" />
                                                <div className={styles.navItem}>
                                                    <span>{item.title}</span>
                                                </div>
                                            </NavLink>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </nav>

                    <div className={styles.bottomNavigation}>
                        {bottomNavItems.map((item) => {
                            const Icon = item.icon;
                            return (
                                <NavLink
                                    key={item.href}
                                    to={item.href}
                                    onClick={onClose}
                                    className={({ isActive }) =>
                                        cn(styles.navLink, isActive && styles.active)
                                    }
                                >
                                    <Icon aria-hidden="true" />
                                    <div className={styles.navItem}>
                                        <span>{item.title}</span>
                                    </div>
                                </NavLink>
                            );
                        })}

                        {user && (
                            <div className={styles.userCard}>
                                <div className={cn(styles.userAvatar, 'theme-logo-bg')}>
                                    {initials}
                                </div>
                                <div className={styles.userMeta}>
                                    <span className={styles.userName}>{user.username}</span>
                                    <div>
                                        <RoleBadge role={user.role} short />
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </aside>
        </>
    );
}
