import React, { useState, useEffect, useRef } from 'react';
import { Post, PollData } from '../../types';
import { Avatar } from '../common/Avatar';
import { PollWidget } from './PollWidget';
import {
  ArrowBigUp,
  ArrowBigDown,
  MessageSquare,
  Bookmark,
  Share2,
  MoreHorizontal,
  ShieldAlert,
  UserX,
  Trash2,
  Users,
  BarChart2,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { getCategoryTheme } from '../../lib/theme';
import { playSoundEffect } from '../../lib/sound';

interface DiscussionCardProps {
  post: Post;
  onOpenThread: (postId: string) => void;
  onReport: (postId: string) => void;
  onBlockAuthor: (authorAlias: string) => void;
  onDeletePost?: (postId: string) => void;
}

export const DiscussionCard: React.FC<DiscussionCardProps> = ({
  post,
  onOpenThread,
  onReport,
  onBlockAuthor,
  onDeletePost,
}) => {
  const { currentUser, navigateTo } = useAuth();
  const [upvotes, setUpvotes] = useState(post.upvotes);
  const [downvotes, setDownvotes] = useState(post.downvotes);
  const [userVote, setUserVote] = useState(post.user_vote);
  const [isBookmarked, setIsBookmarked] = useState(post.is_bookmarked);
  const [poll, setPoll] = useState<PollData | null | undefined>(post.poll);
  const [showMenu, setShowMenu] = useState(false);
  const [copied, setCopied] = useState(false);
  const [voteAnim, setVoteAnim] = useState<'up' | 'down' | null>(null);
  const [bookmarkAnim, setBookmarkAnim] = useState(false);
  const [swipeOffset, setSwipeOffset] = useState(0);
  const [swipeHint, setSwipeHint] = useState<'upvote' | 'bookmark' | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setPoll(post.poll);
  }, [post.poll]);

  const categoryTheme = getCategoryTheme(post.category);

  const handleVote = async (targetValue: number) => {
    const newValue = userVote === targetValue ? 0 : targetValue;
    const oldVote = userVote;
    const oldUp = upvotes;
    const oldDown = downvotes;

    let newUp = upvotes;
    let newDown = downvotes;

    if (oldVote === 1) newUp--;
    if (oldVote === -1) newDown--;

    if (newValue === 1) newUp++;
    if (newValue === -1) newDown++;

    setUserVote(newValue);
    setUpvotes(newUp);
    setDownvotes(newDown);
    if (newValue === 1) {
      setVoteAnim('up');
      setTimeout(() => setVoteAnim(null), 260);
    } else if (newValue === -1) {
      setVoteAnim('down');
      setTimeout(() => setVoteAnim(null), 260);
    }

    try {
      const res = await api.votePost(post.id, newValue);
      setUpvotes(res.upvotes);
      setDownvotes(res.downvotes);
      setUserVote(res.user_vote);
    } catch {
      setUserVote(oldVote);
      setUpvotes(oldUp);
      setDownvotes(oldDown);
    }
  };

  const handleBookmark = async () => {
    const prev = isBookmarked;
    setIsBookmarked(!prev);
    setBookmarkAnim(true);
    setTimeout(() => setBookmarkAnim(false), 260);
    try {
      const res = await api.toggleBookmark(post.id);
      setIsBookmarked(res.bookmarked);
    } catch {
      setIsBookmarked(prev);
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchStartRef.current || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - touchStartRef.current.x;
    const dy = e.touches[0].clientY - touchStartRef.current.y;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 14) {
      const clamped = Math.max(-72, Math.min(72, dx * 0.65));
      setSwipeOffset(clamped);
      if (clamped > 42) setSwipeHint('upvote');
      else if (clamped < -42) setSwipeHint('bookmark');
      else setSwipeHint(null);
    }
  };

  const handleTouchEnd = () => {
    if (swipeHint === 'upvote') {
      playSoundEffect('swipe');
      handleVote(1);
    } else if (swipeHint === 'bookmark') {
      playSoundEffect('swipe');
      handleBookmark();
    }
    touchStartRef.current = null;
    setSwipeOffset(0);
    setSwipeHint(null);
  };

  const handleCopyLink = () => {
    navigator.clipboard?.writeText(window.location.origin + `/feed?post=${post.id}`);
    setCopied(true);
    setShowMenu(false);
    setTimeout(() => setCopied(false), 2000);
  };

  const isAuthor = currentUser?.alias === post.author.alias;
  const isMod = currentUser?.role === 'moderator' || currentUser?.role === 'admin';

  const formatDate = (dateStr: string) => {
    try {
      const date = new Date(dateStr);
      const diffHours = Math.round((Date.now() - date.getTime()) / (1000 * 60 * 60));
      if (diffHours < 1) return 'Just now';
      if (diffHours < 24) return `${diffHours}h ago`;
      const diffDays = Math.round(diffHours / 24);
      return `${diffDays}d ago`;
    } catch {
      return 'Recently';
    }
  };

  const netScore = upvotes - downvotes;

  return (
    <article
      className="card p-5 sm:p-6 group/card relative"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      style={
        swipeOffset !== 0
          ? { transform: `translateX(${swipeOffset}px)`, transition: 'none' }
          : undefined
      }
    >
      {swipeHint && (
        <div
          className={`pointer-events-none absolute top-3 ${
            swipeHint === 'upvote' ? 'left-4 text-[var(--neu-accent)]' : 'right-4 text-[var(--neu-accent)]'
          } text-[11px] font-semibold flex items-center gap-1`}
        >
          {swipeHint === 'upvote' ? (
            <>
              <ArrowBigUp className="w-3.5 h-3.5 fill-current" />
              <span>Upvote</span>
            </>
          ) : (
            <>
              <Bookmark className="w-3.5 h-3.5 fill-current" />
              <span>{isBookmarked ? 'Unsave' : 'Save'}</span>
            </>
          )}
        </div>
      )}

      {/* Top Author & Quiet Unboxed Metadata */}
      <div className="flex items-start justify-between gap-3 mb-3.5">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigateTo('profile', { alias: post.author.alias })}
            aria-label={`View profile of ${post.author.alias}`}
            className="hover:opacity-90 transition-opacity rounded-xl shrink-0"
          >
            <Avatar seed={post.author.avatar_seed || post.author.alias} avatarStyle={post.author.avatar_style} gender={(post.author as any).gender} size="sm" />
          </button>

          <div className="flex items-center gap-2 flex-wrap text-xs text-[var(--neu-muted)] min-w-0">
            <button
              type="button"
              onClick={() => navigateTo('profile', { alias: post.author.alias })}
              className="font-semibold text-[var(--neu-heading)] hover:text-[var(--neu-accent)] transition-colors"
            >
              {post.author.alias}
            </button>
            <span aria-hidden="true">·</span>
            <span>{formatDate(post.created_at)}</span>
            <span aria-hidden="true">·</span>

            <span className={`font-semibold ${categoryTheme.color}`}>
              {post.category}
            </span>

            {poll && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--neu-accent)]">
                  <BarChart2 className="w-3 h-3" />
                  Poll
                </span>
              </>
            )}

            {post.room && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => post.room && navigateTo('room_detail', { slug: post.room.slug })}
                  className="inline-flex items-center gap-1 font-medium text-[var(--neu-text)] hover:text-[var(--neu-accent)] transition-colors"
                >
                  <Users className="w-3 h-3" />
                  {post.room.name}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Options Menu */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setShowMenu(!showMenu)}
            className="neu-icon-btn w-8 h-8 flex items-center justify-center"
            aria-label="Post options"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>

          {showMenu && (
            <div className="absolute right-0 mt-2 w-44 neu-popover p-1.5 z-30 space-y-0.5">
              <button
                type="button"
                onClick={handleCopyLink}
                className="w-full text-left px-3 py-2 rounded-xl text-xs font-medium text-[var(--neu-text)] hover:text-[var(--neu-heading)] hover:bg-[var(--neu-hover)] flex items-center gap-2"
              >
                <Share2 className="w-3.5 h-3.5" />
                {copied ? 'Copied Link!' : 'Copy Link'}
              </button>

              {!isAuthor && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMenu(false);
                      onReport(post.id);
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs font-medium text-[var(--neu-danger)] hover:bg-[var(--neu-danger-bg)] flex items-center gap-2"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    Report Post
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowMenu(false);
                      onBlockAuthor(post.author.alias);
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs font-medium text-[var(--neu-text)] hover:text-[var(--neu-heading)] hover:bg-[var(--neu-hover)] flex items-center gap-2"
                  >
                    <UserX className="w-3.5 h-3.5" />
                    Block Author
                  </button>
                </>
              )}

              {(isAuthor || isMod) && onDeletePost && (
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    onDeletePost(post.id);
                  }}
                  className="w-full text-left px-3 py-2 rounded-xl text-xs font-medium text-[var(--neu-danger)] hover:bg-[var(--neu-danger-bg)] flex items-center gap-2 border-t border-[var(--neu-border)] mt-1 pt-2"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Post
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Post Content */}
      <button
        type="button"
        onClick={() => onOpenThread(post.id)}
        className="w-full text-left cursor-pointer group/title block rounded-xl"
      >
        <h3 className="text-base sm:text-lg font-semibold text-[var(--neu-heading)] group-hover/title:text-[var(--neu-accent)] transition-colors line-clamp-2 leading-snug tracking-tight">
          {post.title}
        </h3>
        <p className="mt-2 text-sm text-[var(--neu-text)] font-normal whitespace-pre-line leading-relaxed line-clamp-4">
          {post.body}
        </p>
      </button>

      {/* Interactive Poll */}
      {poll && (
        <PollWidget
          poll={poll}
          postId={post.id}
          onPollUpdated={(updated) => setPoll(updated)}
        />
      )}

      {/* Bottom Action Bar */}
      <div className="mt-5 pt-4 border-t border-[var(--neu-border)] flex items-center justify-between text-xs text-[var(--neu-text)]">

        {/* Voting & Discussion Thread Links */}
        <div className="flex items-center gap-3">

          {/* Tactile Debossed Vote Rocker */}
          <div className="neu-inset-sm p-1 flex items-center gap-0.5 rounded-full">
            <button
              type="button"
              data-sound={userVote === 1 ? 'downvote' : 'upvote'}
              onClick={() => handleVote(1)}
              className={`neu-pressable p-1.5 rounded-full ${
                userVote === 1
                  ? 'bg-[var(--neu-base)] text-[var(--neu-accent)] shadow-[-2px_-2px_5px_var(--neu-light),2px_2px_5px_var(--neu-dark)]'
                  : 'text-[var(--neu-text)] hover:text-[var(--neu-accent)]'
              }`}
              aria-label="Upvote"
              title="Upvote discussion"
            >
              <ArrowBigUp
                className={`w-4 h-4 ${userVote === 1 ? 'fill-current' : ''} ${
                  voteAnim === 'up' ? 'animate-neu-up' : ''
                }`}
              />
            </button>
            <span
              className={`px-2 font-mono font-semibold text-xs min-w-[26px] text-center tabular-nums inline-block ${
                voteAnim ? 'animate-neu-bounce' : ''
              } ${
                userVote === 1 ? 'text-[var(--neu-accent)]' : userVote === -1 ? 'text-[var(--neu-danger)]' : 'text-[var(--neu-heading)]'
              }`}
            >
              {netScore}
            </span>
            <button
              type="button"
              data-sound="downvote"
              onClick={() => handleVote(-1)}
              className={`neu-pressable p-1.5 rounded-full ${
                userVote === -1
                  ? 'bg-[var(--neu-base)] text-[var(--neu-danger)] shadow-[-2px_-2px_5px_var(--neu-light),2px_2px_5px_var(--neu-dark)]'
                  : 'text-[var(--neu-text)] hover:text-[var(--neu-danger)]'
              }`}
              aria-label="Downvote"
              title="Downvote discussion"
            >
              <ArrowBigDown
                className={`w-4 h-4 ${userVote === -1 ? 'fill-current' : ''} ${
                  voteAnim === 'down' ? 'animate-neu-down' : ''
                }`}
              />
            </button>
          </div>

          {/* Comment Count / Open Thread Button */}
          <button
            type="button"
            onClick={() => onOpenThread(post.id)}
            className="button min-h-0 min-w-0 py-2 px-3.5 text-xs flex items-center gap-1.5"
          >
            <MessageSquare className="w-3.5 h-3.5 text-[var(--neu-accent)]" />
            <span className="font-mono tabular-nums">{post.comment_count}</span>
            <span className="hidden sm:inline text-[var(--neu-text)] font-medium">Comments</span>
          </button>

        </div>

        {/* Right action: Bookmark */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-sound={isBookmarked ? 'downvote' : 'upvote'}
            onClick={handleBookmark}
            className={`w-9 h-9 rounded-full flex items-center justify-center neu-pressable ${
              isBookmarked
                ? 'neu-active-item'
                : 'neu-icon-btn'
            }`}
            aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark post'}
            title={isBookmarked ? 'Saved to bookmarks' : 'Save post'}
          >
            <Bookmark
              className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''} ${
                bookmarkAnim ? 'animate-neu-bounce' : ''
              }`}
            />
          </button>
        </div>

      </div>

    </article>
  );
};
