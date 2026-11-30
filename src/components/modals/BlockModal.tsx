import React, { useState } from 'react';
import { X, UserX } from 'lucide-react';
import { api } from '../../lib/api';

interface BlockModalProps {
  targetAlias: string;
  onClose: () => void;
  onBlocked: () => void;
}

export const BlockModal: React.FC<BlockModalProps> = ({
  targetAlias,
  onClose,
  onBlocked,
}) => {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleBlock = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await api.blockUser(targetAlias);
      onBlocked();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Block action failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[var(--neu-backdrop)] backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div
        className="neu-modal w-full max-w-sm overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label="Block User Confirmation"
      >
        <div className="p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 text-[var(--neu-danger)]">
              <span className="chip--sm chip--pink shrink-0" aria-hidden="true">
                <UserX className="w-4 h-4 text-[var(--neu-danger)]" />
              </span>
              <h3 className="text-base font-bold text-[var(--neu-heading)]">Block {targetAlias}?</h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close block confirmation modal"
              className="neu-icon-btn w-8 h-8 flex items-center justify-center shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-2xl bg-[var(--neu-danger-bg)] border border-[var(--neu-danger-border)] text-[var(--neu-danger-strong)] text-xs font-medium">
              {error}
            </div>
          )}

          <p className="text-xs sm:text-sm text-[var(--neu-text)] leading-relaxed">
            Blocking <strong className="text-[var(--neu-heading)] font-semibold">{targetAlias}</strong>{' '}
            prevents them from sending you personal chat requests or direct messages. They will not
            be notified that they were blocked.
          </p>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--neu-border)]">
            <button
              type="button"
              onClick={onClose}
              className="button px-4 py-2 min-h-[2.5rem] text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleBlock}
              disabled={submitting}
              className="neu-btn-danger px-5 py-2.5 text-xs disabled:opacity-50"
            >
              {submitting ? 'Blocking...' : 'Block Student'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
