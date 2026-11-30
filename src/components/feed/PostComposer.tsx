import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Avatar } from '../common/Avatar';
import { BarChart2, X, Plus, Trash2, ShieldCheck } from 'lucide-react';
import { api } from '../../lib/api';
import { validatePollInput } from '../../lib/logic';
import { CATEGORIES, getCategoryTheme } from '../../lib/theme';

interface PostComposerProps {
  onPostCreated: () => void;
  presetRoomId?: string;
  presetCategory?: string;
  initialExpanded?: boolean;
  onCancel?: () => void;
}

const QUICK_PRESETS = [
  { label: 'Yes / No', options: ['Yes, definitely', 'No, disagree'] },
  { label: 'Yes / Maybe / No', options: ['Yes', 'Maybe / Neutral', 'No'] },
  { label: 'Rating (1 - 4)', options: ['1 - Poor', '2 - Average', '3 - Good', '4 - Excellent'] },
  { label: 'Pros vs Cons', options: ['Major improvement', 'Needs modifications', 'Strongly oppose'] },
];

export const PostComposer: React.FC<PostComposerProps> = ({
  onPostCreated,
  presetRoomId,
  presetCategory,
  initialExpanded = false,
  onCancel,
}) => {
  const { currentUser } = useAuth();
  const [isExpanded, setIsExpanded] = useState(initialExpanded);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState(presetCategory || 'General');
  const [showPollBuilder, setShowPollBuilder] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialExpanded) {
      setIsExpanded(true);
    }
  }, [initialExpanded]);

  const handleAddPollOption = () => {
    if (pollOptions.length < 6) {
      setPollOptions([...pollOptions, '']);
    }
  };

  const handleRemovePollOption = (idx: number) => {
    if (pollOptions.length > 2) {
      setPollOptions(pollOptions.filter((_, i) => i !== idx));
    }
  };

  const handlePollOptionChange = (idx: number, val: string) => {
    const updated = [...pollOptions];
    updated[idx] = val;
    setPollOptions(updated);
  };

  const applyPreset = (presetOpts: string[]) => {
    setPollOptions([...presetOpts]);
  };

  const handleResetPoll = () => {
    setShowPollBuilder(false);
    setPollQuestion('');
    setPollOptions(['', '']);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showPollBuilder && !title.trim()) {
      setError('Please provide a post title');
      return;
    }
    if (!showPollBuilder && !body.trim()) {
      setError('Please write some content for your post');
      return;
    }

    let pollPayload = null;
    if (showPollBuilder) {
      const validation = validatePollInput(pollQuestion, pollOptions);
      if (!validation.valid) {
        setError(validation.error || 'Please fill in a valid poll question and at least 2 options');
        return;
      }
      pollPayload = {
        question: validation.cleanQuestion!,
        options: validation.cleanOptions!.map((text, i) => ({
          id: String(i + 1),
          text,
          votes: 0,
        })),
      };
    }

    setLoading(true);
    setError(null);

    try {
      await api.createPost({
        title: title.trim(),
        body: body.trim(),
        category,
        roomId: presetRoomId,
        poll: pollPayload,
      });

      setTitle('');
      setBody('');
      handleResetPoll();
      setIsExpanded(false);
      onPostCreated();
    } catch (err: any) {
      setError(err.message || 'Failed to publish post');
    } finally {
      setLoading(false);
    }
  };

  const currentTheme = getCategoryTheme(category);
  const hasPollFilled = showPollBuilder && (pollQuestion.trim() || pollOptions.some((o) => o.trim()));

  return (
    <div className="card p-5 transition-all">
      <div className="flex items-start gap-3.5">
        <div className="shrink-0 pt-0.5">
          <Avatar seed={currentUser?.alias || 'User'} size="md" />
        </div>

        <div className="flex-1 min-w-0">
          {!isExpanded ? (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsExpanded(true)}
                className="flex-1 text-left py-3 px-4 neu-input text-xs sm:text-sm text-[var(--neu-muted)] hover:text-[var(--neu-heading)] transition-colors cursor-text font-normal"
              >
                What's happening on campus? Share a thought, debate, or question...
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsExpanded(true);
                  setShowPollBuilder(true);
                }}
                className="hidden sm:inline-flex button min-h-0 min-w-0 items-center gap-1.5 px-4 py-2.5 text-xs whitespace-nowrap"
                title="Create a live student poll"
              >
                <BarChart2 className="w-3.5 h-3.5 text-[var(--neu-accent)]" />
                <span>Add Poll</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {onCancel && (
                <div className="flex items-center justify-between pb-3 border-b border-[var(--neu-border)]">
                  <span className="text-sm font-semibold text-[var(--neu-heading)]">Create Anonymous Post</span>
                  <button
                    type="button"
                    onClick={onCancel}
                    aria-label="Close post composer"
                    className="neu-icon-btn w-8 h-8 flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {error && (
                <div className="p-3 rounded-2xl bg-[var(--neu-danger-bg)] text-[var(--neu-danger-strong)] text-xs font-medium flex items-center justify-between">
                  <span>{error}</span>
                  <button
                    type="button"
                    onClick={() => setError(null)}
                    aria-label="Dismiss error"
                    className="text-[var(--neu-danger-strong)] hover:opacity-75 p-0.5"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Channel Selector */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2.5">
                  <label htmlFor="composer-channel" className="text-xs font-semibold text-[var(--neu-text)]">
                    Channel
                  </label>
                  <div className="relative">
                    <select
                      id="composer-channel"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      aria-label="Select campus channel"
                      className="pl-3.5 pr-8 py-2 neu-input text-xs font-medium appearance-none cursor-pointer"
                    >
                      {CATEGORIES.map((cat) => (
                        <option key={cat} value={cat} className="bg-[var(--neu-base)] text-[var(--neu-heading)]">
                          {cat}
                        </option>
                      ))}
                    </select>
                    <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--neu-muted)] text-xs">
                      ▾
                    </div>
                  </div>

                  <span className={`text-xs font-semibold ${currentTheme.color}`}>
                    {category}
                  </span>
                </div>

                {showPollBuilder && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--neu-accent)]">
                    <BarChart2 className="w-3.5 h-3.5" />
                    Poll Attached
                  </span>
                )}
              </div>

