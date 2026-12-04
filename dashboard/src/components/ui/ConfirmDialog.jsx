import { AlertTriangle } from 'lucide-react';
import { Modal } from './Modal';
import { Button } from './Button';

export function ConfirmDialog({
    isOpen,
    onClose,
    onConfirm,
    title = 'Confirm action',
    description,
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    variant = 'destructive',
    isPending = false,
    children,
}) {
    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={title}
            description={description}
            footer={
                <>
                    <Button type="button" variant="outline" onClick={onClose} disabled={isPending}>
                        {cancelLabel}
                    </Button>
                    <Button
                        type="button"
                        variant={variant}
                        onClick={onConfirm}
                        disabled={isPending}
                    >
                        {confirmLabel}
                    </Button>
                </>
            }
        >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem' }}>
                <div
                    style={{
                        width: '2.25rem',
                        height: '2.25rem',
                        borderRadius: '0.5rem',
                        background:
                            variant === 'destructive'
                                ? 'rgba(239, 68, 68, 0.14)'
                                : 'rgba(234, 179, 8, 0.14)',
                        color: variant === 'destructive' ? '#ef4444' : '#eab308',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                    }}
                >
                    <AlertTriangle size={18} aria-hidden="true" />
                </div>
                <div style={{ flex: 1, fontSize: '0.875rem', color: 'hsl(var(--muted-foreground))', lineHeight: 1.5 }}>
                    {children}
                </div>
            </div>
        </Modal>
    );
}
