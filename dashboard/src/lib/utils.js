import { clsx } from 'clsx';

export function cn(...inputs) {
    return clsx(inputs);
}

export function getMethodColor(method) {
    const palette = {
        GET: { background: 'rgba(59,130,246,0.2)', color: '#60a5fa', borderColor: 'rgba(59,130,246,0.5)' },
        POST: { background: 'rgba(34,197,94,0.2)', color: '#4ade80', borderColor: 'rgba(34,197,94,0.5)' },
        PUT: { background: 'rgba(234,179,8,0.2)', color: '#facc15', borderColor: 'rgba(234,179,8,0.5)' },
        DELETE: { background: 'rgba(239,68,68,0.2)', color: '#f87171', borderColor: 'rgba(239,68,68,0.5)' },
        PATCH: { background: 'rgba(249,115,22,0.2)', color: '#fb923c', borderColor: 'rgba(249,115,22,0.5)' },
    };
    return palette[method] ?? { background: 'rgba(100,116,139,0.2)', color: '#94a3b8', borderColor: 'rgba(100,116,139,0.5)' };
}

export function getStatusVariant(status) {
    if (status >= 200 && status < 300) return 'success';
    if (status >= 400 && status < 500) return 'warning';
    return 'destructive';
}

export function extractErrorMessage(err, fallback = 'Something went wrong') {
    const data = err?.response?.data;
    if (Array.isArray(data?.errors) && data.errors.length > 0) {
        return data.errors.join(' • ');
    }
    return data?.message || err?.message || fallback;
}

export function getTimeRangeParams(rangeId, TIME_RANGES) {
    const match = TIME_RANGES.find((r) => r.id === rangeId) || TIME_RANGES[2];
    const end = new Date();
    const start = new Date(end.getTime() - match.hours * 60 * 60 * 1000);
    return {
        startTime: start.toISOString(),
        endTime: end.toISOString(),
    };
}

export function validateStrongPassword(password) {
    const checks = [
        { id: 'length', label: 'At least 8 characters', valid: (password || '').length >= 8 },
        { id: 'upper', label: 'One uppercase letter (A-Z)', valid: /[A-Z]/.test(password || '') },
        { id: 'lower', label: 'One lowercase letter (a-z)', valid: /[a-z]/.test(password || '') },
        { id: 'number', label: 'One number (0-9)', valid: /[0-9]/.test(password || '') },
        { id: 'symbol', label: 'One special character (!@#$...)', valid: /[^A-Za-z0-9]/.test(password || '') },
    ];
    return {
        checks,
        isValid: checks.every((c) => c.valid),
    };
}

export function generateStrongPassword() {
    const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const lower = 'abcdefghijkmnopqrstuvwxyz';
    const digits = '23456789';
    const symbols = '!@#$%^&*';
    const all = upper + lower + digits + symbols;

    const pick = (str) => str[Math.floor(Math.random() * str.length)];
    const chars = [
        pick(upper),
        pick(upper),
        pick(lower),
        pick(lower),
        pick(digits),
        pick(digits),
        pick(symbols),
        pick(symbols),
    ];
    for (let i = chars.length; i < 14; i++) {
        chars.push(pick(all));
    }
    return chars.sort(() => Math.random() - 0.5).join('');
}

export function formatDateTime(value) {
    if (!value) return '--';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '--';
    return d.toLocaleString();
}

export function formatShortDate(value) {
    if (!value) return '--';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '--';
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function generateSlugPreview(name) {
    return (name || '')
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .trim();
}
