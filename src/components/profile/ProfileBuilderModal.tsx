import React, { useState } from 'react';
import {
  COMPULSORY_GENDERS,
  NIET_BRANCHES,
  ACADEMIC_YEARS,
  CAMPUS_STATUSES,
  CURATED_SKILLS,
  CURATED_CLUBS,
  generateAnonymousAlias,
  validateMandatoryGender,
  validateProfileBuilderInput,
} from '../../lib/logic';
import { api } from '../../lib/api';
import type { AvatarStyle, CurrentUser } from '../../types';
import { Avatar } from '../common/Avatar';
import {
  X,
  RefreshCw,
  CheckCircle,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  GraduationCap,
  MapPin,
  Tags,
  Plus,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';

interface ProfileBuilderModalProps {
  mode: 'onboarding' | 'edit';
  initialProfile?: {
    alias?: string;
    gender?: string;
    avatar_seed?: string;
    avatar_style?: AvatarStyle;
    branch?: string;
    academic_year?: string;
    campus_status?: string;
    skills_interests?: string[];
    clubs?: string[];
    bio?: string;
  };
  onClose?: () => void;
  onSaved: (user: CurrentUser) => void;
}

export const ProfileBuilderModal: React.FC<ProfileBuilderModalProps> = ({
  mode,
  initialProfile,
  onClose,
  onSaved,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Persona, Avatar Studio & Compulsory Gender
  const [alias, setAlias] = useState(initialProfile?.alias || generateAnonymousAlias());
  const [avatarStyle, setAvatarStyle] = useState<AvatarStyle>(
    initialProfile?.avatar_style === 'pink' ? 'pink' : 'blue'
  );
  const [avatarSeed, setAvatarSeed] = useState(
    initialProfile?.avatar_seed || initialProfile?.alias || ''
  );
  const [gender, setGender] = useState(
    initialProfile?.gender && ['Male', 'Female', 'Non-binary'].includes(initialProfile.gender)
      ? initialProfile.gender
      : mode === 'edit'
        ? 'Female'
        : ''
  );

  // Step 2: Academic Branch, Year & Campus Living Status
  const [branch, setBranch] = useState(initialProfile?.branch || 'CSE');
  const [academicYear, setAcademicYear] = useState(initialProfile?.academic_year || '3rd Year');
  const [campusStatus, setCampusStatus] = useState(initialProfile?.campus_status || 'Campus Hostel');

  // Step 3: Skills, Interests, Clubs, Bio & Community Charter
  const [skills, setSkills] = useState<string[]>(initialProfile?.skills_interests || []);
  const [customSkill, setCustomSkill] = useState('');
  const [clubs, setClubs] = useState<string[]>(initialProfile?.clubs || []);
  const [bio, setBio] = useState(initialProfile?.bio || '');
  const [rulesAccepted, setRulesAccepted] = useState(mode === 'edit');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const effectiveAvatarSeed = avatarSeed.trim() || alias;

  const handleRollAlias = () => {
    const nextAlias = generateAnonymousAlias([alias]);
    setAlias(nextAlias);
    if (!avatarSeed || avatarSeed === alias) {
      setAvatarSeed(nextAlias);
    }
  };

  const toggleSkill = (skill: string) => {
    setError(null);
    setSkills((prev) => {
      if (prev.includes(skill)) {
        return prev.filter((s) => s !== skill);
      }
      if (prev.length >= 8) {
        setError('You can select up to 8 skills or interests.');
        return prev;
      }
      return [...prev, skill];
    });
  };

  const handleAddCustomSkill = () => {
    const clean = customSkill.trim().replace(/\s+/g, ' ').slice(0, 32);
    if (!clean) return;
    if (skills.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setCustomSkill('');
      return;
    }
    if (skills.length >= 8) {
      setError('You can select up to 8 skills or interests.');
      return;
    }
    setSkills((prev) => [...prev, clean]);
    setCustomSkill('');
    setError(null);
  };

  const toggleClub = (club: string) => {
    setError(null);
    setClubs((prev) => {
      if (prev.includes(club)) {
        return prev.filter((c) => c !== club);
      }
      if (prev.length >= 5) {
        setError('You can select up to 5 NIET campus clubs.');
        return prev;
      }
      return [...prev, club];
    });
  };

  const handleNextFromStep1 = () => {
    setError(null);
    const trimmedAlias = alias.trim();
    if (trimmedAlias.length < 3 || !/^[a-zA-Z0-9_-]+$/.test(trimmedAlias)) {
      setError('Alias must be 3–28 characters (letters, numbers, hyphens, or underscores).');
      return;
    }
    const gCheck = validateMandatoryGender(gender);
    if (!gCheck.valid) {
      setError(gCheck.error || 'Selecting your gender is compulsory to continue.');
      return;
    }
    setStep(2);
  };

  const handleNextFromStep2 = () => {
    setError(null);
    if (!branch || !academicYear || !campusStatus) {
      setError('Please select your branch, academic year, and campus status.');
      return;
    }
    setStep(3);
  };

  const handleSubmit = async () => {
    setError(null);
    if (mode === 'onboarding' && !rulesAccepted) {
      setError('Please accept the NIET Community Safety Charter to complete onboarding.');
      return;
    }

    const check = validateProfileBuilderInput({
      alias: alias.trim(),
      gender,
      avatar_seed: effectiveAvatarSeed,
      avatar_style: avatarStyle,
      branch,
      academic_year: academicYear,
      campus_status: campusStatus,
      skills_interests: skills,
      clubs,
      bio,
    });

    if (!check.valid || !check.cleaned) {
      setError(check.error || 'Please review your profile details.');
      return;
    }

    setSaving(true);
    try {
      const res = await api.saveProfileBuilder({
        ...check.cleaned,
        accept_rules: rulesAccepted,
      });
      onSaved(res.user);
    } catch (err: any) {
      setError(err.message || 'Could not save your student profile.');
    } finally {
      setSaving(false);
    }
  };

  const academicSummary = [branch, academicYear, campusStatus].filter(Boolean).join(' · ');

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[var(--neu-backdrop)] backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div
        className="neu-modal w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'onboarding' ? 'NIET Student Profile Builder' : 'Edit Student Profile'}
      >
        {/* Modal Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[var(--neu-border)] flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[var(--neu-heading)] tracking-tight">
              {mode === 'onboarding' ? 'Build Your NIET Persona' : 'Edit Student Profile'}
            </h2>
            <p className="text-xs text-[var(--neu-muted)] mt-0.5">
              Pseudonymous identity · Real name & email stay strictly hidden
            </p>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close profile builder"
              className="neu-icon-btn w-8 h-8 flex items-center justify-center shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Scrollable Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {/* Progress Meter */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--neu-heading)]">
                {step === 1
                  ? '1. Persona, Avatar & Gender'
                  : step === 2
                    ? '2. Academic & Campus Context'
                    : '3. Skills, Clubs & Bio'}
              </span>
              <span className="font-mono font-semibold text-[var(--neu-accent)] tabular-nums">
                Step {step} of 3
              </span>
            </div>
            <div className="progress" aria-hidden="true">
              <div
                className="progress__fill"
                style={{ width: `${Math.round((step / 3) * 100)}%` }}
              />
            </div>
          </div>

          {/* Live Student Card Preview */}
          <div className="inset p-4 flex items-center gap-3.5">
            <Avatar seed={effectiveAvatarSeed} avatarStyle={avatarStyle} size="lg" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-bold text-sm sm:text-base text-[var(--neu-heading)] truncate">
                  {alias.trim() || 'Campus-Student'}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--neu-success)]">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Verified NIET
                </span>
              </div>
              <p className="text-xs text-[var(--neu-text)] truncate mt-0.5">
                {academicSummary || 'Select your branch, year & campus living status'}
              </p>
              <p className="text-[11px] text-[var(--neu-muted)] truncate mt-1 font-mono tabular-nums">
                {skills.length > 0
                  ? `${skills.slice(0, 3).join(' · ')}${skills.length > 3 ? ` +${skills.length - 3}` : ''}`
                  : 'Add skills, clubs & a short campus bio'}
              </p>
            </div>
          </div>

          {error && (
            <div className="p-3.5 rounded-2xl bg-[var(--neu-danger-bg)] border border-[var(--neu-danger-border)] text-[var(--neu-danger-strong)] text-xs font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* STEP 1: PERSONA, AVATAR STUDIO & COMPULSORY GENDER */}
          {step === 1 && (
            <div className="space-y-5">
              {/* Anonymous Alias */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="pb-alias"
                    className="block text-xs font-semibold text-[var(--neu-heading)]"
                  >
                    Anonymous Campus Alias
                  </label>
                  <button
                    type="button"
                    onClick={handleRollAlias}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--neu-accent)] hover:underline"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Roll Alias</span>
                  </button>
                </div>
                <input
                  id="pb-alias"
                  type="text"
                  value={alias}
                  onChange={(e) => setAlias(e.target.value)}
                  maxLength={28}
                  placeholder="Orbit-482"
                  className="w-full px-4 py-2.5 neu-input text-sm font-semibold text-[var(--neu-heading)]"
                />
              </div>

              {/* Avatar Style & Monogram Seed */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-[var(--neu-heading)]">
                    Avatar Chip Tint
                  </span>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(
                      [
                        { id: 'blue', label: 'Soft Blue', swatch: 'bg-[var(--neu-blue)]' },
                        { id: 'pink', label: 'Soft Pink', swatch: 'bg-[var(--neu-pink)]' },
                      ] as const
                    ).map((opt) => {
                      const active = avatarStyle === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setAvatarStyle(opt.id)}
                          aria-pressed={active}
                          className={`py-2.5 px-3 rounded-2xl text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
                            active
                              ? 'neu-active-item ring-1 ring-[#7B68EE]/30'
                              : 'button min-w-0 min-h-[2.75rem] rounded-2xl px-3'
                          }`}
                        >
                          <span
                            className={`w-4 h-4 rounded-md ${opt.swatch} shadow-inner border border-white/60`}
                            aria-hidden="true"
                          />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="pb-avatar-seed"
                    className="block text-xs font-semibold text-[var(--neu-heading)]"
                  >
                    Monogram Initials / Seed
                  </label>
                  <input
                    id="pb-avatar-seed"
                    type="text"
                    value={avatarSeed}
                    onChange={(e) => setAvatarSeed(e.target.value)}
                    maxLength={24}
                    placeholder="e.g. OR or Orbit-482"
                    className="w-full px-4 py-2.5 neu-input text-xs sm:text-sm"
                  />
                </div>
              </div>

              {/* Compulsory Gender */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--neu-heading)]">
                    Gender Disclosure <span className="text-[var(--neu-danger)]">*</span>
                  </span>
                  <span className="text-[11px] font-semibold text-[var(--neu-danger-strong)]">Compulsory</span>
                </div>
                <p className="text-xs text-[var(--neu-muted)] leading-relaxed">
                  Disclosed strictly on your detailed profile page—never shown on feed cards,
                  comments, or chat headers.
                </p>
                <div className="grid grid-cols-3 gap-2.5">
                  {COMPULSORY_GENDERS.map((option) => {
                    const isSelected = gender === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => {
                          setGender(option);
                          setError(null);
                        }}
                        aria-pressed={isSelected}
                        className={`py-2.5 px-2 rounded-2xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
                          isSelected
                            ? 'neu-active-item ring-1 ring-[#7B68EE]/30'
                            : 'button min-w-0 min-h-[2.75rem] rounded-2xl px-2'
                        }`}
                      >
                        {isSelected && <CheckCircle className="w-3.5 h-3.5 text-[var(--neu-accent)] shrink-0" />}
                        <span>{option}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: ACADEMIC BRANCH, YEAR & CAMPUS STATUS */}
          {step === 2 && (
            <div className="space-y-5">
              {/* Branch */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--neu-heading)]">
                  <GraduationCap className="w-4 h-4 text-[var(--neu-accent)]" />
                  <span>NIET Branch / Department</span>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {NIET_BRANCHES.map((item) => {
                    const active = branch === item;
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setBranch(item)}
                        aria-pressed={active}
                        className={`py-2.5 px-2 rounded-2xl text-xs font-semibold transition-all ${
                          active
                            ? 'neu-active-item ring-1 ring-[#7B68EE]/30'
                            : 'button min-w-0 min-h-[2.5rem] rounded-2xl px-2'
                        }`}
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Academic Year */}
              <div className="space-y-2.5">
                <span className="block text-xs font-semibold text-[var(--neu-heading)]">Academic Year</span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {ACADEMIC_YEARS.map((yr) => {
                    const active = academicYear === yr;
                    return (
                      <button
                        key={yr}
                        type="button"
                        onClick={() => setAcademicYear(yr)}
                        aria-pressed={active}
                        className={`py-2.5 px-3 rounded-2xl text-xs font-semibold transition-all ${
                          active
                            ? 'neu-active-item ring-1 ring-[#7B68EE]/30'
                            : 'button min-w-0 min-h-[2.5rem] rounded-2xl px-3'
                        }`}
                      >
                        {yr}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Campus Living Status */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--neu-heading)]">
                  <MapPin className="w-4 h-4 text-[var(--neu-accent)]" />
                  <span>Campus Living Status</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {CAMPUS_STATUSES.map((st) => {
                    const active = campusStatus === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setCampusStatus(st)}
                        aria-pressed={active}
                        className={`py-2.5 px-3 rounded-2xl text-xs font-semibold transition-all ${
                          active
                            ? 'neu-active-item ring-1 ring-[#7B68EE]/30'
                            : 'button min-w-0 min-h-[2.5rem] rounded-2xl px-3'
                        }`}
                      >
                        {st}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: SKILLS, INTERESTS, CLUBS, BIO & CHARTER */}
          {step === 3 && (
            <div className="space-y-5">
              {/* Skills & Interests */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--neu-heading)] flex items-center gap-1.5">
                    <Tags className="w-4 h-4 text-[var(--neu-accent)]" />
                    <span>Skills & Interests</span>
                  </span>
                  <span className="font-mono text-[var(--neu-muted)] tabular-nums">{skills.length} / 8</span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {CURATED_SKILLS.map((skill) => {
                    const active = skills.includes(skill);
                    return (
                      <button
                        key={skill}
                        type="button"
                        onClick={() => toggleSkill(skill)}
                        aria-pressed={active}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                          active
                            ? 'neu-active-item ring-1 ring-[#7B68EE]/30'
                            : 'bg-[var(--neu-base)] text-[var(--neu-text)] shadow-[-3px_-3px_7px_var(--neu-light),3px_3px_7px_var(--neu-dark)] hover:text-[var(--neu-heading)]'
                        }`}
                      >
                        {skill}
                      </button>
                    );
                  })}
                  {skills
                    .filter((s) => !(CURATED_SKILLS as readonly string[]).includes(s))
                    .map((custom) => (
                      <button
                        key={custom}
                        type="button"
                        onClick={() => toggleSkill(custom)}
                        aria-pressed={true}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold neu-active-item ring-1 ring-[#7B68EE]/30"
                      >
                        {custom} ×
                      </button>
                    ))}
                </div>

                {/* Add custom skill input */}
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={customSkill}
                    onChange={(e) => setCustomSkill(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomSkill();
                      }
                    }}
                    placeholder="Add custom skill or interest (e.g. Rust, Chess)"
                    maxLength={32}
                    className="flex-1 px-3.5 py-2 neu-input text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomSkill}
                    disabled={!customSkill.trim() || skills.length >= 8}
                    className="button px-3.5 py-2 min-h-[2.25rem] min-w-0 text-xs inline-flex items-center gap-1 disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5 text-[var(--neu-accent)]" />
                    <span>Add</span>
                  </button>
                </div>
              </div>

              {/* NIET Campus Clubs */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--neu-heading)]">NIET Clubs & Societies</span>
                  <span className="font-mono text-[var(--neu-muted)] tabular-nums">{clubs.length} / 5</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {CURATED_CLUBS.map((club) => {
                    const active = clubs.includes(club);
                    return (
                      <button
                        key={club}
                        type="button"
                        onClick={() => toggleClub(club)}
                        aria-pressed={active}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                          active
                            ? 'neu-active-item ring-1 ring-[#7B68EE]/30'
                            : 'bg-[var(--neu-base)] text-[var(--neu-text)] shadow-[-3px_-3px_7px_var(--neu-light),3px_3px_7px_var(--neu-dark)] hover:text-[var(--neu-heading)]'
                        }`}
                      >
                        {club}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Bio */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="pb-bio" className="font-semibold text-[var(--neu-heading)]">
                    Short Campus Bio
                  </label>
                  <span className="font-mono text-[var(--neu-muted)] tabular-nums">{bio.length} / 200</span>
                </div>
                <textarea
                  id="pb-bio"
                  value={bio}
                  onChange={(e) => setBio(e.target.value.slice(0, 200))}
                  rows={3}
                  maxLength={200}
                  placeholder="Share what you're building, studying, or looking to collaborate on at NIET..."
                  className="w-full px-4 py-2.5 neu-input text-xs sm:text-sm resize-none"
                />
              </div>

              {/* Community Charter (required during initial onboarding) */}
              {mode === 'onboarding' && (
                <div className="inset p-4 space-y-3">
                  <p className="text-xs font-semibold text-[var(--neu-heading)]">
                    NIET Community Safety Charter
                  </p>
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rulesAccepted}
                      onChange={(e) => setRulesAccepted(e.target.checked)}
                      className="w-4 h-4 accent-[#7B68EE] mt-0.5 rounded shrink-0"
                    />
                    <span className="text-xs text-[var(--neu-text)] leading-relaxed">
                      I pledge not to doxx peers, harass students, or abuse anonymity, and I agree
                      to mutual-consent direct messaging.
                    </span>
                  </label>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 sm:px-6 py-4 border-t border-[var(--neu-border)] flex items-center justify-between gap-3 shrink-0">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStep((prev) => (prev === 3 ? 2 : 1));
              }}
              className="button px-4 py-2.5 min-h-[2.5rem] text-xs inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
          ) : (
            <span className="text-[11px] text-[var(--neu-muted)]">Editable anytime from your Profile</span>
          )}

          {step === 1 && (
            <button
              type="button"
              onClick={handleNextFromStep1}
              className="neu-btn-accent px-5 py-2.5 text-xs sm:text-sm inline-flex items-center gap-1.5"
            >
              <span>Next: Academic Context</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          {step === 2 && (
            <button
              type="button"
              onClick={handleNextFromStep2}
              className="neu-btn-accent px-5 py-2.5 text-xs sm:text-sm inline-flex items-center gap-1.5"
            >
              <span>Next: Skills & Bio</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          {step === 3 && (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={saving || (mode === 'onboarding' && !rulesAccepted)}
              className="neu-btn-accent px-5 py-2.5 text-xs sm:text-sm inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              <span>
                {saving
                  ? 'Saving Profile...'
                  : mode === 'onboarding'
                    ? 'Complete Setup & Enter'
                    : 'Save Profile Changes'}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
