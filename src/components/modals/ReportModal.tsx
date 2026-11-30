import React, { useState } from 'react';
import { X, ShieldAlert, Check } from 'lucide-react';
import { api } from '../../lib/api';

interface ReportModalProps {
  targetId: string;
  targetType: 'post' | 'comment' | 'user' | 'room' | 'message';
  onClose: () => void;
}

const REASONS = [
  'Harassment or Bullying',
  'Threats or Incitement to Violence',
  'Personal Information Exposure (Doxxing)',
  'Hate Speech or Protected Category Abuse',
  'Impersonation or False Representation',
  'Spam, Botting, or Commercial Advertising',
  'Non-consensual or Inappropriate Content',
  'Academic Integrity or Cheating Rings',
  'Other Policy Violation',
];

export const ReportModal: React.FC<ReportModalProps> = ({
  targetId,
  targetType,
  onClose,
}) => {
  const [reason, setReason] = useState(REASONS[0]);
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await api.report({
        targetId,
        targetType,
        reason,
        description,
      });
      setSubmitted(true);
      setTimeout(() => {
        onClose();
      }, 1800);
    } catch (err: any) {
      setError(err.message || 'Report submission failed');
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[var(--neu-backdrop)] backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div
        className="neu-modal w-full max-w-md overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label="Report Community Violation"
      >
        <div className="px-6 py-4 border-b border-[var(--neu-border)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="chip--sm chip--pink shrink-0" aria-hidden="true">
              <ShieldAlert className="w-4 h-4 text-[var(--neu-danger)]" />
            </span>
            <h2 className="text-base font-bold text-[var(--neu-heading)]">Submit Confidential Report</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report modal"
            className="neu-icon-btn w-8 h-8 flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {submitted ? (
          <div className="p-8 text-center space-y-3">
            <div className="chip mx-auto">
              <Check className="w-5 h-5 text-[var(--neu-success)]" />
            </div>
            <h3 className="text-base font-bold text-[var(--neu-heading)]">Report Submitted</h3>
            <p className="text-xs sm:text-sm text-[var(--neu-text)] leading-relaxed">
              Thank you for keeping Campus Circle safe. Our campus moderation team has queued this
              item for priority review.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {error && (
              <div className="p-3 rounded-2xl bg-[var(--neu-danger-bg)] border border-[var(--neu-danger-border)] text-[var(--neu-danger-strong)] text-xs font-medium">
                {error}
              </div>
            )}

            <p className="text-xs sm:text-sm text-[var(--neu-text)] leading-relaxed">
              Reporting target:{' '}
              <strong className="text-[var(--neu-heading)] font-mono text-xs">
                {targetType} ({targetId})
              </strong>
              . Your student identity will never be revealed to the reported account.
            </p>

            <div>
              <label
                htmlFor="report-reason"
                className="block text-xs font-semibold text-[var(--neu-heading)] mb-1.5"
              >
                Violation Reason
              </label>
              <div className="relative">
                <select
                  id="report-reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="neu-input w-full px-4 py-2.5 text-xs sm:text-sm appearance-none cursor-pointer pr-9"
                >
                  {REASONS.map((r) => (
                    <option key={r} value={r} className="bg-[var(--neu-base)] text-[var(--neu-heading)]">
                      {r}
                    </option>
                  ))}
                </select>
                <div className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--neu-muted)] text-xs">
                  ▾
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="report-details"
                className="block text-xs font-semibold text-[var(--neu-heading)] mb-1.5"
              >
                Additional Details (Optional)
              </label>
              <textarea
                id="report-details"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Provide context or explanation of the incident..."
                rows={3}
                className="neu-input w-full px-4 py-2.5 text-xs sm:text-sm resize-none"
                maxLength={300}
              />
            </div>

            <div className="pt-3 border-t border-[var(--neu-border)] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="button px-4 py-2 min-h-[2.5rem] text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="neu-btn-danger px-5 py-2.5 text-xs disabled:opacity-50"
              >
                {submitting ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
