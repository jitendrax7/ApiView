import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ShieldAlert, MailCheck, Loader2, LogOut, RotateCcw, KeyRound } from 'lucide-react';
import { authApi } from '../api/api';
import { extractErrorMessage } from '../lib/utils';
import { useToast } from '../contexts/ToastContext';
import { Button, Input } from './ui';
import styles from '../styles/modules/ui/AccountVerificationModal.module.scss';

export function AccountVerificationModal({ user, onVerified, onLogout }) {
    const [step, setStep] = useState('prompt'); // 'prompt' | 'otp'
    const [otp, setOtp] = useState('');
    const [error, setError] = useState('');
    const addToast = useToast();

    const sendOtpMutation = useMutation({
        mutationFn: authApi.sendAccountVerifyOtp,
        onSuccess: (res) => {
            setError('');
            setStep('otp');
            addToast(res?.message || 'Verification OTP sent to your email', 'success');
        },
        onError: (err) => {
            setError(extractErrorMessage(err, 'Failed to send verification OTP'));
        },
    });

    const verifyOtpMutation = useMutation({
        mutationFn: (code) => authApi.verifyAccountOtp(code),
        onSuccess: async (res) => {
            setError('');
            addToast(res?.message || 'Account verified successfully', 'success');
            await onVerified?.(res?.data?.user);
        },
        onError: (err) => {
            setError(extractErrorMessage(err, 'Invalid or expired OTP'));
        },
    });

    const isSending = sendOtpMutation.isPending;
    const isVerifying = verifyOtpMutation.isPending;

    const handleSendOtp = () => {
        setError('');
        sendOtpMutation.mutate();
    };

    const handleVerifySubmit = (e) => {
        e.preventDefault();
        const trimmedOtp = otp.trim();
        if (!trimmedOtp) {
            setError('Please enter the verification OTP');
            return;
        }
        setError('');
        verifyOtpMutation.mutate(trimmedOtp);
    };

    return (
        <div
            className={styles.overlay}
            role="dialog"
            aria-modal="true"
            aria-labelledby="account-verify-title"
        >
            <div className={styles.dialog}>
                <div className={styles.header}>
                    <div className={`${styles.iconBadge} ${step === 'otp' ? styles.sent : ''}`}>
                        {step === 'otp' ? (
                            <MailCheck size={26} aria-hidden="true" />
                        ) : (
                            <ShieldAlert size={26} aria-hidden="true" />
                        )}
                    </div>

                    <h2 id="account-verify-title" className={styles.title}>
                        {step === 'otp' ? 'Enter Verification OTP' : 'Account Not Verified'}
                    </h2>

                    <p className={styles.subtitle}>
                        {step === 'otp'
                            ? 'We sent a 6-digit verification code to your email. Enter it below to verify your account.'
                            : 'Your account is not verified yet. Click below to send an OTP to your email and verify your account.'}
                    </p>

                    {user?.email && (
                        <span className={styles.emailPill}>{user.email}</span>
                    )}
                </div>

                <div className={styles.body}>
                    {error && <div className={styles.errorBox}>{error}</div>}

                    {step === 'prompt' ? (
                        <div className={styles.actions}>
                            <Button
                                type="button"
                                onClick={handleSendOtp}
                                disabled={isSending}
                                style={{ width: '100%', height: '2.65rem' }}
                            >
                                {isSending ? (
                                    <>
                                        <Loader2 size={16} className="animate-spin" />
                                        Sending OTP...
                                    </>
                                ) : (
                                    <>
                                        <KeyRound size={16} />
                                        Send OTP &amp; Verify
                                    </>
                                )}
                            </Button>

                            <div className={styles.secondaryRow}>
                                <span style={{ fontSize: '0.75rem', color: 'hsl(var(--muted-foreground))' }}>
                                    Wrong account?
                                </span>
                                <button
                                    type="button"
                                    className={styles.linkButton}
                                    onClick={onLogout}
                                    disabled={isSending}
                                >
                                    <LogOut size={14} />
                                    Logout
                                </button>
                            </div>
                        </div>
                    ) : (
                        <form onSubmit={handleVerifySubmit} className={styles.otpForm}>
                            <Input
                                type="text"
                                inputMode="numeric"
                                autoComplete="one-time-code"
                                maxLength={6}
                                value={otp}
                                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                                placeholder="000000"
                                className={styles.otpInput}
                                disabled={isVerifying || isSending}
                                autoFocus
                                aria-label="One-time verification password"
                            />

                            <Button
                                type="submit"
                                disabled={isVerifying || isSending || otp.trim().length === 0}
                                style={{ width: '100%', height: '2.65rem' }}
                            >
                                {isVerifying ? (
                                    <>
                                        <Loader2 size={16} className="animate-spin" />
                                        Verifying...
                                    </>
                                ) : (
                                    'Verify OTP'
                                )}
                            </Button>

                            <div className={styles.secondaryRow}>
                                <button
                                    type="button"
                                    className={styles.linkButton}
                                    onClick={handleSendOtp}
                                    disabled={isSending || isVerifying}
                                >
                                    <RotateCcw size={14} />
                                    {isSending ? 'Resending...' : 'Resend OTP'}
                                </button>
                                <button
                                    type="button"
                                    className={styles.linkButton}
                                    onClick={onLogout}
                                    disabled={isSending || isVerifying}
                                >
                                    <LogOut size={14} />
                                    Logout
                                </button>
                            </div>
                        </form>
                    )}
                </div>
            </div>
        </div>
    );
}
