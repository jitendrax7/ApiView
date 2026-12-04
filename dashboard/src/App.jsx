import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Login from './components/Login';
import { AccountVerificationModal } from './components/AccountVerificationModal';
import { DashboardLayout } from './components/layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { ThemeProvider } from './contexts/ThemeContext';
import { ToastProvider } from './contexts/ToastContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ROLES } from './constants';
import ErrorBoundary from './components/ErrorBoundary';

const OverviewPage = lazy(() => import('./pages/OverviewPage').then((m) => ({ default: m.OverviewPage })));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })));
const ApiKeysPage = lazy(() => import('./pages/ApiKeysPage').then((m) => ({ default: m.ApiKeysPage })));
const ClientsPage = lazy(() => import('./pages/ClientsPage').then((m) => ({ default: m.ClientsPage })));
const UsersPage = lazy(() => import('./pages/UsersPage').then((m) => ({ default: m.UsersPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));

const pageFallback = (
    <div style={{ height: '60vh', display: 'grid', placeItems: 'center' }}>Loading…</div>
);

function AuthGate() {
    const {
        isAuthenticated,
        isVerified,
        isSuperAdmin,
        user,
        onLoginSuccess,
        onAccountVerified,
        logout,
    } = useAuth();

    if (isAuthenticated === null) {
        return (
            <div style={{ height: '100vh', display: 'grid', placeItems: 'center' }}>
                Checking authentication…
            </div>
        );
    }

    if (!isAuthenticated) {
        return <Login onLoginSuccess={onLoginSuccess} />;
    }

    return (
        <>
            <div
                aria-hidden={!isVerified}
                style={
                    !isVerified
                        ? { filter: 'blur(4px)', pointerEvents: 'none', userSelect: 'none' }
                        : undefined
                }
            >
                <DashboardLayout>
                    <Suspense fallback={pageFallback}>
                        <Routes>
                            <Route
                                path="/"
                                element={
                                    isSuperAdmin ? (
                                        <Navigate to="/clients" replace />
                                    ) : (
                                        <OverviewPage />
                                    )
                                }
                            />
                            <Route
                                path="/analytics"
                                element={
                                    <ProtectedRoute allowedRoles={[ROLES.CLIENT_ADMIN, ROLES.CLIENT_VIEWER]}>
                                        <AnalyticsPage />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/api-keys"
                                element={
                                    <ProtectedRoute allowedRoles={[ROLES.CLIENT_ADMIN, ROLES.CLIENT_VIEWER]}>
                                        <ApiKeysPage />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/clients"
                                element={
                                    <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
                                        <ClientsPage />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/users"
                                element={
                                    <ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.CLIENT_ADMIN]}>
                                        <UsersPage />
                                    </ProtectedRoute>
                                }
                            />
                            <Route path="/settings" element={<SettingsPage />} />
                            <Route
                                path="*"
                                element={<Navigate to={isSuperAdmin ? '/clients' : '/'} replace />}
                            />
                        </Routes>
                    </Suspense>
                </DashboardLayout>
            </div>
            {!isVerified && (
                <AccountVerificationModal
                    user={user}
                    onVerified={onAccountVerified}
                    onLogout={logout}
                />
            )}
        </>
    );
}

function App() {
    return (
        <ErrorBoundary>
            <ThemeProvider>
                <ToastProvider>
                    <BrowserRouter>
                        <AuthProvider>
                            <AuthGate />
                        </AuthProvider>
                    </BrowserRouter>
                </ToastProvider>
            </ThemeProvider>
        </ErrorBoundary>
    );
}

export default App;
