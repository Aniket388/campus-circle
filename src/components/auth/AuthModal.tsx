import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { validateNietEmail, validateOtpCode, validatePasswordStrength } from '../../lib/logic';
import { api } from '../../lib/api';
import {
  isSupabaseConfigured,
  sendSupabaseOtp,
  verifySupabaseOtp,
  setSupabasePassword,
  signInSupabaseWithPassword,
} from '../../lib/supabase';
import type { CurrentUser } from '../../types';
import {
  X,
  ShieldCheck,
  Lock,
  Mail,
  CheckCircle,
  RotateCw,
  KeyRound,
  Database,
  AlertCircle,
  Eye,
  EyeOff,
  ArrowLeft,
} from 'lucide-react';
import { AppLogo } from '../common/AppLogo';
import { OtpCodeInput } from './OtpCodeInput';
import { ProfileBuilderModal } from '../profile/ProfileBuilderModal';

interface AuthModalProps {
  initialMode?: 'signin' | 'signup';
  onClose: () => void;
  onSuccess: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  initialMode = 'signup',
  onClose,
  onSuccess,
}) => {
  const { refreshUser } = useAuth();
  const [step, setStep] = useState<
    'email_otp' | 'verify_otp' | 'set_password' | 'password_signin' | 'profile_builder'
  >(initialMode === 'signin' ? 'password_signin' : 'email_otp');

  // Inputs
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Post-OTP Password Creation State
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [pendingProfileSetup, setPendingProfileSetup] = useState(false);

  // OTP Verification State
  const [otpCode, setOtpCode] = useState('');
  const [previewCode, setPreviewCode] = useState<string | null>(null);
  const [usedLocalFallback, setUsedLocalFallback] = useState(false);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [verifiedUser, setVerifiedUser] = useState<CurrentUser | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const supabaseLive = isSupabaseConfigured();
  const emailValidation = email ? validateNietEmail(email) : null;

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const isNetworkReachabilityError = (err: any) => {
    const msg = String(err?.message || err || '').toLowerCase();
    const name = String(err?.name || '').toLowerCase();
    return (
      name.includes('authretryablefetcherror') ||
      err?.status === 0 ||
      msg.includes('failed to fetch') ||
      msg.includes('fetch failed') ||
      msg.includes('networkerror') ||
      msg.includes('network request failed') ||
      msg.includes('load failed') ||
      msg.includes('timeout') ||
      msg.includes('timed out')
    );
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFallbackNotice(null);

    const check = validateNietEmail(email);
    if (!check.valid || !check.normalizedEmail) {
      setError(check.error || 'Please enter an authorized @niet.co.in email address');
      return;
    }

    setLoading(true);
    try {
      let fellBack = !supabaseLive;
      if (supabaseLive) {
        try {
          await sendSupabaseOtp(check.normalizedEmail);
          setPreviewCode(null);
          setUsedLocalFallback(false);
        } catch (sbErr: any) {
          if (isNetworkReachabilityError(sbErr)) {
            fellBack = true;
            setFallbackNotice(
              'Supabase Auth host is unreachable in this preview environment. Using hardened local 6-digit OTP verification.'
            );
          } else {
            throw sbErr;
          }
        }
      }

      if (fellBack) {
        const res = await api.requestOtp(check.normalizedEmail);
        setPreviewCode(res.previewCode || null);
        setUsedLocalFallback(true);
      }

      setEmail(check.normalizedEmail);
      setOtpCode('');
      setResendCooldown(60);
      setStep('verify_otp');
    } catch (err: any) {
      setError(err.message || 'Could not dispatch 6-digit OTP code');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || loading) return;
    setError(null);
    setLoading(true);
    try {
      if (supabaseLive && !usedLocalFallback) {
        await sendSupabaseOtp(email);
        setPreviewCode(null);
      } else {
        const res = await api.requestOtp(email);
        setPreviewCode(res.previewCode || null);
      }
      setOtpCode('');
      setResendCooldown(60);
    } catch (err: any) {
      setError(err.message || 'Unable to resend OTP yet');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const codeCheck = validateOtpCode(otpCode);
    if (!codeCheck.valid || !codeCheck.cleanCode) {
      setError(codeCheck.error || 'Please enter all 6 digits of your verification code');
      return;
    }

    setLoading(true);
    try {
      let syncedUser: CurrentUser;
      let needsPw = false;
      let needsProfile = false;

      if (supabaseLive && !usedLocalFallback) {
        await verifySupabaseOtp(email, codeCheck.cleanCode);
        const synced = await api.syncSupabaseSession();
        syncedUser = synced.user;
        needsPw = Boolean(synced.needsPasswordSetup);
        needsProfile = Boolean(synced.needsProfileSetup);
      } else {
        const res = await api.verifyOtpCode(email, codeCheck.cleanCode);
        syncedUser = res.user;
        needsPw = Boolean(res.needsPasswordSetup);
        needsProfile = Boolean(res.needsProfileSetup);
      }

      setVerifiedUser(syncedUser);
      setPendingProfileSetup(needsProfile);

      if (needsPw) {
        setNewPassword('');
        setConfirmPassword('');
        setStep('set_password');
      } else if (needsProfile) {
        setStep('profile_builder');
      } else {
        await refreshUser();
        onSuccess();
      }
    } catch (err: any) {
      setError(err.message || 'Invalid or expired 6-digit verification code');
    } finally {
      setLoading(false);
    }
  };

  const proceedAfterPasswordStep = async () => {
    setNewPassword('');
    setConfirmPassword('');
    if (pendingProfileSetup) {
      setStep('profile_builder');
    } else {
      await refreshUser();
      onSuccess();
    }
  };

  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const check = validatePasswordStrength(newPassword, confirmPassword);
    if (!check.valid) {
      setError(check.error || 'Please enter a valid password.');
      return;
    }

    setLoading(true);
    try {
      if (supabaseLive && !usedLocalFallback) {
        try {
          await setSupabasePassword(newPassword);
        } catch (sbErr: any) {
          if (!isNetworkReachabilityError(sbErr)) {
            throw sbErr;
          }
        }
      }

      const res = await api.setPassword(newPassword);
      setVerifiedUser(res.user);
      await proceedAfterPasswordStep();
    } catch (err: any) {
      setError(err.message || 'Could not save your password');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const emailCheck = validateNietEmail(email);
    if (!emailCheck.valid || !emailCheck.normalizedEmail) {
      setError(emailCheck.error || 'Please enter your verified @niet.co.in college email');
      return;
    }

    setLoading(true);
    try {
      let signedInViaSupabase = false;
      if (supabaseLive) {
        try {
          await signInSupabaseWithPassword(emailCheck.normalizedEmail, password);
          const synced = await api.syncSupabaseSession();
          setVerifiedUser(synced.user);
          signedInViaSupabase = true;
          if (synced.needsProfileSetup) {
            setStep('profile_builder');
          } else {
            await refreshUser();
            onSuccess();
          }
        } catch (sbErr: any) {
          // Fall back to local password auth if Supabase is unreachable or account is in local preview store
          if (!isNetworkReachabilityError(sbErr)) {
            // Still try local login for seeded/preview accounts before surfacing error
          }
        }
      }

      if (!signedInViaSupabase) {
        const res = await api.login(emailCheck.normalizedEmail, password);
        setVerifiedUser(res.user);
        if (res.needsProfileSetup) {
          setStep('profile_builder');
        } else {
          await refreshUser();
          onSuccess();
        }
      }
    } catch (err: any) {
      setError(err.message || 'Invalid college email or password');
    } finally {
      setLoading(false);
    }
  };

  // Step 4: 3-Step NIET Student Profile Builder (post-OTP onboarding)
  if (step === 'profile_builder') {
    return (
      <ProfileBuilderModal
        mode="onboarding"
        initialProfile={{
          alias: verifiedUser?.alias,
          gender: '',
          avatar_seed: verifiedUser?.avatar_seed || verifiedUser?.alias,
          avatar_style: verifiedUser?.avatar_style || 'blue',
          branch: verifiedUser?.branch || 'CSE',
          academic_year: verifiedUser?.academic_year || '3rd Year',
          campus_status: verifiedUser?.campus_status || 'Campus Hostel',
          skills_interests: verifiedUser?.skills_interests || [],
          clubs: verifiedUser?.clubs || [],
          bio: verifiedUser?.bio || '',
        }}
        onClose={onClose}
        onSaved={async () => {
          await refreshUser();
          onSuccess();
        }}
      />
    );
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[var(--neu-backdrop)] backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div
        className="neu-modal w-full max-w-md overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label="Campus Circle NIET Authentication"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--neu-border)] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <AppLogo size="xs" />
            <span className="font-semibold text-sm text-[var(--neu-heading)]">Campus Circle · NIET</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="neu-icon-btn w-8 h-8 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Segmented Mode Switcher (Hidden during active OTP verification & post-OTP password creation) */}
          {step !== 'verify_otp' && step !== 'set_password' && (
            <div className="neu-inset-sm p-1 grid grid-cols-2 gap-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep('email_otp');
                }}
                className={`py-2 px-3 rounded-xl font-semibold transition-all ${
                  step === 'email_otp'
                    ? 'bg-[var(--neu-base)] text-[var(--neu-accent)] shadow-[-3px_-3px_8px_var(--neu-light),3px_3px_8px_var(--neu-dark)]'
                    : 'text-[var(--neu-text)] hover:text-[var(--neu-heading)]'
                }`}
              >
                6-Digit Email OTP
              </button>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep('password_signin');
                }}
                className={`py-2 px-3 rounded-xl font-semibold transition-all ${
                  step === 'password_signin'
                    ? 'bg-[var(--neu-base)] text-[var(--neu-accent)] shadow-[-3px_-3px_8px_var(--neu-light),3px_3px_8px_var(--neu-dark)]'
                    : 'text-[var(--neu-text)] hover:text-[var(--neu-heading)]'
                }`}
              >
                Password Sign In
              </button>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-2xl bg-[var(--neu-danger-bg)] border border-[var(--neu-danger-border)] text-[var(--neu-danger-strong)] text-xs font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* STEP 1: ENTER @NIET.CO.IN EMAIL FOR 6-DIGIT OTP */}
          {step === 'email_otp' && (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              <div>
                <h2 className="text-xl font-bold text-[var(--neu-heading)] tracking-tight">
                  Verify your NIET email
                </h2>
                <p className="text-xs sm:text-sm text-[var(--neu-text)] mt-1 leading-relaxed">
                  Enter your official{' '}
                  <strong className="text-[var(--neu-accent-text)] font-mono">@niet.co.in</strong> mailbox. Verify
                  once with a 6-digit OTP, then set a password for quick future logins.
                </p>
              </div>

              <div>
                <label
                  htmlFor="auth-otp-email"
                  className="block text-xs font-semibold text-[var(--neu-heading)] mb-1.5"
                >
                  NIET College Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[var(--neu-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-otp-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student.cs23@niet.co.in"
                    className="w-full pl-10 pr-4 py-2.5 neu-input text-sm"
                    autoFocus
                    required
                  />
                </div>
                {email && !emailValidation?.valid && (
                  <p className="text-xs text-[var(--neu-danger-strong)] mt-1.5">{emailValidation?.error}</p>
                )}
                {email && emailValidation?.valid && (
                  <p className="text-xs text-[var(--neu-success)] font-medium mt-1.5 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Authorized @niet.co.in college domain confirmed</span>
                  </p>
                )}
              </div>

              <div className="neu-inset-sm p-3.5 text-xs text-[var(--neu-text)] leading-relaxed space-y-1">
                <p>
                  <strong className="text-[var(--neu-success)] font-semibold">Zero-ID-Leak Vault:</strong> Your
                  college email verifies NIET enrollment only—peers never see your email, roll
                  number, or database ID.
                </p>
                <p className="text-[11px] text-[var(--neu-muted)] flex items-center gap-1.5 pt-0.5">
                  <Database className="w-3 h-3 text-[var(--neu-accent)] shrink-0" />
                  <span>
                    {supabaseLive
                      ? 'Supabase Auth Email OTP Active'
                      : 'Local Preview OTP Active (Add Supabase keys in env for live email delivery)'}
                  </span>
                </p>
              </div>

              <button
                type="submit"
                disabled={loading || (Boolean(email) && !emailValidation?.valid)}
                className="w-full py-3 neu-btn-accent text-sm disabled:opacity-50"
              >
                {loading ? 'Sending 6-Digit Code...' : 'Send 6-Digit OTP'}
              </button>
            </form>
          )}

          {/* STEP 2: ENTER 6-DIGIT VERIFICATION CODE */}
          {step === 'verify_otp' && (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep('email_otp');
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--neu-text)] hover:text-[var(--neu-accent)]"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Change email</span>
              </button>

              <div className="text-center space-y-2">
                <div className="chip mx-auto">
                  <KeyRound className="w-5 h-5 text-[var(--neu-accent-text)]" />
                </div>
                <h2 className="text-lg font-bold text-[var(--neu-heading)] tracking-tight">
                  Enter 6-Digit Verification Code
                </h2>
                <p className="text-xs text-[var(--neu-text)] leading-relaxed">
                  Dispatched to{' '}
                  <strong className="text-[var(--neu-heading)] font-mono text-xs">{email}</strong>
                </p>
              </div>

              {/* 6-Cell Segmented Neumorphic OTP Input */}
              <div className="py-1">
                <OtpCodeInput
                  value={otpCode}
                  onChange={(next) => {
                    setOtpCode(next);
                    if (error) setError(null);
                  }}
                  disabled={loading}
                />
              </div>

              {/* Preview Helper (shown when live Supabase SMTP is unconfigured or unreachable in preview) */}
              {(!supabaseLive || usedLocalFallback) && previewCode && (
                <div className="inset p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[var(--neu-heading)]">Local Preview Mailbox</span>
                    <button
                      type="button"
                      onClick={() => setOtpCode(previewCode)}
                      className="text-xs font-semibold text-[var(--neu-accent)] hover:underline"
                    >
                      Paste Code
                    </button>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-[var(--neu-surface-alt)] px-3 py-2">
                    <span className="font-mono text-base font-bold tracking-[0.25em] text-[var(--neu-heading)] tabular-nums">
                      {previewCode}
                    </span>
                    <span className="text-[11px] font-semibold text-[var(--neu-success)]">10 min TTL</span>
                  </div>
                  <p className="text-[11px] text-[var(--neu-muted)] leading-snug">
                    {fallbackNotice ||
                      "Configure Supabase keys to deliver this 6-digit code straight to students' real NIET Outlook inboxes."}
                  </p>
                </div>
              )}

              <button
                type="submit"
                disabled={loading || otpCode.length < 6}
                className="w-full py-3 neu-btn-accent text-sm disabled:opacity-50 flex items-center justify-center gap-1.5"
              >
                <CheckCircle className="w-4 h-4" />
                <span>{loading ? 'Verifying Code...' : 'Verify & Continue'}</span>
              </button>

              <div className="flex items-center justify-between text-xs px-1">
                <span className="text-[var(--neu-muted)]">Didn't receive the code?</span>
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={resendCooldown > 0 || loading}
                  className="text-[var(--neu-accent)] hover:underline font-semibold disabled:opacity-50 disabled:no-underline flex items-center gap-1 font-mono tabular-nums"
                >
                  <RotateCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
                  <span>
                    {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}
                  </span>
                </button>
              </div>
            </form>
          )}

          {/* STEP 3: CREATE PASSWORD FOR FUTURE LOGINS (AFTER OTP VERIFICATION) */}
          {step === 'set_password' && (
            <form onSubmit={handleSetPassword} className="space-y-4">
              <div className="text-center space-y-2">
                <div className="chip chip--pink mx-auto">
                  <Lock className="w-5 h-5 text-[var(--neu-accent-text)]" />
                </div>
                <h2 className="text-lg font-bold text-[var(--neu-heading)] tracking-tight">
                  Set a Password for Future Logins
                </h2>
                <p className="text-xs text-[var(--neu-text)] leading-relaxed">
                  <strong className="text-[var(--neu-success)] font-semibold">Email verified!</strong> Create a
                  password for{' '}
                  <strong className="text-[var(--neu-heading)] font-mono text-xs">{email}</strong> so you can
                  sign in directly next time without needing an OTP.
                </p>
              </div>

              <div>
                <label
                  htmlFor="auth-new-password"
                  className="block text-xs font-semibold text-[var(--neu-heading)] mb-1.5"
                >
                  Create Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[var(--neu-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-new-password"
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Minimum 8 characters (letters + numbers)"
                    className="w-full pl-10 pr-11 py-2.5 neu-input text-sm"
                    autoFocus
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--neu-muted)] hover:text-[var(--neu-accent)] p-1 rounded-full"
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="block text-xs font-semibold text-[var(--neu-heading)] mb-1.5"
                >
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[var(--neu-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-confirm-password"
                    type={showNewPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Re-enter your password"
                    className="w-full pl-10 pr-4 py-2.5 neu-input text-sm"
                    required
                  />
                </div>
              </div>

              {/* Password Strength Checklist */}
              <div className="neu-inset-sm p-3.5 space-y-1.5 text-xs">
                <p
                  className={`flex items-center gap-1.5 ${
                    newPassword.length >= 8 ? 'text-[var(--neu-success)] font-medium' : 'text-[var(--neu-muted)]'
                  }`}
                >
                  <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>At least 8 characters</span>
                </p>
                <p
                  className={`flex items-center gap-1.5 ${
                    /[A-Za-z]/.test(newPassword) && /[0-9]/.test(newPassword)
                      ? 'text-[var(--neu-success)] font-medium'
                      : 'text-[var(--neu-muted)]'
                  }`}
                >
                  <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Includes at least one letter and one number</span>
                </p>
                <p
                  className={`flex items-center gap-1.5 ${
                    confirmPassword.length > 0 && newPassword === confirmPassword
                      ? 'text-[var(--neu-success)] font-medium'
                      : 'text-[var(--neu-muted)]'
                  }`}
                >
                  <CheckCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Passwords match</span>
                </p>
              </div>

              <button
                type="submit"
                disabled={loading || !validatePasswordStrength(newPassword, confirmPassword).valid}
                className="w-full py-3 neu-btn-accent text-sm disabled:opacity-50 flex items-center justify-center gap-1.5"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{loading ? 'Saving Password...' : 'Save Password & Continue'}</span>
              </button>

              <div className="text-center pt-1">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => proceedAfterPasswordStep()}
                  className="text-xs font-medium text-[var(--neu-muted)] hover:text-[var(--neu-heading)] hover:underline"
                >
                  Skip for now (you can set a password anytime in Settings)
                </button>
              </div>
            </form>
          )}

          {/* OPTIONAL PASSWORD SIGN IN */}
          {step === 'password_signin' && (
            <form onSubmit={handlePasswordLogin} className="space-y-4">
              <div>
                <h2 className="text-xl font-bold text-[var(--neu-heading)] tracking-tight">Welcome back</h2>
                <p className="text-xs sm:text-sm text-[var(--neu-text)] mt-1">
                  Sign in with your verified NIET email & password, or switch to 6-Digit Email OTP.
                </p>
              </div>

              <div>
                <label
                  htmlFor="auth-signin-email"
                  className="block text-xs font-semibold text-[var(--neu-heading)] mb-1.5"
                >
                  NIET Email
                </label>
                <input
                  id="auth-signin-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student.orbit@niet.co.in"
                  className="w-full px-4 py-2.5 neu-input text-sm"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="auth-signin-password"
                  className="block text-xs font-semibold text-[var(--neu-heading)] mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[var(--neu-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-signin-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-11 py-2.5 neu-input text-sm"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--neu-muted)] hover:text-[var(--neu-accent)] p-1 rounded-full"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 neu-btn-accent text-sm disabled:opacity-50"
              >
                {loading ? 'Signing In...' : 'Sign In'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
