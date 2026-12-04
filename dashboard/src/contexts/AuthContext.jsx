import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { authApi } from '../api/api';
import { ROLES } from '../constants';
import { localRegistry } from '../lib/localRegistry';

const AuthContext = createContext(null);

const SELECTED_CLIENT_STORAGE_KEY = 'api_monitor_selected_client_id';

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [isAuthenticated, setIsAuthenticated] = useState(null);
    const [selectedClientId, setSelectedClientIdState] = useState(() => {
        try {
            return localStorage.getItem(SELECTED_CLIENT_STORAGE_KEY) || '';
        } catch {
            return '';
        }
    });
    const queryClient = useQueryClient();

    const syncUser = useCallback((profile) => {
        setUser(profile);
        setIsAuthenticated(Boolean(profile));
        if (profile?._id) {
            localRegistry.upsertUser(profile);
        }
        if (profile?.clientId) {
            localRegistry.upsertClient({
                _id: String(profile.clientId),
                name: `Organization (${String(profile.clientId).slice(-6)})`,
                isLinkedPlaceholder: true,
            });
        }
    }, []);

    const refreshProfile = useCallback(async (signal) => {
        const res = await authApi.getProfile({ signal });
        const profile = res?.data ?? null;
        syncUser(profile);
        return profile;
    }, [syncUser]);

    useEffect(() => {
        const controller = new AbortController();
        refreshProfile(controller.signal).catch((err) => {
            if (err.name !== 'CanceledError' && err.name !== 'AbortError') {
                setUser(null);
                setIsAuthenticated(false);
            }
        });
        return () => controller.abort();
    }, [refreshProfile]);

    const handleLoginSuccess = useCallback(async (loginUser) => {
        if (loginUser?._id) {
            syncUser(loginUser);
        } else {
            await refreshProfile();
        }
    }, [refreshProfile, syncUser]);

    const handleAccountVerified = useCallback(async (verifiedUser) => {
        if (verifiedUser?._id) {
            syncUser(verifiedUser);
        } else {
            await refreshProfile();
        }
        queryClient.invalidateQueries();
    }, [queryClient, refreshProfile, syncUser]);

    const handleLogout = useCallback(async () => {
        try {
            await authApi.logout();
        } catch {
            // Clear local session state even if network call fails
        }
        queryClient.clear();
        setUser(null);
        setIsAuthenticated(false);
    }, [queryClient]);

    useEffect(() => {
        if (isAuthenticated !== true) return;
        const handle401 = () => {
            queryClient.clear();
            setUser(null);
            setIsAuthenticated(false);
        };
        window.addEventListener('auth:unauthorized', handle401);
        return () => window.removeEventListener('auth:unauthorized', handle401);
    }, [isAuthenticated, queryClient]);

    const setSelectedClientId = useCallback((clientId) => {
        const val = clientId || '';
        setSelectedClientIdState(val);
        try {
            if (val) {
                localStorage.setItem(SELECTED_CLIENT_STORAGE_KEY, val);
            } else {
                localStorage.removeItem(SELECTED_CLIENT_STORAGE_KEY);
            }
        } catch {
            // Ignore storage errors
        }
    }, []);

    const role = user?.role ?? null;
    const isVerified = Boolean(user?.isVerified);
    const isSuperAdmin = role === ROLES.SUPER_ADMIN;
    const isClientAdmin = role === ROLES.CLIENT_ADMIN;
    const isClientViewer = role === ROLES.CLIENT_VIEWER;

    const effectiveClientId = useMemo(() => {
        if (isSuperAdmin) {
            return selectedClientId || '';
        }
        return user?.clientId ? String(user.clientId) : '';
    }, [isSuperAdmin, selectedClientId, user?.clientId]);

    const hasRole = useCallback(
        (allowedRoles = []) => {
            if (!allowedRoles || allowedRoles.length === 0) return true;
            return Boolean(role && allowedRoles.includes(role));
        },
        [role]
    );

    const value = useMemo(
        () => ({
            user,
            role,
            clientId: user?.clientId ? String(user.clientId) : '',
            effectiveClientId,
            selectedClientId,
            setSelectedClientId,
            permissions: user?.permissions ?? {},
            isAuthenticated,
            isVerified,
            isSuperAdmin,
            isClientAdmin,
            isClientViewer,
            hasRole,
            refreshProfile,
            onLoginSuccess: handleLoginSuccess,
            onAccountVerified: handleAccountVerified,
            logout: handleLogout,
        }),
        [
            user,
            role,
            effectiveClientId,
            selectedClientId,
            setSelectedClientId,
            isAuthenticated,
            isVerified,
            isSuperAdmin,
            isClientAdmin,
            isClientViewer,
            hasRole,
            refreshProfile,
            handleLoginSuccess,
            handleAccountVerified,
            handleLogout,
        ]
    );

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
    return ctx;
}
