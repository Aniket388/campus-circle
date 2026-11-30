import React, { useState, useEffect } from 'react';
import { Room, Post, RoomJoinRequest } from '../../types';
import { DiscussionCard } from '../feed/DiscussionCard';
import { PostComposer } from '../feed/PostComposer';
import { Avatar } from '../common/Avatar';
import {
  Users,
  Lock,
  CheckCircle,
  Clock,
  ArrowLeft,
  ShieldCheck,
  Check,
  X,
} from 'lucide-react';
import { api } from '../../lib/api';
import { getCategoryTheme } from '../../lib/theme';

interface RoomWorkspaceProps {
  slug: string;
  onBack: () => void;
  onOpenThread: (postId: string) => void;
  onReport: (id: string) => void;
  onBlockAuthor: (alias: string) => void;
}

export const RoomWorkspace: React.FC<RoomWorkspaceProps> = ({
  slug,
  onBack,
  onOpenThread,
  onReport,
  onBlockAuthor,
}) => {
  const [room, setRoom] = useState<Room | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [requests, setRequests] = useState<RoomJoinRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'discussions' | 'requests' | 'about'>('discussions');
  const [joining, setJoining] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const fetchRoomData = async () => {
    try {
      setLoading(true);
      const roomRes = await api.getRoom(slug);
      setRoom(roomRes.room);

      if (roomRes.room.access?.canViewContent) {
        const postsRes = await api.getPosts({ roomId: roomRes.room.id });
        setPosts(postsRes.posts);
      }

      if (roomRes.room.is_owner || roomRes.room.my_role === 'moderator') {
        const reqRes = await api.getRoomRequests(roomRes.room.id);
        setRequests(reqRes.requests);
      }
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRoomData();
  }, [slug]);

  const handleJoin = async () => {
    if (!room) return;
    setJoining(true);
    try {
      const res = await api.joinRoom(room.id);
      setMsg(res.message);
      await fetchRoomData();
    } catch (err: any) {
      setMsg(err.message);
    } finally {
      setJoining(false);
    }
  };

  const handleReviewRequest = async (requestId: string, action: 'approve' | 'reject') => {
    if (!room) return;
    try {
      await api.reviewRoomRequest(room.id, requestId, action);
      setMsg(action === 'approve' ? 'Member approved.' : 'Join request declined.');
      await fetchRoomData();
    } catch (err: any) {
      setMsg(err.message || 'Unable to process request');
    }
  };

  if (loading && !room) {
    return (
      <div className="py-24 text-center text-sm text-[var(--neu-muted)]">Loading student circle...</div>
    );
  }

  if (!room) {
    return (
      <div className="card p-10 text-center space-y-4">
        <p className="text-sm font-semibold text-[var(--neu-heading)]">Student circle not found.</p>
        <button type="button" onClick={onBack} className="button px-5 py-2 text-xs">
          Back to Circles
        </button>
      </div>
    );
  }

  const isOwnerOrMod = room.is_owner || room.my_role === 'moderator';
  const categoryTheme = getCategoryTheme(room.category);
  const ThemeIcon = categoryTheme.icon;

  return (
    <div className="space-y-6">
      {/* Back navigation button */}
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--neu-text)] hover:text-[var(--neu-accent)] transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to circles</span>
      </button>

      {/* Room Header Surface */}
      <div className="card p-6 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2.5 flex-wrap text-xs">
              <span
                className={`chip--sm ${categoryTheme.chipTint === 'pink' ? 'chip--pink' : ''}`}
                aria-hidden="true"
              >
                <ThemeIcon className={`w-4 h-4 ${categoryTheme.color}`} />
              </span>
              <span className={`font-semibold ${categoryTheme.color}`}>{room.category}</span>
              <span className="text-[var(--neu-muted)]" aria-hidden="true">
                ·
              </span>
              <span className="text-[var(--neu-text)] flex items-center gap-1 font-mono tabular-nums">
                <Users className="w-3.5 h-3.5 text-[var(--neu-accent)]" />
                {room.member_count} member{room.member_count === 1 ? '' : 's'}
              </span>
              <span className="text-[var(--neu-muted)]" aria-hidden="true">
                ·
              </span>
              <span className="text-xs text-[var(--neu-muted)]">
                {room.join_policy === 'open' ? 'Open Access' : 'Private · Approval Required'}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--neu-heading)] tracking-tight">
              {room.name}
            </h1>
          </div>

          <div className="shrink-0">
            {room.is_member ? (
              <span className="neu-inset-sm inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[var(--neu-success)]">
                <CheckCircle className="w-3.5 h-3.5" />
                <span>{room.is_owner ? 'Circle Owner' : 'Joined Member'}</span>
              </span>
            ) : room.pending_request ? (
              <span className="neu-inset-sm inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[var(--neu-accent-text)]">
                <Clock className="w-3.5 h-3.5" />
                <span>Request Pending</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={handleJoin}
                disabled={joining}
                className="neu-btn-accent px-5 py-2.5 text-xs disabled:opacity-50"
              >
                {room.join_policy === 'open' ? 'Join Circle' : 'Request to Join'}
              </button>
            )}
          </div>
        </div>

        <p className="text-sm text-[var(--neu-text)] leading-relaxed max-w-2xl">{room.description}</p>

        {msg && (
          <div className="neu-inset-sm p-3.5 text-[var(--neu-success)] text-xs font-medium flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{msg}</span>
          </div>
        )}

        {/* Tab Controls */}
        <div className="pt-4 border-t border-[var(--neu-border)] flex items-center justify-between overflow-x-auto no-scrollbar">
          <div
            className="neu-inset-sm p-1.5 inline-flex items-center gap-1 rounded-full text-xs"
            role="tablist"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'discussions'}
              onClick={() => setActiveTab('discussions')}
              className={`px-4 py-1.5 rounded-full transition-all font-semibold whitespace-nowrap ${
                activeTab === 'discussions'
                  ? 'neu-card-sm text-[var(--neu-accent)]'
                  : 'text-[var(--neu-text)] hover:text-[var(--neu-heading)]'
              }`}
            >
              Discussions ({posts.length})
            </button>

            {isOwnerOrMod && (
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'requests'}
                onClick={() => setActiveTab('requests')}
                className={`px-4 py-1.5 rounded-full transition-all font-semibold flex items-center gap-1.5 whitespace-nowrap ${
                  activeTab === 'requests'
                    ? 'neu-card-sm text-[var(--neu-accent)]'
                    : 'text-[var(--neu-text)] hover:text-[var(--neu-heading)]'
                }`}
              >
                <span>Join Requests</span>
                {requests.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#7B68EE] text-white tabular-nums">
                    {requests.length}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'about'}
              onClick={() => setActiveTab('about')}
              className={`px-4 py-1.5 rounded-full transition-all font-semibold whitespace-nowrap ${
                activeTab === 'about'
                  ? 'neu-card-sm text-[var(--neu-accent)]'
                  : 'text-[var(--neu-text)] hover:text-[var(--neu-heading)]'
              }`}
            >
              About & Rules
            </button>
          </div>
        </div>
      </div>

      {/* Main Tab Content */}
      {activeTab === 'discussions' && (
        <div className="space-y-5">
          {room.access?.canViewContent ? (
            <>
              {room.access?.canPost && (
                <PostComposer
                  presetRoomId={room.id}
                  presetCategory={room.category}
                  onPostCreated={fetchRoomData}
                />
              )}

              {posts.length === 0 ? (
                <div className="card p-10 text-center space-y-2">
                  <p className="text-sm font-semibold text-[var(--neu-heading)]">
                    No discussions in this circle yet.
                  </p>
                  <p className="text-xs text-[var(--neu-muted)]">
                    Start the conversation! Post questions, notes, or ideas for circle members.
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  {posts.map((post) => (
                    <DiscussionCard
                      key={post.id}
                      post={post}
                      onOpenThread={onOpenThread}
                      onReport={onReport}
                      onBlockAuthor={onBlockAuthor}
                      onDeletePost={fetchRoomData}
                    />
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="card p-10 sm:p-12 text-center space-y-4">
              <div className="chip chip--pink mx-auto">
                <Lock className="w-5 h-5 text-[var(--neu-rose)]" />
              </div>
              <div className="max-w-md mx-auto space-y-1.5">
                <h3 className="text-lg font-bold text-[var(--neu-heading)]">Private Student Circle</h3>
                <p className="text-xs sm:text-sm text-[var(--neu-text)] leading-relaxed">
                  Discussions, member activity, and shared resources in this circle are protected.
                  Request membership to view and participate.
                </p>
              </div>

              <div className="pt-2">
                {!room.pending_request ? (
                  <button
                    type="button"
                    onClick={handleJoin}
                    disabled={joining}
                    className="neu-btn-accent px-6 py-2.5 text-xs"
                  >
                    Request to Join Circle
                  </button>
                ) : (
                  <span className="neu-inset-sm inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[var(--neu-accent-text)]">
                    <Clock className="w-4 h-4" />
                    <span>Your join request is awaiting owner review</span>
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Join Requests Review Tab */}
      {activeTab === 'requests' && isOwnerOrMod && (
        <div className="card p-6 space-y-4">
          <div className="pb-3 border-b border-[var(--neu-border)]">
            <h3 className="font-bold text-sm text-[var(--neu-heading)]">
              Pending Membership Requests ({requests.length})
            </h3>
            <p className="text-xs text-[var(--neu-muted)] mt-0.5">
              Review student applicants before granting circle access
            </p>
          </div>

          {requests.length === 0 ? (
            <div className="py-12 text-center text-xs text-[var(--neu-muted)]">
              No pending join requests right now.
            </div>
          ) : (
            <div className="divide-y divide-[var(--neu-border)]">
              {requests.map((req) => (
                <div
                  key={req.id}
                  className="py-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <Avatar seed={req.applicant_avatar_seed || req.applicant_alias} size="sm" />
                    <div>
                      <p className="text-sm font-semibold text-[var(--neu-heading)]">{req.applicant_alias}</p>
                      <p className="text-xs font-mono text-[var(--neu-muted)]">
                        Applied {new Date(req.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleReviewRequest(req.id, 'approve')}
                      className="neu-btn-accent inline-flex items-center gap-1 px-4 py-1.5 text-xs"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReviewRequest(req.id, 'reject')}
                      className="neu-btn-danger inline-flex items-center gap-1 px-4 py-1.5 text-xs"
                    >
                      <X className="w-3.5 h-3.5" />
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* About Tab */}
      {activeTab === 'about' && (
        <div className="card p-6 space-y-4">
          <h3 className="font-bold text-base text-[var(--neu-heading)]">About this Circle</h3>
          <p className="text-sm text-[var(--neu-text)] leading-relaxed">{room.description}</p>
          <div className="inset p-4 space-y-2 text-xs text-[var(--neu-text)]">
            <p>
              <strong className="text-[var(--neu-heading)]">Owner:</strong> {room.owner_alias} (Verified NIET
              Student)
            </p>
            <p>
              <strong className="text-[var(--neu-heading)]">Category:</strong> {room.category}
            </p>
            <p>
              <strong className="text-[var(--neu-heading)]">Access Policy:</strong>{' '}
              <span className="capitalize">{room.join_policy}</span>
            </p>
            <p>
              <strong className="text-[var(--neu-heading)]">Safety:</strong> All member communications adhere
              to Campus Circle safety standards.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
