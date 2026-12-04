import { useState, useEffect } from 'react';

const STORAGE_KEY = 'api_monitor_ui_registry_v1';
const REGISTRY_EVENT = 'api-monitor:registry-updated';

const DEFAULT_STATE = {
    clients: [],
    users: [],
    bannedClients: {}, // { [clientId]: { reason, bannedAt } }
    deletedClientIds: [],
    clientSettingsOverrides: {}, // { [clientId]: { dataRetentionDays, alertsEnabled, timezone } }
    bannedUsers: {}, // { [userId]: { reason, bannedAt } }
    deletedUserIds: [],
    userRoleOverrides: {}, // { [userId]: 'client_admin' | 'client_viewer' }
    revokedKeyIds: [],
    deletedKeyIds: [],
};

function readStore() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return { ...DEFAULT_STATE };
        const parsed = JSON.parse(raw);
        return { ...DEFAULT_STATE, ...parsed };
    } catch {
        return { ...DEFAULT_STATE };
    }
}

function writeStore(nextState) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
        window.dispatchEvent(new Event(REGISTRY_EVENT));
    } catch {
        // Ignore storage quota errors
    }
}

export const localRegistry = {
    getState: readStore,

    upsertClient(client) {
        if (!client?._id) return;
        const state = readStore();
        const existingIdx = state.clients.findIndex((c) => c._id === client._id);
        const normalized = {
            ...client,
            _id: String(client._id),
            name: client.name || `Client ${String(client._id).slice(-6)}`,
            slug: client.slug || '',
            email: client.email || '',
            description: client.description || '',
            website: client.website || '',
            isActive: client.isActive ?? true,
            settings: client.settings || {
                dataRetentionDays: 30,
                alertsEnabled: true,
                timezone: 'UTC',
            },
            createdAt: client.createdAt || new Date().toISOString(),
        };

        const clients = [...state.clients];
        if (existingIdx >= 0) {
            clients[existingIdx] = { ...clients[existingIdx], ...normalized };
        } else {
            clients.unshift(normalized);
        }

        const deletedClientIds = state.deletedClientIds.filter((id) => id !== normalized._id);
        writeStore({ ...state, clients, deletedClientIds });
    },

    toggleBanClient(clientId, reason = 'Suspended by administrator') {
        const state = readStore();
        const bannedClients = { ...state.bannedClients };
        if (bannedClients[clientId]) {
            delete bannedClients[clientId];
        } else {
            bannedClients[clientId] = { reason, bannedAt: new Date().toISOString() };
        }
        writeStore({ ...state, bannedClients });
        return Boolean(bannedClients[clientId]);
    },

    deleteClient(clientId) {
        const state = readStore();
        const deletedClientIds = Array.from(new Set([...state.deletedClientIds, clientId]));
        writeStore({ ...state, deletedClientIds });
    },

    updateClientSettings(clientId, settings) {
        const state = readStore();
        const clientSettingsOverrides = {
            ...state.clientSettingsOverrides,
            [clientId]: {
                ...(state.clientSettingsOverrides[clientId] || {}),
                ...settings,
            },
        };
        writeStore({ ...state, clientSettingsOverrides });
    },

    upsertUser(user) {
        if (!user?._id) return;
        const state = readStore();
        const normalized = {
            ...user,
            _id: String(user._id),
            clientId: user.clientId ? String(user.clientId) : null,
            createdAt: user.createdAt || new Date().toISOString(),
        };
        const existingIdx = state.users.findIndex((u) => u._id === normalized._id);
        const users = [...state.users];
        if (existingIdx >= 0) {
            users[existingIdx] = { ...users[existingIdx], ...normalized };
        } else {
            users.unshift(normalized);
        }
        const deletedUserIds = state.deletedUserIds.filter((id) => id !== normalized._id);
        writeStore({ ...state, users, deletedUserIds });
    },

    toggleBanUser(userId, reason = 'Suspended in UI') {
        const state = readStore();
        const bannedUsers = { ...state.bannedUsers };
        if (bannedUsers[userId]) {
            delete bannedUsers[userId];
        } else {
            bannedUsers[userId] = { reason, bannedAt: new Date().toISOString() };
        }
        writeStore({ ...state, bannedUsers });
        return Boolean(bannedUsers[userId]);
    },

    deleteUser(userId) {
        const state = readStore();
        const deletedUserIds = Array.from(new Set([...state.deletedUserIds, userId]));
        writeStore({ ...state, deletedUserIds });
    },

    setUserRoleOverride(userId, role) {
        const state = readStore();
        const userRoleOverrides = {
            ...state.userRoleOverrides,
            [userId]: role,
        };
        writeStore({ ...state, userRoleOverrides });
    },

    toggleRevokeKey(keyId) {
        const state = readStore();
        const exists = state.revokedKeyIds.includes(keyId);
        const revokedKeyIds = exists
            ? state.revokedKeyIds.filter((id) => id !== keyId)
            : [...state.revokedKeyIds, keyId];
        writeStore({ ...state, revokedKeyIds });
        return !exists;
    },

    deleteKey(keyId) {
        const state = readStore();
        const deletedKeyIds = Array.from(new Set([...state.deletedKeyIds, keyId]));
        writeStore({ ...state, deletedKeyIds });
    },
};

export function useLocalRegistry() {
    const [registry, setRegistry] = useState(readStore);

    useEffect(() => {
        const sync = () => setRegistry(readStore());
        window.addEventListener(REGISTRY_EVENT, sync);
        window.addEventListener('storage', sync);
        return () => {
            window.removeEventListener(REGISTRY_EVENT, sync);
            window.removeEventListener('storage', sync);
        };
    }, []);

    return registry;
}
