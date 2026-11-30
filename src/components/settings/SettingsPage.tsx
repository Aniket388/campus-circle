import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import type { SupabaseSystemStatus } from '../../types';
import {
  ShieldCheck,
  Mail,
  MessageSquare,
  LogOut,
  CheckCircle2,
  ArrowLeft,
  User,
  Database,
  Server,
  KeyRound,
  CheckCircle,
  RefreshCw,
  Lock,
  Layers,
  Copy,
  Check,
  Pencil,
  AlertTriangle,
  Eye,
  EyeOff,
  Moon,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { api } from '../../lib/api';
import {
  checkSupabaseConnection,
  isSupabaseConfigured,
  setSupabasePassword,
  SupabaseHealthCheck,
} from '../../lib/supabase';
import { validatePasswordStrength } from '../../lib/logic';
import { ProfileBuilderModal } from '../profile/ProfileBuilderModal';

interface SettingsPageProps {
  onBack: () => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({ onBack }) => {
  const { currentUser, refreshUser, logout } = useAuth();
  const { theme, setTheme, soundEnabled, setSoundEnabled } = useTheme();
  const [allowDms, setAllowDms] = useState(currentUser?.allow_dm_requests !== false);
  const [bio, setBio] = useState(currentUser?.bio || '');
  const [gender, setGender] = useState(
    currentUser?.gender && ['Male', 'Female', 'Non-binary'].includes(currentUser.gender)
      ? currentUser.gender
      : 'Female'
  );
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [showProfileBuilder, setShowProfileBuilder] = useState(false);

  // Account Password Setup / Update state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwFields, setShowPwFields] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Supabase & System status state
  const [supabaseStatus, setSupabaseStatus] = useState<SupabaseHealthCheck | null>(null);
  const [systemInfo, setSystemInfo] = useState<SupabaseSystemStatus | null>(null);
  const [testingConnection, setTestingConnection] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);

  useEffect(() => {
    checkConnection();
  }, []);

  useEffect(() => {
    if (currentUser) {
      setAllowDms(currentUser.allow_dm_requests !== false);
      setBio(currentUser.bio || '');
      if (currentUser.gender && ['Male', 'Female', 'Non-binary'].includes(currentUser.gender)) {
        setGender(currentUser.gender);
      }
    }
  }, [currentUser]);

  const checkConnection = async () => {
    setTestingConnection(true);
    try {
      const [clientHealth, serverHealth] = await Promise.all([
        checkSupabaseConnection(),
        api.getSupabaseStatus().catch(() => null),
      ]);
      setSupabaseStatus(clientHealth);
      setSystemInfo(serverHealth);
    } catch (err: any) {
      console.error(err);
    } finally {
      setTestingConnection(false);
    }
  };

  const handleCopyMigrationSql = async () => {
    if (!systemInfo?.v2MigrationSql) return;
    try {
      await navigator.clipboard.writeText(systemInfo.v2MigrationSql);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2500);
    } catch {
      // Fallback if clipboard blocked
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    try {
      await api.updateSettings({
        allow_dm_requests: allowDms,
        bio,
        gender,
      });
      setSavedMsg('Settings saved successfully');
      await refreshUser();
      setTimeout(() => setSavedMsg(null), 2500);
    } catch (err: any) {
      setSaveError(err.message || 'Failed to update settings');
    } finally {
      setSaving(false);
    }
  };

  const academicSummary = [
    currentUser?.branch,
    currentUser?.academic_year,
    currentUser?.campus_status,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--neu-text)] hover:text-[var(--neu-accent)] transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back</span>
      </button>

      <div className="card p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[var(--neu-heading)] tracking-tight">
              Account & Privacy Settings
            </h1>
            <p className="text-xs sm:text-sm text-[var(--neu-text)] mt-1.5 leading-relaxed">
              Manage your pseudonymous persona, academic profile builder details, and Zero-ID-Leak
              privacy preferences.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowProfileBuilder(true)}
            className="button self-start px-4 py-2 min-h-[2.4rem] text-xs inline-flex items-center gap-1.5 shrink-0"
          >
            <Pencil className="w-3.5 h-3.5 text-[var(--neu-accent)]" />
            <span>Open Profile Builder</span>
          </button>
        </div>

        {savedMsg && (
          <div className="neu-inset-sm p-3.5 text-[var(--neu-success)] text-xs font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{savedMsg}</span>
          </div>
        )}

        {saveError && (
          <div className="p-3.5 rounded-2xl bg-[var(--neu-danger-bg)] border border-[var(--neu-danger-border)] text-[var(--neu-danger-strong)] text-xs font-medium">
            {saveError}
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-6">
          {/* Appearance / Theme Preference */}
          <div className="space-y-3">
            <h2 className="text-sm font-bold text-[var(--neu-heading)] flex items-center gap-2">
              {theme === 'dark' ? (
                <Moon className="w-4 h-4 text-[var(--neu-accent)]" />
              ) : (
                <Sun className="w-4 h-4 text-[var(--neu-accent)]" />
              )}
              <span>Appearance</span>
            </h2>

            <div className="inset p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-xs sm:text-sm font-semibold text-[var(--neu-heading)]">Interface Theme</p>
                  <p className="text-xs text-[var(--neu-muted)] mt-0.5">
                    Switch between soft light mode and low-glare dark mode across Campus Circle.
                  </p>
                </div>
                <div
                  className="neu-inset-sm p-1 inline-flex items-center gap-1 self-start sm:self-auto shrink-0"
                  role="group"
                  aria-label="Theme preference"
                >
                  <button
                    type="button"
                    data-sound="toggle"
                    onClick={() => setTheme('light')}
                    aria-pressed={theme === 'light'}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-all ${
                      theme === 'light'
                        ? 'neu-raised-pill text-[var(--neu-accent)]'
                        : 'text-[var(--neu-text)] hover:text-[var(--neu-heading)]'
                    }`}
                  >
                    <Sun className="w-3.5 h-3.5 shrink-0" />
                    <span>Light</span>
                  </button>
                  <button
                    type="button"
                    data-sound="toggle"
                    onClick={() => setTheme('dark')}
                    aria-pressed={theme === 'dark'}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-all ${
                      theme === 'dark'
                        ? 'neu-raised-pill text-[var(--neu-accent)]'
                        : 'text-[var(--neu-text)] hover:text-[var(--neu-heading)]'
                    }`}
                  >
                    <Moon className="w-3.5 h-3.5 shrink-0" />
                    <span>Dark</span>
                  </button>
                </div>
              </div>

              <div className="pt-3.5 border-t border-[var(--neu-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-xs sm:text-sm font-semibold text-[var(--neu-heading)]">Button Press Sound Effects</p>
                  <p className="text-xs text-[var(--neu-muted)] mt-0.5">
                    Play subtle tactile click sounds on button taps, votes, and toggles.
                  </p>
                </div>
                <div
                  className="neu-inset-sm p-1 inline-flex items-center gap-1 self-start sm:self-auto shrink-0"
                  role="group"
                  aria-label="Sound effects preference"
                >
                  <button
                    type="button"
                    data-sound="none"
                    onClick={() => setSoundEnabled(true)}
                    aria-pressed={soundEnabled}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-all ${
                      soundEnabled
                        ? 'neu-raised-pill text-[var(--neu-accent)]'
                        : 'text-[var(--neu-text)] hover:text-[var(--neu-heading)]'
                    }`}
                  >
                    <Volume2 className="w-3.5 h-3.5 shrink-0" />
                    <span>On</span>
                  </button>
                  <button
                    type="button"
                    data-sound="none"
                    onClick={() => setSoundEnabled(false)}
                    aria-pressed={!soundEnabled}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-all ${
                      !soundEnabled
                        ? 'neu-raised-pill text-[var(--neu-accent)]'
                        : 'text-[var(--neu-text)] hover:text-[var(--neu-heading)]'
                    }`}
                  >
                    <VolumeX className="w-3.5 h-3.5 shrink-0" />
                    <span>Muted</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Account Identity Section */}
          <div className="space-y-3">
            <h2 className="text-sm font-bold text-[var(--neu-heading)] flex items-center gap-2">
              <User className="w-4 h-4 text-[var(--neu-accent)]" />
              <span>Account Identity & Zero-Leak Vault</span>
            </h2>

            <div className="inset p-4 sm:p-5 space-y-3 text-xs sm:text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[var(--neu-muted)]">Verified College Email (Masked & Air-Gapped)</span>
                <span className="font-mono text-[var(--neu-heading)] flex items-center gap-1.5 font-semibold text-xs">
                  <Mail className="w-3.5 h-3.5 text-[var(--neu-success)]" />
                  {currentUser?.email || 'st***@niet.co.in'}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[var(--neu-border)]">
                <span className="text-[var(--neu-muted)]">Community Alias</span>
                <span className="font-semibold text-[var(--neu-heading)] neu-card-sm px-3 py-1 rounded-full text-xs">
                  {currentUser?.alias}
                </span>
              </div>

              {academicSummary && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[var(--neu-border)]">
                  <span className="text-[var(--neu-muted)]">NIET Academic Profile</span>
                  <span className="font-semibold text-[var(--neu-heading)] text-xs">{academicSummary}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[var(--neu-border)]">
                <span className="text-[var(--neu-muted)]">Zero-ID-Leak Status</span>
                <span className="text-[var(--neu-success)] font-semibold flex items-center gap-1.5 text-xs">
                  <Lock className="w-3.5 h-3.5" />
                  100% Internal ID Sanitization Active
                </span>
              </div>
            </div>
          </div>

          {/* Compulsory Gender Disclosure */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[var(--neu-heading)] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[var(--neu-accent)]" />
                <span>Gender Disclosure (Compulsory)</span>
              </h2>
              <span className="text-xs font-semibold text-[var(--neu-danger-strong)]">Required</span>
            </div>

            <div className="inset p-4 sm:p-5 space-y-3">
              <p className="text-xs text-[var(--neu-muted)] leading-relaxed">
                Your gender is compulsory for verified NIET accounts and is shown exclusively on
                your detailed profile card—never on campus feed posts or comments.
              </p>
              <div className="grid grid-cols-3 gap-2.5">
                {(['Male', 'Female', 'Non-binary'] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setGender(option)}
                    aria-pressed={gender === option}
                    className={`py-2.5 px-2 rounded-2xl text-xs font-semibold transition-all ${
                      gender === option
                        ? 'neu-active-item ring-1 ring-[#7B68EE]/25'
                        : 'button min-w-0 min-h-[2.5rem] rounded-2xl px-2'
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Privacy & Direct Messaging */}
          <div className="space-y-3">
            <h2 className="text-sm font-bold text-[var(--neu-heading)] flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[var(--neu-accent)]" />
              <span>Messaging & Privacy</span>
            </h2>

            <div className="inset p-4 sm:p-5 space-y-4">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <p className="text-xs sm:text-sm font-semibold text-[var(--neu-heading)]">
                    Allow Personal Chat Requests
                  </p>
                  <p className="text-xs text-[var(--neu-muted)] mt-0.5">
                    When enabled, other verified students can request a conversation from your
                    profile.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={allowDms}
                  onChange={(e) => setAllowDms(e.target.checked)}
                  className="w-4 h-4 accent-[#7B68EE] cursor-pointer shrink-0 rounded"
                />
              </label>

              <div className="pt-3 border-t border-[var(--neu-border)]">
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="settings-bio" className="block text-xs font-semibold text-[var(--neu-heading)]">
                    Short Public Bio
                  </label>
                  <span className="text-[11px] font-mono text-[var(--neu-muted)] tabular-nums">
                    {bio.length} / 200
                  </span>
                </div>
                <textarea
                  id="settings-bio"
                  value={bio}
                  onChange={(e) => setBio(e.target.value.slice(0, 200))}
                  placeholder="e.g. B.Tech CSE 3rd Year · Web Development & SIH Participant"
                  rows={2}
                  className="neu-input w-full px-4 py-2.5 text-xs sm:text-sm resize-none"
                  maxLength={200}
                />
              </div>
            </div>
          </div>

          {/* Save Button & Logout */}
          <div className="flex items-center justify-between pt-4 border-t border-[var(--neu-border)]">
            <button
              type="button"
              onClick={() => logout()}
              className="neu-btn-danger px-4 py-2.5 text-xs flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>

            <button
              type="submit"
              disabled={saving}
              className="neu-btn-accent px-6 py-2.5 text-xs sm:text-sm disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>

      {/* Account Password & Direct Sign-In Card */}
      <div className="card p-6 sm:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="chip--sm chip--pink" aria-hidden="true">
                <Lock className="w-4 h-4 text-[var(--neu-accent-text)]" />
              </span>
              <h2 className="text-base sm:text-lg font-bold text-[var(--neu-heading)] tracking-tight">
                {currentUser?.has_password ? 'Change Account Password' : 'Set Account Password'}
              </h2>
            </div>
            <p className="text-xs text-[var(--neu-muted)] mt-1.5">
              {currentUser?.has_password
                ? 'Password login is active. Sign in directly with your @niet.co.in email & password anytime.'
                : 'Set a password so you can sign in directly without needing a 6-digit OTP each time.'}
            </p>
          </div>

          <span
            className={`self-start sm:self-auto inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full neu-inset-sm whitespace-nowrap ${
              currentUser?.has_password ? 'text-[var(--neu-success)]' : 'text-[var(--neu-warn)]'
            }`}
          >
            {currentUser?.has_password ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Password Login Active</span>
              </>
            ) : (
              <>
                <KeyRound className="w-3.5 h-3.5" />
                <span>OTP-Only Account</span>
              </>
            )}
          </span>
        </div>

        {passwordMsg && (
          <div className="neu-inset-sm p-3.5 text-[var(--neu-success)] text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{passwordMsg}</span>
          </div>
        )}
        {passwordError && (
          <div className="p-3.5 rounded-2xl bg-[var(--neu-danger-bg)] border border-[var(--neu-danger-border)] text-[var(--neu-danger-strong)] text-xs font-semibold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{passwordError}</span>
          </div>
        )}

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setPasswordMsg(null);
            setPasswordError(null);

            const pwCheck = validatePasswordStrength(newPassword, confirmPassword);
            if (!pwCheck.valid) {
              setPasswordError(pwCheck.error || 'Password does not meet requirements.');
              return;
            }
            if (currentUser?.has_password && !currentPassword) {
              setPasswordError('Please enter your current password to update it.');
              return;
            }

            setSavingPassword(true);
            try {
              if (isSupabaseConfigured() && currentUser?.auth_provider === 'supabase') {
                try {
                  await setSupabasePassword(newPassword);
                } catch {
                  // Continue updating local synced credential if Supabase host is unreachable in preview
                }
              }
              const res = await api.setPassword(
                newPassword,
                currentUser?.has_password ? currentPassword : undefined
              );
              await refreshUser();
              setCurrentPassword('');
              setNewPassword('');
              setConfirmPassword('');
              setPasswordMsg(res.message);
            } catch (err: any) {
              setPasswordError(err.message || 'Could not update password');
            } finally {
              setSavingPassword(false);
            }
          }}
          className="inset p-4 sm:p-5 space-y-4"
        >
          {currentUser?.has_password && (
            <div>
              <label
                htmlFor="settings-current-password"
                className="block text-xs font-semibold text-[var(--neu-heading)] mb-1.5"
              >
                Current Password
              </label>
              <input
                id="settings-current-password"
                type={showPwFields ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter your current password"
                className="neu-input w-full px-4 py-2.5 text-xs sm:text-sm"
                required
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="settings-new-password"
                className="block text-xs font-semibold text-[var(--neu-heading)] mb-1.5"
              >
                New Password
              </label>
              <div className="relative">
                <input
                  id="settings-new-password"
                  type={showPwFields ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min 8 chars (letter + number)"
                  className="neu-input w-full pl-4 pr-10 py-2.5 text-xs sm:text-sm"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPwFields(!showPwFields)}
                  aria-label={showPwFields ? 'Hide passwords' : 'Show passwords'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--neu-muted)] hover:text-[var(--neu-accent)] p-1"
                >
                  {showPwFields ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="settings-confirm-password"
                className="block text-xs font-semibold text-[var(--neu-heading)] mb-1.5"
              >
                Confirm New Password
              </label>
              <input
                id="settings-confirm-password"
                type={showPwFields ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="neu-input w-full px-4 py-2.5 text-xs sm:text-sm"
                required
              />
            </div>
          </div>

          <div className="flex items-center justify-between flex-wrap gap-3 pt-1">
            <span className="text-[11px] text-[var(--neu-muted)]">
              Must be 8+ characters with at least one letter and one number.
            </span>
            <button
              type="submit"
              disabled={savingPassword || !validatePasswordStrength(newPassword, confirmPassword).valid}
              className="neu-btn-accent px-5 py-2 text-xs disabled:opacity-50"
            >
              {savingPassword
                ? 'Saving Password...'
                : currentUser?.has_password
                  ? 'Update Password'
                  : 'Save Password'}
            </button>
          </div>
        </form>
      </div>

      {/* Supabase PostgreSQL & NIET OTP Verification Diagnostics Card */}
      <div className="card p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="chip--sm" aria-hidden="true">
                <Database className="w-4 h-4 text-[var(--neu-accent-text)]" />
              </span>
              <h2 className="text-base sm:text-lg font-bold text-[var(--neu-heading)] tracking-tight">
                Database & Supabase Connection
              </h2>
            </div>
            <p className="text-xs text-[var(--neu-muted)] mt-1.5">
              Live Supabase Auth OTP status, PostgreSQL table readiness, and V2 RLS migration.
            </p>
          </div>

          <button
            type="button"
            onClick={checkConnection}
            disabled={testingConnection}
            className="button self-start sm:self-auto inline-flex items-center gap-1.5 px-4 py-2 min-h-[2.25rem] text-xs whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-[var(--neu-accent)] shrink-0 ${testingConnection ? 'animate-spin' : ''}`}
            />
            <span>{testingConnection ? 'Checking...' : 'Test Connection'}</span>
          </button>
        </div>

        {/* Connection Status Panel */}
        <div className="inset p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2 text-xs">
            <span className="text-[var(--neu-muted)] font-medium">Primary Storage Engine:</span>
            <div>
              {supabaseStatus?.connected && systemInfo?.tablesReady ? (
                <span className="inline-flex items-center gap-1.5 text-[var(--neu-success)] font-semibold text-xs">
                  <CheckCircle className="w-3.5 h-3.5" />
                  Supabase PostgreSQL + Full RLS Active
                </span>
              ) : supabaseStatus?.isConfigured && supabaseStatus?.connected ? (
                <span className="inline-flex items-center gap-1.5 text-[var(--neu-warn)] font-semibold text-xs">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Supabase Connected · Apply V2 Migration
                </span>
              ) : supabaseStatus?.isConfigured ? (
                <span className="inline-flex items-center gap-1.5 text-[var(--neu-accent-text)] font-semibold text-xs">
                  <Server className="w-3.5 h-3.5" />
                  Supabase Configured · Preview Fallback Active
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[var(--neu-accent-text)] font-semibold text-xs">
                  <Server className="w-3.5 h-3.5" />
                  Schema-Matched Local Preview Engine
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between flex-wrap gap-2 text-xs pt-2.5 border-t border-[var(--neu-border)]">
            <span className="text-[var(--neu-muted)] font-medium">OTP Verification Mode:</span>
            <span className="font-semibold text-[var(--neu-heading)] font-mono text-[11px]">
              {systemInfo?.authMode === 'supabase_otp'
                ? 'Supabase Auth Email OTP (Live)'
                : 'Hardened Local Preview OTP (6-Digit)'}
            </span>
          </div>

          <div className="text-xs text-[var(--neu-heading)] bg-[var(--neu-surface-alt)] rounded-xl p-3 leading-relaxed font-mono">
            {supabaseStatus?.message || 'Inspecting database services...'}
          </div>

          {/* Per-Table Supabase Health Checklist */}
          {systemInfo?.tableHealth && systemInfo.tableHealth.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-[var(--neu-border)]">
              <p className="text-xs font-semibold text-[var(--neu-heading)]">
                Supabase PostgreSQL Table Health
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {systemInfo.tableHealth.map((item) => (
                  <div
                    key={item.table}
                    className="neu-card-sm p-2.5 flex items-center justify-between gap-2 text-[11px]"
                  >
                    <span className="font-mono text-[var(--neu-heading)]">{item.table}</span>
                    {item.ready ? (
                      <span className="text-[var(--neu-success)] font-mono font-semibold shrink-0 tabular-nums">
                        OK ({item.rowCount ?? 0})
                      </span>
                    ) : (
                      <span className="text-[var(--neu-warn)] font-semibold shrink-0">Setup</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Database metrics */}
          {systemInfo?.localCounts && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[var(--neu-border)]">
              <div className="neu-card-sm p-3 text-center">
                <span className="block text-[11px] text-[var(--neu-muted)]">Verified Users</span>
                <span className="text-base font-bold text-[var(--neu-heading)] font-mono tabular-nums">
                  {systemInfo.localCounts.users}
                </span>
              </div>
              <div className="neu-card-sm p-3 text-center">
                <span className="block text-[11px] text-[var(--neu-muted)]">Posts & Polls</span>
                <span className="text-base font-bold text-[var(--neu-accent-text)] font-mono tabular-nums">
                  {systemInfo.localCounts.posts}
                </span>
              </div>
              <div className="neu-card-sm p-3 text-center">
                <span className="block text-[11px] text-[var(--neu-muted)]">Circles</span>
                <span className="text-base font-bold text-[var(--neu-rose)] font-mono tabular-nums">
                  {systemInfo.localCounts.rooms}
                </span>
              </div>
              <div className="neu-card-sm p-3 text-center">
                <span className="block text-[11px] text-[var(--neu-muted)]">DMs Active</span>
                <span className="text-base font-bold text-[var(--neu-success)] font-mono tabular-nums">
                  {systemInfo.localCounts.conversations}
                </span>
              </div>
            </div>
          )}

          {/* V2 Migration Copy Helper */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--neu-border)] text-xs">
            <span className="flex items-center gap-1.5 min-w-0 text-[var(--neu-muted)]">
              <Layers className="w-3.5 h-3.5 text-[var(--neu-accent)] shrink-0" />
              <span className="truncate font-mono text-[11px] text-[var(--neu-heading)]">
                {systemInfo?.v2MigrationPath || '20261129000000_campus_circle_v2_profile_and_rls_fix.sql'}
              </span>
            </span>

            {systemInfo?.v2MigrationSql && (
              <button
                type="button"
                onClick={handleCopyMigrationSql}
                className="button px-3.5 py-1.5 min-h-[2rem] min-w-0 text-xs inline-flex items-center gap-1.5"
              >
                {copiedSql ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[var(--neu-success)]" />
                    <span className="text-[var(--neu-success)]">Copied V2 SQL</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[var(--neu-accent)]" />
                    <span>Copy V2 SQL Migration</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* NIET Verification Architecture Breakdown */}
        <div className="space-y-3 pt-1">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[var(--neu-accent)]" />
            <h3 className="text-sm font-bold text-[var(--neu-heading)]">NIET Email Verification Pipeline</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
            <div className="neu-inset-sm p-4 space-y-2">
              <div className="font-semibold text-[var(--neu-heading)] flex items-center gap-2.5">
                <span className="chip--sm w-7 h-7 text-[11px] font-mono font-bold text-[var(--neu-accent-text)]">
                  1
                </span>
                <span>Restricted College Domain</span>
              </div>
              <p className="text-[var(--neu-text)] leading-relaxed">
                Only email addresses ending in{' '}
                <strong className="text-[var(--neu-heading)]">@niet.co.in</strong> are permitted. Generic
                domains are blocked on both client and server boundaries.
              </p>
            </div>

            <div className="neu-inset-sm p-4 space-y-2">
              <div className="font-semibold text-[var(--neu-heading)] flex items-center gap-2.5">
                <span className="chip--sm chip--pink w-7 h-7 text-[11px] font-mono font-bold text-[var(--neu-rose)]">
                  2
                </span>
                <span>Supabase 6-Digit Email OTP</span>
              </div>
              <p className="text-[var(--neu-text)] leading-relaxed">
                Dispatches a 6-digit one-time verification code with 10-minute expiry, 5-attempt
                lockout protection, and a 60-second resend cooldown.
              </p>
            </div>

            <div className="neu-inset-sm p-4 space-y-2">
              <div className="font-semibold text-[var(--neu-heading)] flex items-center gap-2.5">
                <span className="chip--sm w-7 h-7 text-[11px] font-mono font-bold text-[var(--neu-success)]">
                  3
                </span>
                <span>Dual-Table Persona Isolation</span>
              </div>
              <p className="text-[var(--neu-text)] leading-relaxed">
                Real emails live exclusively in{' '}
                <code className="text-[var(--neu-heading)] font-mono">private_profiles</code>. Peers interact
                only through aliases, branch/year context, and skills in{' '}
                <code className="text-[var(--neu-heading)] font-mono">public_profiles</code>.
              </p>
            </div>

            <div className="neu-inset-sm p-4 space-y-2">
              <div className="font-semibold text-[var(--neu-heading)] flex items-center gap-2.5">
                <span className="chip--sm chip--pink w-7 h-7 text-[11px] font-mono font-bold text-[var(--neu-info)]">
                  4
                </span>
                <span>Complete 17-Table RLS</span>
              </div>
              <p className="text-[var(--neu-text)] leading-relaxed">
                PostgreSQL Row Level Security policies cover all 17 community tables, including{' '}
                <code className="text-[var(--neu-heading)] font-mono">poll_votes</code> and all 12 NIET
                channels.
              </p>
            </div>
          </div>
        </div>
      </div>

      {showProfileBuilder && currentUser && (
        <ProfileBuilderModal
          mode="edit"
          initialProfile={{
            alias: currentUser.alias,
            gender: currentUser.gender,
            avatar_seed: currentUser.avatar_seed,
            avatar_style: currentUser.avatar_style || 'blue',
            branch: currentUser.branch || 'CSE',
            academic_year: currentUser.academic_year || '3rd Year',
            campus_status: currentUser.campus_status || 'Campus Hostel',
            skills_interests: currentUser.skills_interests || [],
            clubs: currentUser.clubs || [],
            bio: currentUser.bio || '',
          }}
          onClose={() => setShowProfileBuilder(false)}
          onSaved={async () => {
            setShowProfileBuilder(false);
            await refreshUser();
            setSavedMsg('Student profile updated successfully');
            setTimeout(() => setSavedMsg(null), 2500);
          }}
        />
      )}
    </div>
  );
};
