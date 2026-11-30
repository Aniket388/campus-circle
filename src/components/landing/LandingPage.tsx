import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { CATEGORIES, getCategoryTheme } from '../../lib/theme';
import {
  ShieldCheck,
  Lock,
  Sparkles,
  ArrowRight,
  Layers,
  KeyRound,
  Database,
  Compass,
  ChevronRight,
  UserCheck,
  CheckCircle2,
  Moon,
  Sun,
} from 'lucide-react';
import { AppLogo } from '../common/AppLogo';

interface LandingPageProps {
  onOpenAuth: (mode: 'signin' | 'signup') => void;
  onExploreHowItWorks: () => void;
  onSelectChannel?: (category: string) => void;
}

interface LayerSpec {
  id: number;
  badge: string;
  title: string;
  subtitle: string;
  chipClass: string;
  accentColor: string;
  icon: React.FC<{ className?: string }>;
  metrics: string[];
  explanation: string;
  codePreview: {
    label: string;
    snippet: string;
  };
}

const ARCHITECTURE_LAYERS: LayerSpec[] = [
  {
    id: 1,
    badge: 'Layer 01 · Entry Gateway',
    title: 'NIET @niet.co.in Gatekeeper & 6-Digit OTP',
    subtitle: 'Strict college domain verification before account activation',
    chipClass: 'chip--sm',
    accentColor: 'text-[var(--neu-accent-text)]',
    icon: KeyRound,
    metrics: ['100% @niet.co.in Exclusive', '6-Digit CSPRNG OTP', '60s Cooldown'],
    explanation:
      'Every student must verify ownership of an official Noida Institute of Engineering & Technology (@niet.co.in) mailbox. Public domains such as Gmail, Yahoo, and Outlook are rejected immediately.',
    codePreview: {
      label: 'OTP Verification Gate',
      snippet: `POST /api/auth/otp/request
{ "email": "student.cs23@niet.co.in" }
-> Dispatches 6-digit CSPRNG OTP (e.g. 482910)
-> Issues private opaque session token: "tok_9f3c...a82b"`,
    },
  },
  {
    id: 2,
    badge: 'Layer 02 · Zero-ID-Leak Vault',
    title: 'Cryptographic Identity Air-Gap & Sanitizer',
    subtitle: 'No internal usr_ ID or peer email ever crosses the network boundary',
    chipClass: 'chip--sm chip--pink',
    accentColor: 'text-[var(--neu-success)]',
    icon: Lock,
    metrics: ['0 Internal IDs Exposed', 'Recursive JSON Scrubber', 'Masked Email'],
    explanation:
      'Our server-side sanitizeZeroIdLeak() engine recursively strips user_id, author_id, owner_id, sender_id, and participant IDs from every API response, replacing them with pseudonymous aliases.',
    codePreview: {
      label: 'Zero-ID-Leak Network Payload',
      snippet: `// Internal DB Row (NEVER sent):
{ "id": "usr_orbit_482", "email": "student.orbit@niet.co.in" }
// Sanitized Client Payload:
{ "id": "Orbit-482", "email": "st***t@niet.co.in", "is_self": true }`,
    },
  },
  {
    id: 3,
    badge: 'Layer 03 · Compulsory Persona',
    title: 'Compulsory Gender & Pseudonymous Alias',
    subtitle: 'Mandatory gender selection with profile-only disclosure',
    chipClass: 'chip--sm',
    accentColor: 'text-[var(--neu-rose)]',
    icon: UserCheck,
    metrics: ['Compulsory Gender Input', 'Hidden on Feed', 'Deterministic Avatar'],
    explanation:
      'During onboarding, selecting your gender (Male, Female, or Non-binary) is strictly compulsory. To keep campus discussions unbiased, gender is hidden on posts and comments and shown only on your dedicated profile page.',
    codePreview: {
      label: 'Compulsory Onboarding Enforcement',
      snippet: `validateMandatoryGender(input)
// Allowed: "Male" | "Female" | "Non-binary"
// Rejects empty or skipped selections with HTTP 400`,
    },
  },
  {
    id: 4,
    badge: 'Layer 04 · Community Mesh',
    title: '12 Campus Channels, 3-Tier Circles & Consent DMs',
    subtitle: 'Full-spectrum student collaboration with 1-student-1-vote integrity',
    chipClass: 'chip--sm chip--pink',
    accentColor: 'text-[var(--neu-info)]',
    icon: Layers,
    metrics: ['12 NIET Channels', 'Open / Request / Invite Circles', 'Mutual-Consent DMs'],
    explanation:
      'Participate across 12 dedicated NIET channels, launch department or hackathon Circles with customizable access policies, and chat 1-on-1 only after explicit request acceptance.',
    codePreview: {
      label: 'Community Access Engine',
      snippet: `canAccessRoomContent({ joinPolicy: "request", membershipStatus })
// Enforces server-side RBAC for Circles & mutual-consent DM threads`,
    },
  },
];

