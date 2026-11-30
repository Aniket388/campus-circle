import React from 'react';
import { Shield, ArrowLeft } from 'lucide-react';

interface RulesPageProps {
  onBack: () => void;
}

export const RulesPage: React.FC<RulesPageProps> = ({ onBack }) => {
  const rules = [
    {
      title: '1. Protect Fellow Students’ Privacy (No Doxxing)',
      desc: 'Never share real names, room numbers, roll numbers, personal contact details, or private screenshots intended to identify an anonymous peer.',
    },
    {
      title: '2. Zero Tolerance for Harassment & Targeted Bullying',
      desc: 'Disagreements on ideas are welcome; targeted intimidation, persistent stalking, cyberbullying, or hateful slurs will result in swift account suspension.',
    },
    {
      title: '3. Constructive Campus Discussion is Protected',
      desc: 'Students have the right to civilly discuss syllabus standards, exam schedules, lab facilities, mess quality, and faculty policies without fear of retribution.',
    },
    {
      title: '4. Mutual Consent in Private Conversations',
      desc: 'Direct messaging requires explicit request acceptance. Repeated unwanted requests, spamming, or circumventing blocks is strictly prohibited.',
    },
    {
      title: '5. No Violence, Threats, or Self-Harm Encouragement',
      desc: 'Any credible threat to person or property, incitement to violence, or harmful content triggers immediate permanent removal and administrative referral.',
    },
    {
      title: '6. Academic Integrity',
      desc: 'Campus Circle supports peer learning, question bank sharing, and project collaboration. Do not organize live examination cheating rings or leak confidential evaluation materials.',
    },
    {
      title: '7. Authentic NIET Student Domain Verification',
      desc: 'Participation requires active control of an authorized @niet.co.in mailbox. Attempting to bypass domain gates with disposable emails is prohibited.',
    },
    {
      title: '8. Responsible Circle Creation & Ownership',
      desc: 'Circle creators are responsible for stewarding their community’s culture and reviewing join requests with fairness.',
    },
  ];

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
            <span className="chip shrink-0" aria-hidden="true">
              <Shield className="w-5 h-5 text-[var(--neu-accent-text)]" />
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--neu-heading)] tracking-tight">
              Community Guidelines & Safety Charter
            </h1>
          </div>
          <p className="text-sm text-[var(--neu-text)] leading-relaxed">
            Campus Circle is founded on a singular principle:{' '}
            <strong className="text-[var(--neu-heading)] font-semibold">
              Protect students' identities from other students while maintaining clear community
              standards, consent, reporting, and accountable moderation.
            </strong>
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3.5 pt-1">
          {rules.map((rule, idx) => (
            <div key={idx} className="inset p-4 sm:p-5 space-y-1.5">
              <h3 className="font-bold text-sm text-[var(--neu-heading)]">{rule.title}</h3>
              <p className="text-xs sm:text-[13px] text-[var(--neu-text)] leading-relaxed">{rule.desc}</p>
            </div>
          ))}
        </div>

        <div className="neu-inset-sm p-4 sm:p-5 space-y-1.5">
          <p className="text-xs font-bold text-[var(--neu-success)]">Accountable Human Moderation</p>
          <p className="text-xs text-[var(--neu-text)] leading-relaxed">
            Campus Circle does not use aggressive automated censorship. If you see a violation, use
            the built-in Report action on any post or message to alert our moderation review queue.
          </p>
        </div>
      </div>
    </div>
  );
};
