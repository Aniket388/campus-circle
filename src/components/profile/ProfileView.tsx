import React, { useState, useEffect } from 'react';
import { PublicProfile } from '../../types';
import { Avatar } from '../common/Avatar';
import { ProfileBuilderModal } from './ProfileBuilderModal';
import { useAuth } from '../../context/AuthContext';
import {
  ShieldCheck,
  MessageSquare,
  Clock,
  ShieldAlert,
  UserX,
  FileText,
  ArrowLeft,
  Mail,
  X,
  Pencil,
  GraduationCap,
  Tags,
  Users,
} from 'lucide-react';
import { api } from '../../lib/api';

interface ProfileViewProps {
  alias: string;
  onBack: () => void;
  onReport: (alias: string) => void;
  onBlock: (alias: string) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  alias,
  onBack,
  onReport,
  onBlock,
}) => {
  const { navigateTo, refreshUser } = useAuth();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [sendingRequest, setSendingRequest] = useState(false);
  const [introNote, setIntroNote] = useState('');
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [showEditProfile, setShowEditProfile] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const fetchProfile = async (targetAlias: string = alias) => {
    try {
      setLoading(true);
      const res = await api.getProfile(targetAlias);
      setProfile(res.profile);
    } catch (err: any) {
      setFeedback(err.message || 'Profile could not be found');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile(alias);
  }, [alias]);

  const handleSendRequest = async () => {
    if (!profile) return;
    setSendingRequest(true);
    try {
      await api.sendDMRequest(profile.alias, introNote);
      setShowRequestModal(false);
      setIntroNote('');
      setFeedback('Chat request sent! You will be able to message once accepted.');
      await fetchProfile(profile.alias);
    } catch (err: any) {
      setFeedback(err.message || 'Failed to send chat request');
    } finally {
      setSendingRequest(false);
    }
  };

  if (loading) {
    return (
      <div className="py-24 text-center text-sm text-[var(--neu-muted)]">Loading student profile...</div>
    );
  }

  if (!profile) {
    return (
      <div className="card p-10 text-center space-y-4 max-w-md mx-auto">
        <p className="text-sm font-semibold text-[var(--neu-heading)]">{feedback || 'Profile not found.'}</p>
        <button type="button" onClick={onBack} className="button px-5 py-2 text-xs">
          Back
        </button>
      </div>
    );
  }

  const academicContext = [profile.branch, profile.academic_year, profile.campus_status]
    .filter(Boolean)
    .join(' · ');
  const skills = profile.skills_interests || [];
  const clubs = profile.clubs || [];

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Back action */}
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--neu-text)] hover:text-[var(--neu-accent)] transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back</span>
      </button>

      {/* Main Profile Card */}
      <div className="card p-6 sm:p-8 space-y-6">
        {/* Top Header with Avatar */}
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5 text-center sm:text-left">
          <Avatar
            seed={profile.avatar_seed || profile.alias}
            avatarStyle={profile.avatar_style}
            size="xl"
          />

          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <h1 className="text-2xl font-bold text-[var(--neu-heading)] tracking-tight truncate">
                  {profile.alias}
                </h1>
                <div className="flex items-center justify-center sm:justify-start gap-1.5 mt-1 text-xs font-semibold text-[var(--neu-success)]">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Verified NIET Student</span>
                </div>
              </div>

              {profile.is_self ? (
                <button
                  type="button"
                  onClick={() => setShowEditProfile(true)}
                  className="button px-4 py-2 min-h-[2.4rem] text-xs inline-flex items-center justify-center gap-1.5 self-center sm:self-auto"
                >
                  <Pencil className="w-3.5 h-3.5 text-[var(--neu-accent)]" />
                  <span>Edit Profile</span>
                </button>
              ) : profile.is_blocked ? (
                <span className="neu-inset-sm inline-flex items-center px-3.5 py-1.5 text-xs font-semibold text-[var(--neu-danger-strong)]">
                  Blocked
                </span>
              ) : null}
            </div>

            {/* Academic Branch · Year · Campus Status (Clean typographic separators) */}
            {academicContext && (
              <p className="text-xs sm:text-sm font-medium text-[var(--neu-heading)] flex items-center justify-center sm:justify-start gap-1.5 pt-0.5">
                <GraduationCap className="w-4 h-4 text-[var(--neu-accent)] shrink-0" />
                <span>{academicContext}</span>
              </p>
            )}

            {profile.bio && (
              <p className="text-sm text-[var(--neu-text)] leading-relaxed pt-1">{profile.bio}</p>
            )}

            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 text-xs text-[var(--neu-muted)] pt-2">
              <span className="flex items-center gap-1.5 font-mono tabular-nums">
                <FileText className="w-3.5 h-3.5 text-[var(--neu-accent)]" />
                {profile.post_count} discussion post{profile.post_count === 1 ? '' : 's'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[var(--neu-rose)]" />
                Joined{' '}
                {new Date(profile.created_at).toLocaleDateString([], {
                  month: 'short',
                  year: 'numeric',
                })}
              </span>
            </div>
          </div>
        </div>

        {/* Skills, Interests & NIET Clubs Showcase */}
        {(skills.length > 0 || clubs.length > 0) && (
          <div className="inset p-5 space-y-4">
            {skills.length > 0 && (
              <div className="space-y-2">
                <h2 className="text-xs font-semibold text-[var(--neu-heading)] flex items-center gap-1.5">
                  <Tags className="w-3.5 h-3.5 text-[var(--neu-accent)]" />
                  <span>Skills & Interests</span>
                </h2>
                <p className="text-xs sm:text-sm text-[var(--neu-text)] leading-relaxed">
                  {skills.join(' · ')}
                </p>
              </div>
            )}

            {clubs.length > 0 && (
              <div
                className={`space-y-2 ${skills.length > 0 ? 'pt-3.5 border-t border-[var(--neu-border)]' : ''}`}
              >
                <h2 className="text-xs font-semibold text-[var(--neu-heading)] flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[var(--neu-accent)]" />
                  <span>NIET Clubs & Societies</span>
                </h2>
                <p className="text-xs sm:text-sm text-[var(--neu-text)] leading-relaxed">
                  {clubs.join(' · ')}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Profile Specific Disclosure Details */}
        <div className="inset p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
            <span className="text-[var(--neu-muted)] font-medium">Gender / Profile Disclosure</span>
            <span className="font-semibold text-[var(--neu-heading)] neu-card-sm px-3 py-1 rounded-full text-xs">
              {profile.gender || 'Not Specified'}
            </span>
          </div>

          {profile.is_self && profile.email && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm pt-3 border-t border-[var(--neu-border)]">
              <span className="text-[var(--neu-muted)] flex items-center gap-1.5 font-medium">
                <Mail className="w-3.5 h-3.5 text-[var(--neu-accent)]" />
                <span>Verified College Mail (Private)</span>
              </span>
              <span className="font-mono text-[var(--neu-accent-text)] font-semibold text-xs">
                {profile.email}
              </span>
            </div>
          )}

          <p className="text-xs text-[var(--neu-muted)] leading-relaxed pt-1">
            Personal identity and email addresses remain strictly confidential. All peer
            discussions are anonymous and pseudonymous.
          </p>
        </div>

        {feedback && (
          <div className="neu-inset-sm p-3.5 text-[var(--neu-success)] text-xs font-medium flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        {/* Primary Interaction Buttons */}
        {!profile.is_self && (
          <div className="pt-2 flex flex-col sm:flex-row items-center gap-3">
            {profile.dm_status === 'accepted' ? (
              <button
                type="button"
                onClick={() => navigateTo('messages')}
                className="w-full sm:flex-1 py-2.5 px-5 neu-btn-accent text-xs sm:text-sm flex items-center justify-center gap-2"
              >
                <MessageSquare className="w-4 h-4" />
                <span>Open Personal Conversation</span>
              </button>
            ) : profile.dm_status === 'pending' ? (
              <button
                type="button"
                disabled
                className="w-full sm:flex-1 py-2.5 px-5 neu-inset-sm text-[var(--neu-accent-text)] text-xs font-semibold flex items-center justify-center gap-2 cursor-not-allowed"
              >
                <Clock className="w-4 h-4" />
                <span>Chat Request Pending</span>
              </button>
            ) : !profile.allow_dm_requests ? (
              <button
                type="button"
                disabled
                className="w-full sm:flex-1 py-2.5 px-5 neu-inset-sm text-[var(--neu-muted)] text-xs font-medium flex items-center justify-center gap-2 cursor-not-allowed"
              >
                Chat Requests Disabled by Student
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowRequestModal(true)}
                className="w-full sm:flex-1 py-2.5 px-5 neu-btn-accent text-xs sm:text-sm flex items-center justify-center gap-2"
              >
                <MessageSquare className="w-4 h-4" />
                <span>Request Personal Chat</span>
              </button>
            )}

            {/* Secondary Actions: Report / Block */}
            <div className="flex items-center gap-2.5 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => onReport(profile.alias)}
                className="flex-1 sm:flex-none neu-btn-danger px-4 py-2.5 text-xs flex items-center justify-center gap-1.5"
                title="Report user"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Report</span>
              </button>

              <button
                type="button"
                onClick={() => onBlock(profile.alias)}
                className="flex-1 sm:flex-none button px-4 py-2.5 min-h-[2.5rem] text-xs flex items-center justify-center gap-1.5"
                title="Block user"
              >
                <UserX className="w-3.5 h-3.5" />
                <span>{profile.is_blocked ? 'Unblock' : 'Block'}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Inline Profile Builder Editor Modal */}
      {showEditProfile && profile.is_self && (
        <ProfileBuilderModal
          mode="edit"
          initialProfile={{
            alias: profile.alias,
            gender: profile.gender,
            avatar_seed: profile.avatar_seed,
            avatar_style: profile.avatar_style || 'blue',
            branch: profile.branch || 'CSE',
            academic_year: profile.academic_year || '3rd Year',
            campus_status: profile.campus_status || 'Campus Hostel',
            skills_interests: profile.skills_interests || [],
            clubs: profile.clubs || [],
            bio: profile.bio || '',
          }}
          onClose={() => setShowEditProfile(false)}
          onSaved={async (updatedUser) => {
            setShowEditProfile(false);
            await refreshUser();
            const nextAlias = updatedUser.alias || profile.alias;
            if (nextAlias !== alias) {
              navigateTo('profile', { alias: nextAlias });
            } else {
              await fetchProfile(nextAlias);
            }
            setFeedback('Your student profile has been updated.');
          }}
        />
      )}

      {/* Chat Request Modal */}
      {showRequestModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-[var(--neu-backdrop)] backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div
            className="neu-modal w-full max-w-md overflow-hidden"
            role="dialog"
            aria-modal="true"
            aria-label={`Request chat with ${profile.alias}`}
          >
            <div className="p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-[var(--neu-heading)]">
                  Request Chat with {profile.alias}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowRequestModal(false)}
                  aria-label="Close chat request modal"
                  className="neu-icon-btn w-8 h-8 flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs sm:text-sm text-[var(--neu-text)] leading-relaxed">
                Campus Circle requires mutual consent. {profile.alias} will receive your request
                and can accept before private direct messaging begins.
              </p>

              <div>
                <label
                  htmlFor="intro-note"
                  className="block text-xs font-semibold text-[var(--neu-heading)] mb-1.5"
                >
                  Optional Introduction Note
                </label>
                <textarea
                  id="intro-note"
                  value={introNote}
                  onChange={(e) => setIntroNote(e.target.value)}
                  placeholder="e.g. Hi! Saw your comment regarding AKTU notes, would love to connect."
                  rows={3}
                  className="w-full px-4 py-2.5 neu-input text-xs sm:text-sm resize-none"
                  maxLength={200}
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--neu-border)]">
                <button
                  type="button"
                  onClick={() => setShowRequestModal(false)}
                  className="button px-4 py-2 min-h-[2.5rem] text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSendRequest}
                  disabled={sendingRequest}
                  className="neu-btn-accent px-5 py-2.5 text-xs disabled:opacity-50"
                >
                  {sendingRequest ? 'Sending...' : 'Send Request'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