const CHANNEL_DESCRIPTIONS: Record<string, string> = {
  'General': 'Campus-wide townhall announcements, daily student life, and cross-branch discussions.',
  'Campus Issues': 'Constructive feedback on WiFi, labs, hostels, canteen hygiene, and infrastructure.',
  'Academics': 'AKTU syllabus breakdowns, sessional papers, lab manuals, and faculty guidance.',
  'Placements & Careers': 'On-campus drives, OA questions, interview experiences, and salary breakdowns.',
  'Tech & Projects': 'SIH hackathon teams, open-source repositories, AI/ML builds, and code reviews.',
  'Hostel & PG Life': 'Greater Noida Alpha/Beta/Gamma PG reviews, mess updates, and flatmate searches.',
  'Clubs & Events': 'Cultural fests, coding society meetups, workshops, and robotics competitions.',
  'Confessions & Tea': 'Lighthearted campus stories, anonymous appreciations, and relatable moments.',
  'Exam Prep & Resources': 'GATE, CAT, DSA sheets, handwritten notes, and last-minute unit summaries.',
  'Opportunities': 'Off-campus internships, research fellowships, freelance gigs, and referrals.',
  'Sports & Gaming': 'Valorant & BGMI lobbies, inter-branch cricket, football turf bookings, and chess.',
  'Buy, Sell & Lost-Found': 'Pass on drafters, calculators, textbooks, or report lost ID cards and keys.',
};

