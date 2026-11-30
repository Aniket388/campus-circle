import React from 'react';
import { Lock, ArrowLeft, Eye, EyeOff } from 'lucide-react';

interface PrivacyPageProps {
  onBack: () => void;
}

export const PrivacyPage: React.FC<PrivacyPageProps> = ({ onBack }) => {
  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--neu-text)] hover:text-[var(--neu-accent)] transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back</span>
      </button>

      <div className="card p-6 sm:p-8 space-y-6">
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <span className="chip chip--pink shrink-0" aria-hidden="true">
              <Lock className="w-5 h-5 text-[var(--neu-rose)]" />
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--neu-heading)] tracking-tight">
              Privacy Architecture & Data Practices
            </h1>
          </div>
          <p className="text-sm text-[var(--neu-text)] leading-relaxed">
            Understanding how your college verification works and why other students will never see
            your real-world identity.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="inset p-5 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--neu-success)]">
              <EyeOff className="w-4 h-4 shrink-0" />
              <span>What Other Students Cannot See</span>
            </div>
            <ul className="text-xs text-[var(--neu-text)] space-y-1.5 list-disc list-inside leading-relaxed">
              <li>Your verified @niet.co.in college email.</li>
              <li>Your real name, student roll number, or phone.</li>
              <li>Your physical location or academic timetable.</li>
              <li>Your gender in feed cards or chat headers.</li>
              <li>Private conversations you have with other students.</li>
            </ul>
          </div>

          <div className="inset p-5 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--neu-accent-text)]">
              <Eye className="w-4 h-4 shrink-0" />
              <span>What Is Publicly Visible</span>
            </div>
            <ul className="text-xs text-[var(--neu-text)] space-y-1.5 list-disc list-inside leading-relaxed">
              <li>Your generated anonymous alias (e.g. Orbit-482).</li>
              <li>Your neutral generated avatar icon.</li>
              <li>Your post count and account creation month.</li>
              <li>Your self-selected gender on your detailed profile page.</li>
              <li>Posts published to open campus channels.</li>
            </ul>
          </div>
        </div>

        <div className="space-y-3 pt-4 border-t border-[var(--neu-border)] text-xs sm:text-sm text-[var(--neu-text)] leading-relaxed">
          <h3 className="font-bold text-base text-[var(--neu-heading)]">
            Pseudonymity vs Absolute Anonymity
          </h3>
          <p>
            Campus Circle operates on pseudonymity, not absolute lawless anonymity. When you
            register with an @niet.co.in email, our server securely verifies control of that mailbox
            and stores an encrypted reference separated from public tables. This ensures everyone in
            the circle is a real NIET student while keeping peer interactions anonymous.
          </p>
          <p>
            Row Level Security (RLS) is enforced at the database layer. Direct messages and private
            circle posts are only accessible by cryptographic session checks for authorized
            participants.
          </p>
        </div>
      </div>
    </div>
  );
};
