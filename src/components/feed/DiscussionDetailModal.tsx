import React, { useState, useEffect } from 'react';
import { Post, Comment } from '../../types';
import { Avatar } from '../common/Avatar';
import { PollWidget } from './PollWidget';
import {
  X,
  ArrowBigUp,
  ArrowBigDown,
  MessageSquare,
  ShieldAlert,
  CornerDownRight,
  Lock,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { getCategoryTheme } from '../../lib/theme';

interface DiscussionDetailModalProps {
  postId: string;
  onClose: () => void;
  onReport: (id: string, type: 'post' | 'comment') => void;
}

export const DiscussionDetailModal: React.FC<DiscussionDetailModalProps> = ({
  postId,
  onClose,
  onReport,
}) => {
  const { navigateTo } = useAuth();
  const [post, setPost] = useState<Post | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [commentText, setCommentText] = useState('');
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchPost = async () => {
    try {
      setLoading(true);
      const res = await api.getPost(postId);
      setPost(res.post);
      setComments(res.post.comments || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load discussion thread');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPost();
  }, [postId]);

  const handleVote = async (value: number) => {
    if (!post) return;
    try {
      const res = await api.votePost(post.id, value);
      setPost({
        ...post,
        upvotes: res.upvotes,
        downvotes: res.downvotes,
        user_vote: res.user_vote,
      });
    } catch (err) {
      console.error(err);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;

    setSubmitting(true);
    try {
      await api.addComment(postId, commentText.trim(), replyingToId || undefined);
      setCommentText('');
      setReplyingToId(null);
      await fetchPost();
    } catch (err: any) {
      alert(err.message || 'Failed to post comment');
    } finally {
      setSubmitting(false);
    }
  };

  if (!postId) return null;

  const categoryTheme = getCategoryTheme(post?.category);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[var(--neu-backdrop)] backdrop-blur-sm flex items-center justify-center p-4">
      <div
        className="neu-modal w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label="Discussion Thread"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--neu-border)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 text-xs">
            <span className={`font-semibold ${categoryTheme.color}`}>
              {post?.category || 'Discussion'}
            </span>
            {post?.room && (
              <span className="text-[var(--neu-muted)]">
                in <strong className="text-[var(--neu-heading)]">{post.room.name}</strong>
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="neu-icon-btn w-9 h-9 flex items-center justify-center"
            aria-label="Close discussion modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading ? (
            <div className="py-16 text-center text-sm text-[var(--neu-muted)]">
              Loading discussion...
            </div>
          ) : error || !post ? (
            <div className="p-4 rounded-2xl bg-[var(--neu-danger-bg)] text-[var(--neu-danger-strong)] text-xs font-medium">
              {error || 'Post could not be loaded.'}
            </div>
          ) : (
            <>
              {/* Post Details */}
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        navigateTo('profile', { alias: post.author.alias });
                      }}
                      aria-label={`View profile of ${post.author.alias}`}
                      className="rounded-2xl"
                    >
                      <Avatar seed={post.author.avatar_seed || post.author.alias} avatarStyle={post.author.avatar_style} gender={(post.author as any).gender} size="md" />
                    </button>
                    <div>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          navigateTo('profile', { alias: post.author.alias });
                        }}
                        className="font-semibold text-sm text-[var(--neu-heading)] hover:text-[var(--neu-accent)] transition-colors"
                      >
                        {post.author.alias}
                      </button>
                      <p className="text-xs text-[var(--neu-muted)] flex items-center gap-1.5">
                        <Lock className="w-3 h-3 text-[var(--neu-success)]" />
                        <span>Verified NIET Student · {new Date(post.created_at).toLocaleDateString()}</span>
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onReport(post.id, 'post')}
                    className="neu-btn-danger px-3.5 py-1.5 text-xs flex items-center gap-1.5"
                    aria-label="Report post"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Report</span>
                  </button>
                </div>

                <h2 className="text-xl sm:text-2xl font-bold text-[var(--neu-heading)] leading-snug tracking-tight">
                  {post.title}
                </h2>

                <div className="text-sm text-[var(--neu-text)] font-normal whitespace-pre-line leading-relaxed">
                  {post.body}
                </div>

                {/* Poll Widget */}
                {post.poll && (
                  <PollWidget
                    poll={post.poll}
                    postId={post.id}
                    onPollUpdated={(updatedPoll) => {
                      setPost((prev) => (prev ? { ...prev, poll: updatedPoll } : prev));
                    }}
                  />
                )}

                {/* Post Footer Vote / Stats */}
                <div className="flex items-center justify-between pt-4 border-t border-[var(--neu-border)]">
                  <div className="neu-inset-sm p-1 flex items-center gap-0.5 rounded-full">
                    <button
                      type="button"
                      onClick={() => handleVote(post.user_vote === 1 ? 0 : 1)}
                      className={`p-1.5 rounded-full transition-all ${
                        post.user_vote === 1
                          ? 'bg-[var(--neu-base)] text-[var(--neu-accent)] shadow-[-2px_-2px_5px_var(--neu-light),2px_2px_5px_var(--neu-dark)]'
                          : 'text-[var(--neu-text)] hover:text-[var(--neu-accent)]'
                      }`}
                      aria-label="Upvote"
                    >
                      <ArrowBigUp className={`w-4 h-4 ${post.user_vote === 1 ? 'fill-current' : ''}`} />
                    </button>
                    <span
                      className={`px-2 font-mono font-semibold text-xs min-w-[26px] text-center tabular-nums ${
                        post.user_vote === 1 ? 'text-[var(--neu-accent)]' : post.user_vote === -1 ? 'text-[var(--neu-danger)]' : 'text-[var(--neu-heading)]'
                      }`}
                    >
                      {post.upvotes - post.downvotes}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleVote(post.user_vote === -1 ? 0 : -1)}
                      className={`p-1.5 rounded-full transition-all ${
                        post.user_vote === -1
                          ? 'bg-[var(--neu-base)] text-[var(--neu-danger)] shadow-[-2px_-2px_5px_var(--neu-light),2px_2px_5px_var(--neu-dark)]'
                          : 'text-[var(--neu-text)] hover:text-[var(--neu-danger)]'
                      }`}
                      aria-label="Downvote"
                    >
                      <ArrowBigDown className={`w-4 h-4 ${post.user_vote === -1 ? 'fill-current' : ''}`} />
                    </button>
                  </div>

                  <span className="text-xs font-mono text-[var(--neu-muted)] tabular-nums">
                    {comments.length} comment{comments.length === 1 ? '' : 's'}
                  </span>
                </div>
              </div>

              {/* Comments Section */}
              <div className="space-y-4 pt-4 border-t border-[var(--neu-border)]">
                <h4 className="text-sm font-semibold text-[var(--neu-heading)] flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[var(--neu-accent)]" />
                  <span>Discussion & Replies</span>
                </h4>

                {/* Comment Composer */}
                <form onSubmit={handleAddComment} className="space-y-2.5">
                  {replyingToId && (
                    <div className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-[var(--neu-blue)]/50 text-xs text-[var(--neu-heading)]">
                      <span className="flex items-center gap-1.5 font-semibold">
                        <CornerDownRight className="w-3.5 h-3.5 text-[var(--neu-accent)]" />
                        Replying to comment
                      </span>
                      <button
                        type="button"
                        onClick={() => setReplyingToId(null)}
                        className="text-xs text-[var(--neu-text)] hover:text-[var(--neu-heading)] font-medium"
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  <div className="flex gap-2.5">
                    <input
                      type="text"
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder={replyingToId ? 'Write a reply...' : 'Add your comment anonymously...'}
                      aria-label="Comment input"
                      className="flex-1 px-4 py-2.5 neu-input text-xs sm:text-sm"
                    />
                    <button
                      type="submit"
                      disabled={submitting || !commentText.trim()}
                      className="neu-btn-accent px-5 py-2.5 text-xs disabled:opacity-45"
                    >
                      Reply
                    </button>
                  </div>
                </form>

                {/* Comments List */}
                <div className="space-y-3 pt-2">
                  {comments.length === 0 ? (
                    <div className="inset p-8 text-center">
                      <p className="text-xs text-[var(--neu-muted)]">
                        No comments yet. Be the first verified NIET student to reply.
                      </p>
                    </div>
                  ) : (
                    comments.map((comment) => (
                      <div
                        key={comment.id}
                        className={`inset p-4 space-y-2 ${
                          comment.parent_id ? 'ml-6' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                navigateTo('profile', { alias: comment.author.alias });
                              }}
                              aria-label={`View profile of ${comment.author.alias}`}
                              className="rounded-lg"
                            >
                              <Avatar seed={comment.author.avatar_seed || comment.author.alias} avatarStyle={(comment.author as any).avatar_style} gender={(comment.author as any).gender} size="xs" />
                            </button>
                            <span className="font-semibold text-[var(--neu-heading)]">
                              {comment.author.alias}
                            </span>
                            <span className="text-[var(--neu-muted)]" aria-hidden="true">·</span>
                            <span className="text-[var(--neu-muted)] font-mono text-[11px] tabular-nums">
                              {new Date(comment.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setReplyingToId(comment.id)}
                              className="text-xs text-[var(--neu-accent)] hover:underline font-semibold"
                            >
                              Reply
                            </button>
                            <button
                              type="button"
                              onClick={() => onReport(comment.id, 'comment')}
                              className="text-[var(--neu-muted)] hover:text-[var(--neu-danger)] p-1 rounded-full"
                              aria-label={`Report comment by ${comment.author.alias}`}
                              title="Report comment"
                            >
                              <ShieldAlert className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <p className="text-xs sm:text-sm text-[var(--neu-text)] font-normal leading-relaxed">
                          {comment.body}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          )}
        </div>

      </div>
    </div>
  );
};
