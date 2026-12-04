import { useNavigate } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { ROLE_META } from '../constants';
import { Button, Card, CardContent, RoleBadge } from './ui';
import styles from '../styles/modules/pages/PageComponents.module.scss';

export function ProtectedRoute({ allowedRoles = [], children }) {
    const { role, isSuperAdmin, hasRole } = useAuth();
    const navigate = useNavigate();

    if (hasRole(allowedRoles)) {
        return children;
    }

    const requiredLabels = allowedRoles
        .map((r) => ROLE_META[r]?.label || r)
        .join(' or ');

    return (
        <div className={styles.pageContainer}>
            <Card className={styles.sectionCard}>
                <CardContent style={{ padding: '3rem 1.5rem', textAlign: 'center' }}>
                    <div
                        style={{
                            width: '3.5rem',
                            height: '3.5rem',
                            margin: '0 auto 1rem',
                            borderRadius: '50%',
                            background: 'rgba(239, 68, 68, 0.14)',
                            color: '#ef4444',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                        }}
                    >
                        <ShieldAlert size={28} aria-hidden="true" />
                    </div>
                    <h2 style={{ margin: '0 0 0.5rem', fontSize: '1.375rem', fontWeight: 700 }}>
                        Access Restricted
                    </h2>
                    <p
                        style={{
                            margin: '0 auto 1rem',
                            maxWidth: '28rem',
                            color: 'hsl(var(--muted-foreground))',
                            fontSize: '0.9rem',
                            lineHeight: 1.5,
                        }}
                    >
                        Your current role does not have permission to view this page. Required access:{' '}
                        <strong>{requiredLabels}</strong>.
                    </p>
                    <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1.5rem' }}>
                        <RoleBadge role={role} />
                    </div>
                    <Button variant="default" onClick={() => navigate(isSuperAdmin ? '/clients' : '/')}>
                        <ArrowLeft size={16} />
                        {isSuperAdmin ? 'Back to Clients' : 'Back to Overview'}
                    </Button>
                </CardContent>
            </Card>
        </div>
    );
}