{!showPollBuilder && (
           <>
            {/* Title Input */}
              <div>
                <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Discussion headline..."
                      aria-label="Discussion headline"
                      className="w-full px-4 py-3 neu-input text-sm font-semibold"
                      maxLength={150}
                      autoFocus
                    />
                  </div>

                  {/* Post Body */}
                  <div>
                    <textarea
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      placeholder="Share details, academic context, or discussion points for NIET students..."
                      aria-label="Discussion body"
                      rows={3}
                      className="w-full px-4 py-3 neu-input text-sm resize-y"
                      maxLength={2000}
                    />
                  </div>
                </>
              )}

              <div className="flex items-center justify-between text-xs text-[var(--neu-muted)]">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[var(--neu-success)]" />
                  Posting as <strong className="text-[var(--neu-heading)]">{currentUser?.alias}</strong>
                </span>
                <span className="font-mono tabular-nums text-[11px]">{body.length}/2000</span>
              </div>

              {/* Campus Poll Builder Section (Debossed Well) */}
              {showPollBuilder && (
                <div className="inset p-4 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-semibold text-[var(--neu-heading)]">Campus Poll Builder</h4>
                      <p className="text-[11px] text-[var(--neu-muted)]">Anonymous 1-student-1-vote NIET polling</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono text-[var(--neu-muted)] tabular-nums">
                        {pollOptions.length}/6 choices
                      </span>
                      <button
                        type="button"
                        onClick={handleResetPoll}
                        aria-label="Remove poll"
                        className="p-1.5 text-[var(--neu-muted)] hover:text-[var(--neu-danger)] transition-colors rounded-full"
                        title="Remove Poll"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Poll Question Input */}
                  <div>
                    <label htmlFor="poll-question-input" className="block text-xs font-medium text-[var(--neu-text)] mb-1.5">
                      Poll Question
                    </label>
                    <input
                      id="poll-question-input"
                      type="text"
                      value={pollQuestion}
                      onChange={(e) => setPollQuestion(e.target.value)}
                      placeholder="e.g. Should the college library extend hours during end-sem exams?"
                      className="w-full px-3.5 py-2.5 neu-input text-xs"
                      maxLength={200}
                    />
                  </div>

                  {/* Quick Presets */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] text-[var(--neu-muted)] font-medium">Templates:</span>
                    {QUICK_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => applyPreset(preset.options)}
                        className="button min-h-0 min-w-0 text-[11px] px-3 py-1.5"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  {/* Poll Options */}
                  <div className="space-y-2.5">
                    <span className="block text-xs font-medium text-[var(--neu-text)]">
                      Choices (min 2, max 6)
                    </span>
                    {pollOptions.map((opt, idx) => (
                      <div key={idx} className="flex items-center gap-2.5">
                        <span className="w-7 h-7 rounded-xl bg-[var(--neu-blue)] text-[var(--neu-heading)] shadow-[-2px_-2px_5px_var(--neu-light),2px_2px_5px_var(--neu-dark)] font-mono text-xs font-semibold flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <input
                          type="text"
                          value={opt}
                          onChange={(e) => handlePollOptionChange(idx, e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              if (idx === pollOptions.length - 1 && pollOptions.length < 6) {
                                handleAddPollOption();
                              }
                            }
                          }}
                          placeholder={`Choice ${idx + 1}`}
                          aria-label={`Poll choice ${idx + 1}`}
                          className="flex-1 px-3.5 py-2 neu-input text-xs"
                          maxLength={100}
                        />
                        {pollOptions.length > 2 && (
                          <button
                            type="button"
                            onClick={() => handleRemovePollOption(idx)}
                            aria-label={`Remove choice ${idx + 1}`}
                            className="p-1.5 text-[var(--neu-muted)] hover:text-[var(--neu-danger)] transition-colors rounded-full"
                            title="Remove choice"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {pollOptions.length < 6 && (
                    <button
                      type="button"
                      onClick={handleAddPollOption}
                      className="inline-flex items-center gap-1.5 text-xs text-[var(--neu-accent)] hover:underline font-semibold pt-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add choice</span>
                    </button>
                  )}
                </div>
              )}

              {/* Action Buttons & Poll Attachment */}
              <div className="pt-3 flex items-center justify-between gap-2 border-t border-[var(--neu-border)]">
                <button
                  type="button"
                  onClick={() => setShowPollBuilder(!showPollBuilder)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-all ${
                    showPollBuilder
                      ? 'neu-active-item'
                      : 'button min-h-0 min-w-0'
                  }`}
                >
                  <BarChart2 className="w-3.5 h-3.5 text-[var(--neu-accent)]" />
                  <span>{showPollBuilder ? 'Poll Added' : 'Add Poll'}</span>
                  {hasPollFilled && <span className="text-[10px] text-[var(--neu-success)]">✓</span>}
                </button>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (onCancel) {
                        onCancel();
                      } else {
                        setIsExpanded(false);
                      }
                      setError(null);
                    }}
                    className="button min-h-0 min-w-0 px-4 py-2 text-xs"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={loading || (!showPollBuilder && (!title.trim() || !body.trim()))}
                    className="neu-btn-accent px-5 py-2 text-xs disabled:opacity-45"
                  >
                    <span>{loading ? 'Posting...' : 'Post Anonymously'}</span>
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
