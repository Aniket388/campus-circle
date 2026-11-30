import React, { useState, useEffect } from 'react';
import { PollData } from '../../types';
import { Check, Lock, Loader2, RotateCcw, Sparkles } from 'lucide-react';
import { api } from '../../lib/api';
import { calculatePollBreakdown, applyPollVote } from '../../lib/logic';

interface PollWidgetProps {
  poll: PollData;
  postId: string;
  onPollUpdated?: (updatedPoll: PollData) => void;
}

export const PollWidget: React.FC<PollWidgetProps> = ({ poll, postId, onPollUpdated }) => {
  const [votedOptionId, setVotedOptionId] = useState<string | null>(poll.userVotedOptionId || null);
  const [options, setOptions] = useState(poll.options);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isChangingVote, setIsChangingVote] = useState(false);

  useEffect(() => {
    setVotedOptionId(poll.userVotedOptionId || null);
    setOptions(poll.options);
  }, [poll]);

  const { options: breakdown, totalVotes } = calculatePollBreakdown(options);

  const handleVote = async (optionId: string) => {
    if (isSubmitting) return;
    if (votedOptionId === optionId && !isChangingVote) return;

    setError(null);
    const prevVoted = votedOptionId;
    const prevOptions = options;

    const optimistic = applyPollVote(options, optionId, prevVoted);
    setVotedOptionId(optimistic.userVotedOptionId);
    setOptions(optimistic.options);
    setIsChangingVote(false);
    setIsSubmitting(true);

    try {
      const res = await api.votePoll(postId, optionId);
      if (res?.poll) {
        setVotedOptionId(res.poll.userVotedOptionId || optionId);
        setOptions(res.poll.options);
        onPollUpdated?.(res.poll);
      }
    } catch (err: any) {
      setVotedOptionId(prevVoted);
      setOptions(prevOptions);
      setError(err.message || 'Failed to submit vote. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const hasVoted = Boolean(votedOptionId);
  const showResults = hasVoted && !isChangingVote;

  return (
    <div
      className="mt-4 inset p-4 sm:p-5 space-y-3.5 transition-all"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Poll Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <h4 className="font-semibold text-xs sm:text-sm text-[var(--neu-heading)] leading-snug">
            {poll.question}
          </h4>
          <p className="text-[11px] text-[var(--neu-muted)] flex items-center gap-1.5 flex-wrap">
            <span className="inline-flex items-center gap-1">
              <Lock className="w-3 h-3 text-[var(--neu-accent)]" />
              <span>Anonymous Poll</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-[var(--neu-success)] font-medium">1 Student, 1 Vote</span>
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="text-xs font-mono text-[var(--neu-text)] font-semibold tabular-nums">
            {totalVotes} {totalVotes === 1 ? 'vote' : 'votes'}
          </span>
          {showResults && !isSubmitting && (
            <button
              type="button"
              onClick={() => setIsChangingVote(true)}
              className="text-xs font-semibold text-[var(--neu-accent)] hover:underline flex items-center gap-1 transition-colors"
              title="Change your vote"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Change</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-2.5 rounded-xl bg-[var(--neu-danger-bg)] text-[var(--neu-danger-strong)] text-xs font-medium">
          {error}
        </div>
      )}

      {/* Options List with Neumorphic .progress / .progress__fill */}
      <div className="space-y-2.5">
        {breakdown.map((option) => {
          const isSelected = votedOptionId === option.id;

          return (
            <button
              key={option.id}
              type="button"
              data-sound="upvote"
              onClick={() => handleVote(option.id)}
              disabled={isSubmitting || (showResults && !isChangingVote)}
              className={`w-full text-left p-3.5 rounded-2xl transition-all space-y-2 ${
                isSelected
                  ? 'bg-[var(--neu-base)] shadow-[inset_-3px_-3px_8px_var(--neu-light),inset_3px_3px_8px_var(--neu-dark)]'
                  : 'bg-[var(--neu-base)] shadow-[-4px_-4px_10px_var(--neu-light),4px_4px_10px_var(--neu-dark)] hover:text-[var(--neu-accent)] neu-pressable'
              } ${isSubmitting ? 'cursor-wait opacity-80' : showResults ? 'cursor-default' : 'cursor-pointer'}`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  {isSelected ? (
                    <span className="w-5 h-5 rounded-full bg-[#7B68EE] text-white flex items-center justify-center shrink-0 animate-neu-bounce">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                  ) : (
                    <span className="w-5 h-5 rounded-full neu-inset-sm shrink-0" />
                  )}

                  <span className={`truncate text-xs sm:text-sm ${isSelected ? 'text-[var(--neu-heading)] font-semibold' : 'text-[var(--neu-text)] font-medium'}`}>
                    {option.text}
                  </span>

                  {isSelected && showResults && (
                    <span className="text-[11px] font-semibold text-[var(--neu-accent)] shrink-0">
                      · Your vote
                    </span>
                  )}
                </div>

                {showResults && (
                  <div className="flex items-center gap-1.5 text-right shrink-0 font-mono tabular-nums">
                    <span className={`font-semibold text-xs ${isSelected ? 'text-[var(--neu-accent)]' : 'text-[var(--neu-heading)]'}`}>
                      {option.percentage}%
                    </span>
                    <span className="text-[11px] text-[var(--neu-muted)]">
                      ({option.votes})
                    </span>
                  </div>
                )}
              </div>

              {/* Recessed Neumorphic Progress Track */}
              {showResults && (
                <div className="progress w-full">
                  <div
                    className="progress__fill"
                    style={{
                      width: `${Math.max(option.percentage, 3)}%`,
                      opacity: isSelected ? 1 : 0.45,
                    }}
                  />
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Footer hint */}
      <div className="flex items-center justify-between text-[11px] text-[var(--neu-muted)] pt-0.5">
        {!hasVoted || isChangingVote ? (
          <span className="flex items-center gap-1.5 text-[var(--neu-accent)] font-medium">
            {isSubmitting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Recording vote...</span>
              </>
            ) : isChangingVote ? (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>Select an option to update your vote</span>
              </>
            ) : (
              <span>Select an option to cast your anonymous vote</span>
            )}
          </span>
        ) : (
          <span>Verified NIET student poll</span>
        )}

        {isChangingVote && (
          <button
            type="button"
            onClick={() => setIsChangingVote(false)}
            className="text-xs text-[var(--neu-text)] hover:text-[var(--neu-heading)] font-medium transition-colors"
          >
            Cancel
          </button>
        )}
      </div>
    </div>
  );
};
