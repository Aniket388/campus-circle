import React, { useState, useEffect } from 'react';
import { DMRequest } from '../../types';
import { Avatar } from '../common/Avatar';
import { useAuth } from '../../context/AuthContext';
import { Check, X, ArrowLeft, ShieldCheck } from 'lucide-react';
import { api } from '../../lib/api';

interface ChatRequestsViewProps {
  onBack: () => void;
  onOpenConversation: (conversationId: string) => void;
}

export const ChatRequestsView: React.FC<ChatRequestsViewProps> = ({
  onBack,
  onOpenConversation,
}) => {
  const { refreshCounts } = useAuth();
  const [incoming, setIncoming] = useState<DMRequest[]>([]);
  const [sent, setSent] = useState<DMRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const fetchRequests = async () => {
    try {
      setLoading(true);
      const res = await api.getDMRequests();
      setIncoming(res.incoming);
      setSent(res.sent);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  const handleReview = async (requestId: string, action: 'accept' | 'reject') => {
    try {
      const res = await api.reviewDMRequest(requestId, action);
      setActionMsg(res.message);
      await fetchRequests();
      await refreshCounts();

      if (action === 'accept' && res.conversationId) {
        onOpenConversation(res.conversationId);
      }
    } catch (err: any) {
      setActionMsg(err.message || 'Action failed');
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Header & Back */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--neu-text)] hover:text-[var(--neu-accent)] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Messages</span>
        </button>

        <span className="text-xs font-medium text-[var(--neu-muted)]">Consent-based messaging</span>
      </div>

      <div className="card p-6 sm:p-7 space-y-6">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[var(--neu-heading)] tracking-tight">
            Personal Chat Requests
          </h1>
          <p className="text-xs sm:text-sm text-[var(--neu-text)] mt-1.5 leading-relaxed">
            Accepting a request unlocks a private direct message channel. Real identities and email
            addresses remain completely anonymous.
          </p>
        </div>

        {actionMsg && (
          <div className="neu-inset-sm p-3.5 text-[var(--neu-success)] text-xs font-medium flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{actionMsg}</span>
          </div>
        )}

        {/* Incoming Requests Section */}
        <div className="space-y-4">
          <h2 className="text-sm font-bold text-[var(--neu-heading)] flex items-center gap-2">
            <span>Incoming Requests</span>
            <span className="px-2 py-0.5 rounded-full text-xs font-mono bg-[#7B68EE] text-white font-semibold tabular-nums">
              {incoming.length}
            </span>
          </h2>

          {loading ? (
            <div className="py-8 text-center text-xs text-[var(--neu-muted)]">Loading chat requests...</div>
          ) : incoming.length === 0 ? (
            <div className="inset p-6 text-center text-xs text-[var(--neu-muted)]">
              No pending incoming chat requests.
            </div>
          ) : (
            <div className="space-y-3">
              {incoming.map((req) => (
                <div
                  key={req.id}
                  className="inset p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3">
                    <Avatar seed={req.sender_avatar_seed || req.sender_alias || 'User'} size="md" />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-[var(--neu-heading)]">
                          {req.sender_alias}
                        </span>
                        <span className="text-xs font-mono text-[var(--neu-muted)]">
                          · {new Date(req.created_at).toLocaleDateString()}
                        </span>
                      </div>

                      {req.intro_note ? (
                        <p className="mt-1.5 text-xs text-[var(--neu-heading)] bg-[var(--neu-surface-alt)] px-3 py-2 rounded-xl italic">
                          "{req.intro_note}"
                        </p>
                      ) : (
                        <p className="mt-1 text-xs text-[var(--neu-muted)]">
                          Requested a personal conversation with you.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2.5 self-end sm:self-center shrink-0">
                    <button
                      type="button"
                      onClick={() => handleReview(req.id, 'accept')}
                      className="neu-btn-accent inline-flex items-center gap-1.5 px-4 py-2 text-xs"
                    >
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>Accept</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleReview(req.id, 'reject')}
                      className="neu-btn-danger inline-flex items-center gap-1.5 px-4 py-2 text-xs"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Decline</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Sent Requests Section */}
        <div className="space-y-4 pt-5 border-t border-[var(--neu-border)]">
          <h2 className="text-sm font-bold text-[var(--neu-heading)]">Sent Requests ({sent.length})</h2>

          {sent.length === 0 ? (
            <div className="inset p-5 text-center text-xs text-[var(--neu-muted)]">
              You haven't sent any chat requests yet.
            </div>
          ) : (
            <div className="inset p-2 divide-y divide-[var(--neu-border)]">
              {sent.map((req) => (
                <div key={req.id} className="p-3 flex items-center justify-between text-xs gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar
                      seed={req.recipient_avatar_seed || req.recipient_alias || 'User'}
                      size="xs"
                    />
                    <span className="font-semibold text-[var(--neu-heading)] truncate">
                      {req.recipient_alias}
                    </span>
                    <span className="font-mono text-[11px] text-[var(--neu-muted)] shrink-0">
                      · {new Date(req.created_at).toLocaleDateString()}
                    </span>
                  </div>

                  <span
                    className={`text-xs font-semibold shrink-0 ${
                      req.status === 'accepted'
                        ? 'text-[var(--neu-success)]'
                        : req.status === 'rejected'
                        ? 'text-[var(--neu-danger-strong)]'
                        : 'text-[var(--neu-accent-text)]'
                    }`}
                  >
                    {req.status === 'accepted'
                      ? 'Accepted'
                      : req.status === 'rejected'
                      ? 'Declined'
                      : 'Awaiting Response'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
