import { Shield, ShieldCheck, Eye } from 'lucide-react';
import { Badge } from './Badge';
import { ROLE_META, ROLES } from '../../constants';

const ROLE_ICONS = {
    [ROLES.SUPER_ADMIN]: ShieldCheck,
    [ROLES.CLIENT_ADMIN]: Shield,
    [ROLES.CLIENT_VIEWER]: Eye,
};

export function RoleBadge({ role, short = false }) {
    const meta = ROLE_META[role] || {
        label: role || 'Unknown',
        shortLabel: role || 'Unknown',
        badgeVariant: 'outline',
    };
    const Icon = ROLE_ICONS[role] || Eye;

    return (
        <Badge variant={meta.badgeVariant} style={{ gap: '0.35rem', whiteSpace: 'nowrap' }}>
            <Icon size={12} aria-hidden="true" />
            <span>{short ? meta.shortLabel : meta.label}</span>
        </Badge>
    );
}
