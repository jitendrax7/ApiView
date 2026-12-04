import { Building2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useLocalRegistry } from '../../lib/localRegistry';

export function ClientScopeSelector({
    value,
    onChange,
    allowAll = true,
    allLabel = 'All Clients (Global)',
    label = 'Client Scope',
    compact = false,
}) {
    const { isSuperAdmin } = useAuth();
    const registry = useLocalRegistry();

    if (!isSuperAdmin) return null;

    const activeClients = registry.clients.filter(
        (c) => !registry.deletedClientIds.includes(c._id)
    );

    return (
        <div
            style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: compact ? '0.25rem 0.625rem' : '0.375rem 0.75rem',
                borderRadius: '0.5rem',
                border: '1px solid hsl(var(--border))',
                background: 'hsl(var(--card) / 0.75)',
                color: 'hsl(var(--foreground))',
                fontSize: '0.875rem',
            }}
        >
            <Building2 size={15} style={{ color: 'hsl(var(--primary))', flexShrink: 0 }} aria-hidden="true" />
            {!compact && (
                <span style={{ color: 'hsl(var(--muted-foreground))', fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                    {label}:
                </span>
            )}
            <select
                aria-label={label}
                value={value || ''}
                onChange={(e) => onChange(e.target.value)}
                style={{
                    background: 'transparent',
                    color: 'hsl(var(--foreground))',
                    border: 'none',
                    outline: 'none',
                    fontSize: '0.85rem',
                    fontWeight: 500,
                    cursor: 'pointer',
                    maxWidth: '14rem',
                }}
            >
                {allowAll && (
                    <option value="" style={{ background: 'hsl(var(--card))', color: 'hsl(var(--foreground))' }}>
                        {allLabel}
                    </option>
                )}
                {!allowAll && !value && (
                    <option value="" style={{ background: 'hsl(var(--card))', color: 'hsl(var(--foreground))' }}>
                        Select a client…
                    </option>
                )}
                {activeClients.map((client) => {
                    const isBanned = Boolean(registry.bannedClients[client._id]);
                    return (
                        <option
                            key={client._id}
                            value={client._id}
                            style={{ background: 'hsl(var(--card))', color: 'hsl(var(--foreground))' }}
                        >
                            {client.name} {isBanned ? '(Banned)' : ''}
                        </option>
                    );
                })}
            </select>
        </div>
    );
}
