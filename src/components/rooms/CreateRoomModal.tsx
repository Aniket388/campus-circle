import React, { useState } from 'react';
import { X, Lock, Unlock, ShieldAlert } from 'lucide-react';
import { api } from '../../lib/api';
import { CATEGORIES } from '../../lib/theme';

interface CreateRoomModalProps {
  onClose: () => void;
  onRoomCreated: (slug: string) => void;
}

export const CreateRoomModal: React.FC<CreateRoomModalProps> = ({ onClose, onRoomCreated }) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Tech & Projects');
  const [joinPolicy, setJoinPolicy] = useState<'open' | 'request' | 'invite'>('request');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please provide a circle name');
      return;
    }
    if (!description.trim()) {
      setError('Please provide a brief description');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await api.createRoom({
        name: name.trim(),
        description: description.trim(),
        category,
        join_policy: joinPolicy,
      });

      onRoomCreated(res.slug);
    } catch (err: any) {
      setError(err.message || 'Failed to create student circle');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[var(--neu-backdrop)] backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div
        className="neu-modal w-full max-w-lg overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label="Create Student Circle"
      >
        <div className="px-6 py-4 border-b border-[var(--neu-border)] flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[var(--neu-heading)] tracking-tight">
              Create a Student Circle
            </h2>
            <p className="text-xs text-[var(--neu-muted)]">
              Start a focused topic group for fellow NIET students
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="neu-icon-btn w-9 h-9 flex items-center justify-center shrink-0"
            aria-label="Close create circle modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3.5 rounded-2xl bg-[var(--neu-danger-bg)] border border-[var(--neu-danger-border)] text-[var(--neu-danger-strong)] text-xs font-medium">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="circle-name"
              className="block text-xs font-semibold text-[var(--neu-heading)] mb-1.5"
            >
              Circle Name
            </label>
            <input
              id="circle-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. NIET Hackathon Builders or 4th Year Placement Circle"
              className="w-full px-4 py-2.5 neu-input text-sm"
              maxLength={60}
            />
          </div>

          <div>
            <label
              htmlFor="circle-category"
              className="block text-xs font-semibold text-[var(--neu-heading)] mb-1.5"
            >
              Category
            </label>
            <div className="relative">
              <select
                id="circle-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                aria-label="Select circle category"
                className="w-full px-4 py-2.5 neu-input text-sm appearance-none cursor-pointer pr-9"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat} className="bg-[var(--neu-base)] text-[var(--neu-heading)]">
                    {cat}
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
              htmlFor="circle-description"
              className="block text-xs font-semibold text-[var(--neu-heading)] mb-1.5"
            >
              Description & Purpose
            </label>
            <textarea
              id="circle-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What topics will be discussed? What are the membership expectations?"
              rows={3}
              className="w-full px-4 py-2.5 neu-input text-sm resize-none"
              maxLength={300}
            />
          </div>

          <div>
            <span className="block text-xs font-semibold text-[var(--neu-heading)] mb-2">
              Access Mode & Privacy
            </span>

            <div className="grid grid-cols-1 gap-2.5">
              <label
                className={`flex items-start gap-3 p-3.5 rounded-2xl cursor-pointer transition-all ${
                  joinPolicy === 'open'
                    ? 'neu-active-item ring-1 ring-[#7B68EE]/25'
                    : 'neu-card-sm hover:opacity-95'
                }`}
              >
                <input
                  type="radio"
                  name="joinPolicy"
                  value="open"
                  checked={joinPolicy === 'open'}
                  onChange={() => setJoinPolicy('open')}
                  className="mt-1 accent-[#7B68EE]"
                />
                <div>
                  <p className="text-xs font-semibold text-[var(--neu-heading)] flex items-center gap-1.5">
                    <Unlock className="w-3.5 h-3.5 text-[var(--neu-success)]" />
                    <span>Open Group</span>
                  </p>
                  <p className="text-xs text-[var(--neu-muted)] mt-0.5 font-normal">
                    Any verified student can join and read discussions immediately.
                  </p>
                </div>
              </label>

              <label
                className={`flex items-start gap-3 p-3.5 rounded-2xl cursor-pointer transition-all ${
                  joinPolicy === 'request'
                    ? 'neu-active-item ring-1 ring-[#7B68EE]/25'
                    : 'neu-card-sm hover:opacity-95'
                }`}
              >
                <input
                  type="radio"
                  name="joinPolicy"
                  value="request"
                  checked={joinPolicy === 'request'}
                  onChange={() => setJoinPolicy('request')}
                  className="mt-1 accent-[#7B68EE]"
                />
                <div>
                  <p className="text-xs font-semibold text-[var(--neu-heading)] flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-[var(--neu-accent)]" />
                    <span>Request to Join (Default)</span>
                  </p>
                  <p className="text-xs text-[var(--neu-muted)] mt-0.5 font-normal">
                    Discussions remain private until you or your moderators approve the request.
                  </p>
                </div>
              </label>

              <label
                className={`flex items-start gap-3 p-3.5 rounded-2xl cursor-pointer transition-all ${
                  joinPolicy === 'invite'
                    ? 'neu-active-item ring-1 ring-[#7B68EE]/25'
                    : 'neu-card-sm hover:opacity-95'
                }`}
              >
                <input
                  type="radio"
                  name="joinPolicy"
                  value="invite"
                  checked={joinPolicy === 'invite'}
                  onChange={() => setJoinPolicy('invite')}
                  className="mt-1 accent-[#7B68EE]"
                />
                <div>
                  <p className="text-xs font-semibold text-[var(--neu-heading)] flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 text-[var(--neu-text)]" />
                    <span>Invite Only</span>
                  </p>
                  <p className="text-xs text-[var(--neu-muted)] mt-0.5 font-normal">
                    Private group with invitation-based membership.
                  </p>
                </div>
              </label>
            </div>
          </div>

          <div className="pt-4 border-t border-[var(--neu-border)] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="button px-5 py-2 text-xs min-h-[2.5rem]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !name.trim()}
              className="neu-btn-accent px-5 py-2.5 text-xs disabled:opacity-50"
            >
              {loading ? 'Creating...' : 'Create Circle'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