export const LandingPage: React.FC<LandingPageProps> = ({
  onOpenAuth,
  onSelectChannel,
}) => {
  const { currentUser, navigateTo } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [activeLayerId, setActiveLayerId] = useState<number>(1);
  const [vaultView, setVaultView] = useState<'sanitized' | 'comparison'>('comparison');

  const handleProtectedNavigate = (view: Parameters<typeof navigateTo>[0]) => {
    if (currentUser) {
      navigateTo(view);
    } else {
      onOpenAuth('signin');
    }
  };

  const activeLayer =
    ARCHITECTURE_LAYERS.find((l) => l.id === activeLayerId) || ARCHITECTURE_LAYERS[0];

  return (
    <div className="min-h-screen bg-[var(--neu-base)] text-[var(--neu-text)] flex flex-col selection:bg-[#7B68EE]/20 selection:text-[var(--neu-heading)] overflow-x-hidden">
      {/* Top Navigation Header */}
      <header className="sticky top-0 z-50 neu-nav">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => handleProtectedNavigate('feed')}
            className="flex items-center gap-2.5 cursor-pointer group shrink-0 text-left min-w-0 rounded-xl"
            aria-label="Campus Circle Home"
          >
            <AppLogo size="sm" />
            <span className="font-bold text-sm sm:text-base tracking-tight text-[var(--neu-heading)] whitespace-nowrap">
              Campus Circle
            </span>
          </button>

          {/* Smooth Scroll Section Links */}
          <nav
            aria-label="Homepage sections"
            className="hidden lg:flex items-center gap-6 text-xs font-medium text-[var(--neu-text)]"
          >
            <a
              href="#architecture-stack"
              className="hover:text-[var(--neu-accent)] transition-colors whitespace-nowrap"
            >
              Architecture
            </a>
            <a
              href="#zero-leak-vault"
              className="hover:text-[var(--neu-accent)] transition-colors whitespace-nowrap"
            >
              Zero-ID-Leak
            </a>
            <a
              href="#channels-12"
              className="hover:text-[var(--neu-accent)] transition-colors whitespace-nowrap"
            >
              12 Channels
            </a>
            <a
              href="#how-it-works"
              className="hover:text-[var(--neu-accent)] transition-colors whitespace-nowrap"
            >
              How It Works
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              data-sound="toggle"
              onClick={toggleTheme}
              className="neu-icon-btn w-9 h-9 flex items-center justify-center shrink-0"
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {isDark ? (
                <Sun className="w-4 h-4 text-[var(--neu-warn)] animate-neu-bounce" />
              ) : (
                <Moon className="w-4 h-4 animate-neu-bounce" />
              )}
            </button>
            {currentUser ? (
              <button
                type="button"
                onClick={() => navigateTo('feed')}
                className="neu-btn-accent px-4 py-2 text-xs flex items-center gap-1.5 whitespace-nowrap"
              >
                <Compass className="w-3.5 h-3.5 shrink-0" />
                <span>Return to Feed</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onOpenAuth('signin')}
                  className="button px-3.5 sm:px-4 py-2 min-h-[2.25rem] min-w-0 text-xs flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span>Sign In</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="neu-btn-accent px-3.5 sm:px-4 py-2 text-xs whitespace-nowrap"
                >
                  <span className="sm:hidden">Verify</span>
                  <span className="hidden sm:inline">Verify @niet.co.in</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* =====================================================================
          HERO + LAYERED NEUMORPHIC SYSTEM ARCHITECTURE SHOWCASE
          ===================================================================== */}
      <section className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pt-10 sm:pt-14 pb-20 w-full">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-10 items-start">
          {/* Left Column: Mission, Value Proposition & Primary Actions */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="lg:col-span-6 space-y-6 text-left pt-2"
          >
            <p className="text-xs font-semibold tracking-wide text-[var(--neu-accent-text)]">
              Noida Institute of Engineering & Technology · Verified Student Network
            </p>

            <h1 className="neu-hero-h1">
              Verified NIET trust.
              <br />
              Zero identity leaks.
              <br />
              12 live channels.
            </h1>

            <p className="text-sm sm:text-base text-[var(--neu-text)] max-w-xl leading-relaxed">
              <strong className="text-[var(--neu-heading)] font-semibold">Campus Circle</strong> is NIET’s
              college-verified pseudonymous community. Every student verifies an official{' '}
              <code className="font-mono text-[var(--neu-accent-text)] text-[13px] font-medium">@niet.co.in</code>{' '}
              inbox with a 6-digit OTP and compulsory profile onboarding, while our{' '}
              <strong className="text-[var(--neu-heading)] font-semibold">Zero-ID-Leak Air-Gap Vault</strong>{' '}
              ensures no internal ID or peer email ever leaves the server.
            </p>

            {/* Primary CTAs */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 pt-1">
              <button
                type="button"
                onClick={() => handleProtectedNavigate('feed')}
                className="button button--primary flex items-center justify-center gap-2.5"
              >
                <span>{currentUser ? 'Enter Live Campus Feed' : 'Sign In to Campus Feed'}</span>
                <ArrowRight className="w-4 h-4 stroke-[2.5]" />
              </button>

              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="button min-h-[3.5rem] px-6 text-sm flex items-center justify-center gap-2"
              >
                <ShieldCheck className="w-4 h-4 text-[var(--neu-accent)]" />
                <span>Verify @niet.co.in Email</span>
              </button>
            </div>

            {/* Key Security Highlights */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3">
              <div className="neu-inset-sm p-4 space-y-2.5">
                <span className="chip--sm" aria-hidden="true">
                  <KeyRound className="w-4 h-4 text-[var(--neu-accent-text)]" />
                </span>
                <div>
                  <h2 className="text-xs font-semibold text-[var(--neu-heading)]">6-Digit OTP Gate</h2>
                  <p className="text-[11px] text-[var(--neu-muted)] mt-0.5 leading-snug">
                    Strict @niet.co.in domain verification
                  </p>
                </div>
              </div>

              <div className="neu-inset-sm p-4 space-y-2.5">
                <span className="chip--sm chip--pink" aria-hidden="true">
                  <Lock className="w-4 h-4 text-[var(--neu-success)]" />
                </span>
                <div>
                  <h2 className="text-xs font-semibold text-[var(--neu-heading)]">Zero ID Leak</h2>
                  <p className="text-[11px] text-[var(--neu-muted)] mt-0.5 leading-snug">
                    All internal user_id keys scrubbed
                  </p>
                </div>
              </div>

              <div className="neu-inset-sm p-4 space-y-2.5">
                <span className="chip--sm" aria-hidden="true">
                  <UserCheck className="w-4 h-4 text-[var(--neu-rose)]" />
                </span>
                <div>
                  <h2 className="text-xs font-semibold text-[var(--neu-heading)]">Compulsory Gender</h2>
                  <p className="text-[11px] text-[var(--neu-muted)] mt-0.5 leading-snug">
                    Shown on profile only, never on feed
                  </p>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Right Column: Layered Raised Neumorphic Architecture Stack (No 3D Tilt) */}
          <motion.div
            id="architecture-stack"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.06 }}
            className="lg:col-span-6"
          >
            <div className="card p-5 sm:p-7 space-y-5">
              {/* Header Bar */}
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--neu-border)]">
                <div className="flex items-center gap-3">
                  <span className="chip--sm" aria-hidden="true">
                    <Layers className="w-4 h-4 text-[var(--neu-accent)]" />
                  </span>
                  <div>
                    <h2 className="text-sm sm:text-base font-semibold text-[var(--neu-heading)]">
                      Layered System Architecture
                    </h2>
                    <p className="text-xs text-[var(--neu-muted)]">
                      Select any security layer below to inspect its enforcement
                    </p>
                  </div>
                </div>
                <span className="font-mono text-[11px] font-semibold text-[var(--neu-accent)] tabular-nums shrink-0">
                  0{activeLayer.id} / 04
                </span>
              </div>

              {/* 4 Stacked Tactile Neumorphic Layer Cards */}
              <div className="space-y-3" role="tablist" aria-label="System Architecture Layers">
                {ARCHITECTURE_LAYERS.map((layer) => {
                  const Icon = layer.icon;
                  const isSelected = layer.id === activeLayerId;

                  return (
                    <button
                      key={layer.id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() => setActiveLayerId(layer.id)}
                      className={`w-full text-left p-4 rounded-2xl cursor-pointer transition-all duration-150 ${
                        isSelected
                          ? 'neu-active-item ring-1 ring-[#7B68EE]/25'
                          : 'neu-card-interactive'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <span className={`${layer.chipClass} shrink-0`} aria-hidden="true">
                            <Icon className={`w-4 h-4 ${layer.accentColor}`} />
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className={`text-[11px] font-semibold ${
                                  isSelected ? 'text-[var(--neu-accent)]' : 'text-[var(--neu-muted)]'
                                }`}
                              >
                                {layer.badge}
                              </span>
                              {isSelected && (
                                <span className="text-[10px] font-semibold text-[var(--neu-accent)] inline-flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Inspecting
                                </span>
                              )}
                            </div>
                            <h3 className="text-sm font-semibold text-[var(--neu-heading)] truncate mt-0.5">
                              {layer.title}
                            </h3>
                            <p className="text-xs text-[var(--neu-muted)] truncate font-normal">
                              {layer.subtitle}
                            </p>
                          </div>
                        </div>
                        <ChevronRight
                          className={`w-4 h-4 shrink-0 transition-transform ${
                            isSelected ? 'rotate-90 text-[var(--neu-accent)]' : 'text-[var(--neu-muted)]'
                          }`}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Recessed Layer Inspector Panel */}
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeLayer.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  className="inset p-4 sm:p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <h3 className="text-sm font-semibold text-[var(--neu-heading)]">{activeLayer.title}</h3>
                    <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-[var(--neu-muted)]">
                      {activeLayer.metrics.map((m, i) => (
                        <React.Fragment key={m}>
                          {i > 0 && <span aria-hidden="true">·</span>}
                          <span className="font-medium text-[var(--neu-text)]">{m}</span>
                        </React.Fragment>
                      ))}
                    </div>
                  </div>

                  <p className="text-xs sm:text-[13px] text-[var(--neu-text)] leading-relaxed">
                    {activeLayer.explanation}
                  </p>

                  <div className="rounded-xl bg-[var(--neu-surface-alt)] p-3.5 font-mono text-[11px] text-[var(--neu-heading)] overflow-x-auto">
                    <div className="text-[10px] text-[var(--neu-muted)] mb-1.5 flex items-center justify-between border-b border-[var(--neu-border)] pb-1.5">
                      <span className="font-semibold text-[var(--neu-text)]">
                        {activeLayer.codePreview.label}
                      </span>
                      <span className="text-[var(--neu-success)] font-semibold">Verified</span>
                    </div>
                    <pre className="whitespace-pre-wrap leading-relaxed pt-0.5 text-[var(--neu-heading)]">
                      {activeLayer.codePreview.snippet}
                    </pre>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </motion.div>
        </div>
      </section>

      {/* =====================================================================
          ZERO-ID-LEAK SECURITY VAULT & COMPULSORY GENDER ARCHITECTURE
          ===================================================================== */}
      <section
        id="zero-leak-vault"
        className="relative z-10 border-t border-[var(--neu-border)] py-16 sm:py-20"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
            <div className="space-y-2.5 max-w-2xl">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--neu-accent-text)]">
                <Lock className="w-3.5 h-3.5" />
                <span>Zero-ID-Leak Security Architecture</span>
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--neu-heading)]">
                How we guarantee no student ID can ever be leaked
              </h2>
              <p className="text-sm text-[var(--neu-text)] leading-relaxed">
                Every API response passes through our deterministic{' '}
                <code className="font-mono text-[var(--neu-accent-text)] text-[13px]">sanitizeZeroIdLeak()</code>{' '}
                air-gap filter. Even if someone inspects browser DevTools or network traffic,
                internal database primary keys (<code className="font-mono text-[var(--neu-danger-strong)]">usr_...</code>)
                and peer emails are physically absent from the JSON payload.
              </p>
            </div>

            {/* Soft Segmented Control */}
            <div className="neu-inset-sm p-1.5 inline-flex items-center gap-1 self-start rounded-full">
              <button
                type="button"
                onClick={() => setVaultView('comparison')}
                className={`px-4 py-2 text-xs font-semibold rounded-full transition-all ${
                  vaultView === 'comparison'
                    ? 'neu-card-sm text-[var(--neu-accent)]'
                    : 'text-[var(--neu-text)] hover:text-[var(--neu-heading)]'
                }`}
              >
                Air-Gap Comparison
              </button>
              <button
                type="button"
                onClick={() => setVaultView('sanitized')}
                className={`px-4 py-2 text-xs font-semibold rounded-full transition-all ${
                  vaultView === 'sanitized'
                    ? 'neu-card-sm text-[var(--neu-accent)]'
                    : 'text-[var(--neu-text)] hover:text-[var(--neu-heading)]'
                }`}
              >
                Compulsory Gender Rules
              </button>
            </div>
          </div>

          {vaultView === 'comparison' ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Left: Internal Private Vault */}
              <div className="card p-6 space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--neu-border)]">
                  <div className="flex items-center gap-3">
                    <span className="chip--sm chip--pink" aria-hidden="true">
                      <Database className="w-4 h-4 text-[var(--neu-danger-strong)]" />
                    </span>
                    <span className="text-sm font-semibold text-[var(--neu-heading)]">
                      1. Internal Database Vault (Server-Only)
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-[var(--neu-danger-strong)]">Never Transmitted</span>
                </div>
                <p className="text-xs sm:text-sm text-[var(--neu-text)]">
                  Stored inside server tables (<code className="font-mono text-[var(--neu-heading)]">private_profiles</code>).
                  Contains internal foreign keys and verified NIET email records:
                </p>
                <pre className="inset p-4 font-mono text-xs text-[var(--neu-danger-strong)] overflow-x-auto leading-relaxed">
{`{
  "id": "usr_orbit_482",             // STRIPPED BY VAULT
  "author_id": "usr_orbit_482",      // STRIPPED BY VAULT
  "email": "student.orbit@niet.co.in", // MASKED / HIDDEN
  "gender": "Female",                // OMITTED FROM FEED
  "alias": "Orbit-482"
}`}
                </pre>
              </div>

              {/* Right: Sanitized Network Output */}
              <div className="card p-6 space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--neu-border)]">
                  <div className="flex items-center gap-3">
                    <span className="chip--sm" aria-hidden="true">
                      <ShieldCheck className="w-4 h-4 text-[var(--neu-success)]" />
                    </span>
                    <span className="text-sm font-semibold text-[var(--neu-heading)]">
                      2. Sanitized Client JSON (Zero-Leak Output)
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-[var(--neu-success)]">100% Safe Payload</span>
                </div>
                <p className="text-xs sm:text-sm text-[var(--neu-text)]">
                  Processed by <code className="font-mono text-[var(--neu-heading)]">sanitizeZeroIdLeak()</code> before
                  leaving Express. Zero internal IDs or raw emails exist in browser memory:
                </p>
                <pre className="inset p-4 font-mono text-xs text-[var(--neu-success)] overflow-x-auto leading-relaxed">
{`{
  "id": "post_wifi_lab_1",
  "category": "Campus Issues",
  "author": {
    "alias": "Orbit-482",         // PSEUDONYMOUS ALIAS ONLY
    "avatar_seed": "Orbit-482"    // DETERMINISTIC AVATAR
  }
}`}
                </pre>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="card p-6 space-y-3">
                <span className="chip chip--pink text-xs font-mono font-bold text-[var(--neu-rose)]">
                  01
                </span>
                <p className="text-xs font-semibold text-[var(--neu-rose)]">Compulsory Input</p>
                <h3 className="text-base font-semibold text-[var(--neu-heading)]">
                  Mandatory Gender Selection
                </h3>
                <p className="text-xs sm:text-sm text-[var(--neu-text)] leading-relaxed">
                  Every verified NIET student must select{' '}
                  <strong className="text-[var(--neu-heading)]">Male</strong>,{' '}
                  <strong className="text-[var(--neu-heading)]">Female</strong>, or{' '}
                  <strong className="text-[var(--neu-heading)]">Non-binary</strong> during onboarding. Blank
                  or skipped gender inputs are rejected by both client and server validators.
                </p>
              </div>

              <div className="card p-6 space-y-3">
                <span className="chip text-xs font-mono font-bold text-[var(--neu-accent-text)]">02</span>
                <p className="text-xs font-semibold text-[var(--neu-accent-text)]">Feed Blindness</p>
                <h3 className="text-base font-semibold text-[var(--neu-heading)]">
                  Hidden on All Feed Cards & Polls
                </h3>
                <p className="text-xs sm:text-sm text-[var(--neu-text)] leading-relaxed">
                  Campus feed posts, comments, and poll votes never include gender metadata—ensuring
                  every academic question or campus issue is judged purely on merit.
                </p>
              </div>

              <div className="card p-6 space-y-3">
                <span className="chip chip--pink text-xs font-mono font-bold text-[var(--neu-success)]">
                  03
                </span>
                <p className="text-xs font-semibold text-[var(--neu-success)]">Profile-Only Context</p>
                <h3 className="text-base font-semibold text-[var(--neu-heading)]">
                  Disclosed Only on Student Profile
                </h3>
                <p className="text-xs sm:text-sm text-[var(--neu-text)] leading-relaxed">
                  Gender is visible exclusively when a student explicitly opens a peer’s dedicated
                  Profile card, balancing authentic community context with feed-level anonymity.
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* =====================================================================
          12 INTERACTIVE CAMPUS CHANNELS DIRECTORY
          ===================================================================== */}
      <section
        id="channels-12"
        className="relative z-10 border-t border-[var(--neu-border)] py-16 sm:py-20"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--neu-accent-text)]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>12 Dedicated NIET Channels</span>
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--neu-heading)]">
                Explore all 12 campus channels
              </h2>
              <p className="text-sm text-[var(--neu-text)] max-w-2xl">
                Select any channel below to jump straight into live student discussions, polls, and
                study resources for that topic.
              </p>
            </div>

            <button
              type="button"
              onClick={() => handleProtectedNavigate('feed')}
              className="button px-5 py-2.5 text-xs self-start sm:self-auto flex items-center gap-1.5"
            >
              <span>{currentUser ? 'View All in Feed' : 'Sign In to Explore'}</span>
              <ArrowRight className="w-3.5 h-3.5 text-[var(--neu-accent)]" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {CATEGORIES.map((channel, idx) => {
              const theme = getCategoryTheme(channel);
              const ThemeIcon = theme.icon;
              return (
                <button
                  key={channel}
                  type="button"
                  onClick={() => {
                    if (onSelectChannel) {
                      onSelectChannel(channel);
                    } else {
                      navigateTo('feed');
                    }
                  }}
                  className="neu-card-interactive text-left p-5 flex flex-col justify-between gap-4 group cursor-pointer"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className={theme.chipClass} aria-hidden="true">
                        <ThemeIcon className={`w-5 h-5 ${theme.color}`} />
                      </span>
                      <span className="font-mono text-xs font-medium text-[var(--neu-muted)] tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-base font-semibold text-[var(--neu-heading)] group-hover:text-[var(--neu-accent)] transition-colors">
                        {channel}
                      </h3>
                      <p className="text-xs text-[var(--neu-text)] leading-relaxed mt-1">
                        {CHANNEL_DESCRIPTIONS[channel] ||
                          'Verified NIET student discussions and polls.'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-[var(--neu-border)] text-xs font-semibold text-[var(--neu-text)] group-hover:text-[var(--neu-accent)] transition-colors">
                    <span>Open {theme.shortLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* =====================================================================
          STEP-BY-STEP END-TO-END STUDENT JOURNEY
          ===================================================================== */}
      <section
        id="how-it-works"
        className="relative z-10 border-t border-[var(--neu-border)] py-16 sm:py-20"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-2.5">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--neu-heading)]">
              Complete end-to-end student journey
            </h2>
            <p className="text-sm text-[var(--neu-text)]">
              From @niet.co.in email verification to private group collaboration in four transparent
              steps.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                step: '01',
                title: 'Enter @niet.co.in Email',
                desc: 'Register with your official NIET email. Our domain validator blocks all non-college addresses immediately.',
                chipClass: 'chip',
              },
              {
                step: '02',
                title: 'Verify 6-Digit OTP',
                desc: 'Enter the 6-digit cryptographic code dispatched to your college inbox to activate your verified status.',
                chipClass: 'chip chip--pink',
              },
              {
                step: '03',
                title: 'Compulsory Gender & Alias',
                desc: 'Receive your generated alias (e.g. Orbit-482) and complete compulsory gender selection for your profile.',
                chipClass: 'chip',
              },
              {
                step: '04',
                title: 'Post, Vote & Join Circles',
                desc: 'Collaborate across 12 channels, vote in 1-student-1-vote polls, and join Open or Request-gated Circles.',
                chipClass: 'chip chip--pink',
              },
            ].map((item) => (
              <div key={item.step} className="card p-6 space-y-3.5">
                <span className={`${item.chipClass} font-mono text-sm font-bold text-[var(--neu-heading)]`}>
                  {item.step}
                </span>
                <h3 className="text-base font-semibold text-[var(--neu-heading)] tracking-tight">
                  {item.title}
                </h3>
                <p className="text-xs sm:text-sm text-[var(--neu-text)] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 border-t border-[var(--neu-border)] py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--neu-muted)]">
          <div className="flex items-center gap-2.5 flex-wrap justify-center sm:justify-start">
            <AppLogo size="xs" />
            <span className="font-semibold text-[var(--neu-heading)]">Campus Circle · NIET</span>
            <span>— Zero-ID-Leak Verified Student Network</span>
          </div>

          <div className="flex items-center gap-5 flex-wrap justify-center font-medium text-[var(--neu-text)]">
            <button
              type="button"
              onClick={() => handleProtectedNavigate('feed')}
              className="hover:text-[var(--neu-accent)] transition-colors"
            >
              Live Feed
            </button>
            <button
              type="button"
              onClick={() => handleProtectedNavigate('rules')}
              className="hover:text-[var(--neu-accent)] transition-colors"
            >
              Charter & Rules
            </button>
            <button
              type="button"
              onClick={() => handleProtectedNavigate('privacy')}
              className="hover:text-[var(--neu-accent)] transition-colors"
            >
              Privacy Architecture
            </button>
            <button
              type="button"
              onClick={() => handleProtectedNavigate('settings')}
              className="hover:text-[var(--neu-accent)] transition-colors"
            >
              Supabase Status
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
