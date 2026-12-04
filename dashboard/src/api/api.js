import axios from 'axios';

const API_BASE_URL = import.meta?.env?.VITE_API_BASE_URL ?? '/api';

const api = axios.create({
    baseURL: API_BASE_URL,
    headers: {
        'Content-Type': 'application/json',
    },
    withCredentials: true,
});

api.interceptors.response.use(
    (response) => response,
    (error) => {
        const isAuthRoute = error.config?.url?.includes('/auth/');
        if (error.response?.status === 401 && !isAuthRoute) {
            window.dispatchEvent(new Event('auth:unauthorized'));
        }
        return Promise.reject(error);
    }
);

export const authApi = {
    onboardSuperAdmin: async (userData) => {
        const response = await api.post('/auth/onboard-super-admin', userData);
        return response.data;
    },
    login: async (credentials) => {
        const response = await api.post('/auth/login', credentials);
        return response.data;
    },
    register: async (userData) => {
        const response = await api.post('/auth/register', userData);
        return response.data;
    },
    getProfile: async (options) => {
        const response = await api.get('/auth/profile', { signal: options?.signal });
        return response.data;
    },
    logout: async () => {
        const response = await api.get('/auth/logout');
        return response.data;
    },
    sendAccountVerifyOtp: async () => {
        const response = await api.get('/auth/accountverifyotp');
        return response.data;
    },
    verifyAccountOtp: async (otp) => {
        const response = await api.post('/auth/verifyaccountotp', { otp });
        return response.data;
    },
};

export const analyticsApi = {
    getDashboard: async (params = {}) => {
        const cleanParams = Object.fromEntries(
            Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
        );
        const response = await api.get('/analytics/dashboard', { params: cleanParams });
        const payload = response.data || {};

        payload.data = payload.data || {};

        payload.data.stats = payload.data.stats ?? {
            totalHits: 0,
            avgLatency: 0,
            errorRate: 0,
            errorHits: 0,
            successHits: 0,
            uniqueServices: 0,
            uniqueEndpoints: 0,
        };

        payload.data.topEndpoints = payload.data.topEndpoints ?? [];
        payload.data.recentActivity = payload.data.recentActitivy ?? payload.data.recentActivity ?? [];

        return payload;
    },
    getStats: async (params = {}) => {
        const cleanParams = Object.fromEntries(
            Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
        );
        const response = await api.get('/analytics/stats', { params: cleanParams });
        return response.data;
    },
};

export const clientApi = {
    onboardClient: async (clientData) => {
        const response = await api.post('/admin/clients/onboard', clientData);
        return response.data;
    },
    createClientUser: async (clientId, userData) => {
        const response = await api.post(`/admin/clients/${clientId}/users`, userData);
        return response.data;
    },
    getClientUsers: async (clientId) => {
        const response = await api.get(`/admin/clients/${clientId}/users`);
        return response.data;
    },
    createApiKey: async (clientId, keyData) => {
        const response = await api.post(`/admin/clients/${clientId}/api/keys`, keyData);
        return response.data;
    },
    getClientApiKeys: async (clientId) => {
        const response = await api.get(`/admin/clients/${clientId}/api/keys`);
        return response.data;
    },
};

export default api;
