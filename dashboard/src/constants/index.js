export const ROLES = {
    SUPER_ADMIN: 'super_admin',
    CLIENT_ADMIN: 'client_admin',
    CLIENT_VIEWER: 'client_viewer',
};

export const CLIENT_ROLES = [ROLES.CLIENT_ADMIN, ROLES.CLIENT_VIEWER];

export const ROLE_META = {
    [ROLES.SUPER_ADMIN]: {
        label: 'Super Admin',
        shortLabel: 'Super Admin',
        description: 'Platform-wide administrator. Onboards clients, creates client admins & users, and manages platform access.',
        badgeVariant: 'default',
    },
    [ROLES.CLIENT_ADMIN]: {
        label: 'Client Admin',
        shortLabel: 'Client Admin',
        description: 'Organization administrator. Creates API keys, manages client users, exports metrics, and inspects organization analytics.',
        badgeVariant: 'success',
    },
    [ROLES.CLIENT_VIEWER]: {
        label: 'Client Viewer',
        shortLabel: 'Viewer',
        description: 'Read-only organization member. Views API endpoints, traffic analytics, and client API key metadata.',
        badgeVariant: 'secondary',
    },
};

export const API_ENVIRONMENTS = ['production', 'staging', 'development', 'testing'];

export const TIME_RANGES = [
    { id: '1h', label: 'Last 1h', hours: 1 },
    { id: '6h', label: 'Last 6h', hours: 6 },
    { id: '24h', label: 'Last 24h', hours: 24 },
    { id: '7d', label: 'Last 7d', hours: 24 * 7 },
    { id: '30d', label: 'Last 30d', hours: 24 * 30 },
];

export const QUERY_KEYS = {
    PROFILE: ['auth', 'profile'],
    DASHBOARD: ['dashboard'],
    STATS: ['stats'],
    API_KEYS: ['apiKeys'],
    CLIENT_USERS: ['clientUsers'],
};

export const REFETCH_INTERVAL = 30_000;
