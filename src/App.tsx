import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { TopBar } from './components/navigation/TopBar';
import { Sidebar } from './components/navigation/Sidebar';
import { MobileNav } from './components/navigation/MobileNav';
import { RightSidebar } from './components/feed/RightSidebar';
import { PostComposer } from './components/feed/PostComposer';
import { DiscussionCard } from './components/feed/DiscussionCard';
import { DiscussionDetailModal } from './components/feed/DiscussionDetailModal';
import { RoomCard } from './components/rooms/RoomCard';
import { CreateRoomModal } from './components/rooms/CreateRoomModal';
import { RoomWorkspace } from './components/rooms/RoomWorkspace';
import { ProfileView } from './components/profile/ProfileView';
import { ConversationInbox } from './components/messages/ConversationInbox';
import { ChatRequestsView } from './components/messages/ChatRequestsView';
import { ModerationDashboard } from './components/admin/ModerationDashboard';
import { RulesPage } from './components/legal/RulesPage';
import { PrivacyPage } from './components/legal/PrivacyPage';
import { SettingsPage } from './components/settings/SettingsPage';
import { LandingPage } from './components/landing/LandingPage';
import { AuthModal } from './components/auth/AuthModal';
import { ReportModal } from './components/modals/ReportModal';
import { BlockModal } from './components/modals/BlockModal';
import { AppLogo } from './components/common/AppLogo';
import { Post, Room } from './types';
import { api } from './lib/api';
import { supabase } from './lib/supabase';
import { CATEGORIES, getCategoryTheme } from './lib/theme';
import {
  PlusCircle,
  Sparkles,
  Flame,
  Clock,
  KeyRound,
  Layers,
  X,
} from 'lucide-react';

const MainAppContent: React.FC = () => {
  const {
    currentUser,
    loading: authLoading,
    activeView,
    viewParams,
    navigateTo,
    postModalId,
    openPostModal,
    closePostModal,
  } = useAuth();

  // Feed State
  const [posts, setPosts] = useState<Post[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [feedTab, setFeedTab] = useState<'for-you' | 'latest' | 'trending'>('for-you');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [onlineCount, setOnlineCount] = useState<number>(1);

  // Rooms Discovery State
  const [roomsTab, setRoomsTab] = useState<'all' | 'my-rooms'>('all');
  const [roomsCategory] = useState<string>('All');

  // Modals
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signup');
  const [showCreatePostModal, setShowCreatePostModal] = useState(false);
  const [showCreateRoomModal, setShowCreateRoomModal] = useState(false);
  const [reportTarget, setReportTarget] = useState<{ id: string; type: any } | null>(null);
  const [blockTargetAlias, setBlockTargetAlias] = useState<string | null>(null);

  // Fetch Feed posts
  const fetchPosts = async () => {
    try {
      setLoadingPosts(true);
      const res = await api.getPosts({
        tab: feedTab,
        category: selectedCategory !== 'All' ? selectedCategory : undefined,
        search: searchTerm.trim() || undefined,
      });
      setPosts(res.posts);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingPosts(false);
    }
  };

  // Fetch Rooms
  const fetchRooms = async () => {
    try {
      setLoadingRooms(true);
      const res = await api.getRooms({
        tab: roomsTab,
        category: roomsCategory !== 'All' ? roomsCategory : undefined,
      });
      setRooms(res.rooms);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    if (!currentUser) return;
    if (activeView === 'feed') {
      fetchPosts();
    } else if (activeView === 'rooms') {
      fetchRooms();
    }
  }, [currentUser, activeView, feedTab, selectedCategory, searchTerm, roomsTab, roomsCategory]);

  useEffect(() => {
    if (!currentUser) {
      setPosts([]);
      setRooms([]);
      return;
    }
    api.getRooms().then((res) => setRooms(res.rooms)).catch(() => {});
  }, [currentUser]);
  // Real-time online student counter via Supabase Presence
  useEffect(() => {
    if (!currentUser || !supabase) return;

    const channel = supabase.channel('campus-circle-online', {
      config: {
        presence: {
          key: currentUser.alias || 'student',
        },
      },
    });

    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState();
        setOnlineCount(Math.max(1, Object.keys(state).length));
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({
            alias: currentUser.alias,
            online_at: new Date().toISOString(),
          });
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUser]);
  const handleJoinRoom = async (roomId: string) => {
    try {
      const res = await api.joinRoom(roomId);
      fetchRooms();
      if (res.message) {
        console.info(res.message);
      }
    } catch (err: any) {
      console.error(err.message || 'Failed to join group');
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[var(--neu-base)] flex items-center justify-center">
        <div className="card p-6 text-center space-y-2">
          <p className="text-sm font-semibold text-[var(--neu-heading)]">Loading Campus Circle...</p>
          <p className="text-xs text-[var(--neu-muted)]">Verifying your private NIET session</p>
        </div>
      </div>
    );
  }

  // Closed private app: unauthenticated students see LandingPage and must sign in or verify @niet.co.in
  if (!currentUser || activeView === 'landing' || showAuthModal) {
    return (
      <>
        <LandingPage
          onOpenAuth={(m) => {
            setAuthMode(m);
            setShowAuthModal(true);
          }}
          onExploreHowItWorks={() => {
            if (currentUser) {
              navigateTo('rules');
            } else {
              setAuthMode('signup');
              setShowAuthModal(true);
            }
          }}
          onSelectChannel={(cat) => {
            setSelectedCategory(cat);
            if (currentUser) {
              navigateTo('feed');
            } else {
              setAuthMode('signup');
              setShowAuthModal(true);
            }
          }}
        />
        {showAuthModal && (
          <AuthModal
            initialMode={authMode}
            onClose={() => setShowAuthModal(false)}
            onSuccess={() => {
              setShowAuthModal(false);
              navigateTo('feed');
            }}
          />
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--neu-base)] text-[var(--neu-text)] flex flex-col antialiased selection:bg-[#7B68EE]/20 selection:text-[var(--neu-heading)] scroll-smooth">

      {/* Top Global Navigation Bar */}
      <TopBar
        onOpenCreatePost={() => setShowCreatePostModal(true)}
        onOpenAuth={() => {
          setAuthMode('signup');
          setShowAuthModal(true);
        }}
        searchTerm={searchTerm}
        onSearchChange={(val) => {
          setSearchTerm(val);
          if (activeView !== 'feed') navigateTo('feed');
        }}
      />

      {/* Main Responsive Grid Container */}
      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-7 pb-28 lg:pb-10 flex justify-center gap-8">

        {/* Left Sidebar (Desktop Navigation & 12 Channels) */}
        <Sidebar
          currentCategory={selectedCategory}
          onSelectCategory={(cat) => {
            setSelectedCategory(cat);
            if (activeView !== 'feed') navigateTo('feed');
          }}
          onOpenCreateRoom={() => setShowCreateRoomModal(true)}
          onOpenReportModal={() => setReportTarget({ id: 'campus', type: 'user' })}
        />

        {/* Central Content Area */}
        <section
          className={`flex-1 min-w-0 space-y-6 ${
            activeView === 'messages' || activeView === 'messages_requests' || activeView === 'admin_moderation'
              ? 'max-w-4xl'
              : 'max-w-2xl'
          }`}
        >

          {/* VIEW: MAIN CAMPUS FEED (Decluttered, Post-First Hierarchy) */}
          {activeView === 'feed' && (
            <>
              {/* Clean Feed Header Card */}
              <div className="card p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h1 className="text-xl sm:text-2xl font-bold text-[var(--neu-heading)] tracking-tight">
                        Campus Feed
                      </h1>
                      <span className="neu-inset-sm px-2.5 py-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--neu-heading)]">
                        <span className="w-2 h-2 rounded-full bg-[var(--neu-success)] animate-pulse" />
                        <span>{onlineCount} online</span>
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-[var(--neu-text)] mt-1">
                      Verified NIET discussions and anonymous polls across {CATEGORIES.length} channels.
                    </p>
                  </div>

                  {/* Debossed Segmented Feed Switcher */}
                  <div className="neu-inset-sm p-1 inline-flex items-center gap-1 self-start sm:self-auto shrink-0">
                    <button
                      type="button"
                      onClick={() => setFeedTab('for-you')}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-all ${
                        feedTab === 'for-you'
                          ? 'bg-[var(--neu-base)] text-[var(--neu-accent)] shadow-[-3px_-3px_8px_var(--neu-light),3px_3px_8px_var(--neu-dark)]'
                          : 'text-[var(--neu-text)] hover:text-[var(--neu-heading)]'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>For You</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setFeedTab('latest')}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-all ${
                        feedTab === 'latest'
                          ? 'bg-[var(--neu-base)] text-[var(--neu-accent)] shadow-[-3px_-3px_8px_var(--neu-light),3px_3px_8px_var(--neu-dark)]'
                          : 'text-[var(--neu-text)] hover:text-[var(--neu-heading)]'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>Latest</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setFeedTab('trending')}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-all ${
                        feedTab === 'trending'
                          ? 'bg-[var(--neu-base)] text-[var(--neu-accent)] shadow-[-3px_-3px_8px_var(--neu-light),3px_3px_8px_var(--neu-dark)]'
                          : 'text-[var(--neu-text)] hover:text-[var(--neu-heading)]'
                      }`}
                    >
                      <Flame className="w-3.5 h-3.5 shrink-0" />
                      <span>Trending</span>
                    </button>
                  </div>
                </div>

                {/* Active Channel Indicator + Subtle Quick Actions Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--neu-border)] text-xs">
                  <div className="flex items-center gap-2 text-[var(--neu-text)]">
                    {selectedCategory !== 'All' ? (
                      <>
                        <span>Channel:</span>
                        <span className="font-semibold text-[var(--neu-accent)]">{selectedCategory}</span>
                        <button
                          type="button"
                          onClick={() => setSelectedCategory('All')}
                          className="inline-flex items-center gap-1 text-[var(--neu-text)] hover:text-[var(--neu-heading)] underline ml-1"
                        >
                          <X className="w-3 h-3" />
                          <span>Clear</span>
                        </button>
                      </>
                    ) : (
                      <span>Showing all {CATEGORIES.length} NIET channels</span>
                    )}
                  </div>

                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => navigateTo('landing')}
                      className="inline-flex items-center gap-1.5 font-medium text-[var(--neu-text)] hover:text-[var(--neu-accent)] transition-colors whitespace-nowrap"
                    >
                      <Layers className="w-3.5 h-3.5 text-[var(--neu-accent)]" />
                      <span>Architecture Guide</span>
                    </button>
                  </div>
                </div>

                {/* Mobile & Tablet Single-Row Scrollable Channel Filter Rail (Desktop uses Left Sidebar) */}
                <div className="lg:hidden flex items-center gap-2 overflow-x-auto no-scrollbar pt-1 pb-1 -mx-1 px-1">
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('All')}
                    className={`px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
                      selectedCategory === 'All'
                        ? 'neu-active-item'
                        : 'bg-[var(--neu-base)] text-[var(--neu-text)] shadow-[-3px_-3px_8px_var(--neu-light),3px_3px_8px_var(--neu-dark)]'
                    }`}
                  >
                    All ({CATEGORIES.length})
                  </button>
                  {CATEGORIES.map((label) => {
                    const isSelected = selectedCategory === label;
                    const theme = getCategoryTheme(label);
                    const ThemeIcon = theme.icon;
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() => setSelectedCategory(label)}
                        className={`px-3.5 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                          isSelected
                            ? 'neu-active-item'
                            : 'bg-[var(--neu-base)] text-[var(--neu-text)] shadow-[-3px_-3px_8px_var(--neu-light),3px_3px_8px_var(--neu-dark)]'
                        }`}
                      >
                        <ThemeIcon className={`w-3.5 h-3.5 ${isSelected ? 'text-[var(--neu-accent)]' : theme.color}`} />
                        <span>{theme.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* In-feed Post Composer Card */}
              <PostComposer
                presetCategory={selectedCategory !== 'All' ? selectedCategory : 'General'}
                onPostCreated={fetchPosts}
              />

              {/* Posts Feed List */}
              {loadingPosts ? (
                <div className="card p-12 text-center text-sm text-[var(--neu-text)]">
                  Loading discussions...
                </div>
              ) : posts.length === 0 ? (
                <div className="card p-10 text-center space-y-4">
                  <div className="flex justify-center">
                    <AppLogo size="lg" />
                  </div>
                  <h3 className="text-lg font-semibold text-[var(--neu-heading)]">
                    Your campus conversation starts here
                  </h3>
                  <p className="text-sm text-[var(--neu-text)] max-w-sm mx-auto leading-relaxed">
                    Ask a question, share an idea, or start a constructive debate with fellow NIET students.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowCreatePostModal(true)}
                    className="neu-btn-accent px-6 py-2.5 text-xs"
                  >
                    Create Your First Post
                  </button>
                </div>
              ) : (
                <div className="space-y-6">
                  {posts.map((post) => (
                    <DiscussionCard
                      key={post.id}
                      post={post}
                      onOpenThread={openPostModal}
                      onReport={(postId) => setReportTarget({ id: postId, type: 'post' })}
                      onBlockAuthor={(alias) => setBlockTargetAlias(alias)}
                      onDeletePost={fetchPosts}
                    />
                  ))}
                </div>
              )}
            </>
          )}

          {/* VIEW: ROOMS DISCOVERY */}
          {activeView === 'rooms' && (
            <div className="space-y-6">
              <div className="card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl sm:text-2xl font-bold text-[var(--neu-heading)] tracking-tight">
                    Find Your Circle
                  </h1>
                  <p className="text-xs sm:text-sm text-[var(--neu-text)] mt-1">
                    Student-created communities for NIET projects, exam prep, and shared interests.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowCreateRoomModal(true)}
                  className="neu-btn-accent px-5 py-2.5 text-xs flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>Create Circle</span>
                </button>
              </div>

              {/* Rooms Filters */}
              <div className="neu-inset-sm p-1 inline-flex items-center gap-1 text-xs">
                <button
                  type="button"
                  onClick={() => setRoomsTab('all')}
                  className={`px-4 py-2 rounded-xl font-semibold transition-all ${
                    roomsTab === 'all'
                      ? 'bg-[var(--neu-base)] text-[var(--neu-accent)] shadow-[-3px_-3px_8px_var(--neu-light),3px_3px_8px_var(--neu-dark)]'
                      : 'text-[var(--neu-text)] hover:text-[var(--neu-heading)]'
                  }`}
                >
                  All Circles ({rooms.length})
                </button>

                <button
                  type="button"
                  onClick={() => setRoomsTab('my-rooms')}
                  className={`px-4 py-2 rounded-xl font-semibold transition-all ${
                    roomsTab === 'my-rooms'
                      ? 'bg-[var(--neu-base)] text-[var(--neu-accent)] shadow-[-3px_-3px_8px_var(--neu-light),3px_3px_8px_var(--neu-dark)]'
                      : 'text-[var(--neu-text)] hover:text-[var(--neu-heading)]'
                  }`}
                >
                  My Groups
                </button>
              </div>

              {/* Rooms Grid */}
              {loadingRooms ? (
                <div className="card p-12 text-center text-sm text-[var(--neu-text)]">
                  Loading circles...
                </div>
              ) : rooms.length === 0 ? (
                <div className="card p-10 text-center space-y-2">
                  <p className="font-semibold text-base text-[var(--neu-heading)]">No circles match this filter</p>
                  <p className="text-xs text-[var(--neu-text)]">Be the first to create one for your branch or interest.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  {rooms.map((room) => (
                    <RoomCard
                      key={room.id}
                      room={room}
                      onJoin={handleJoinRoom}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* VIEW: ROOM WORKSPACE DETAIL */}
          {activeView === 'room_detail' && (
            <RoomWorkspace
              slug={viewParams.slug || ''}
              onBack={() => navigateTo('rooms')}
              onOpenThread={openPostModal}
              onReport={(id) => setReportTarget({ id, type: 'post' })}
              onBlockAuthor={(alias) => setBlockTargetAlias(alias)}
            />
          )}

          {/* VIEW: STUDENT PROFILE */}
          {activeView === 'profile' && (
            <ProfileView
              alias={viewParams.alias || currentUser?.alias || ''}
              onBack={() => navigateTo('feed')}
              onReport={(alias) => setReportTarget({ id: alias, type: 'user' })}
              onBlock={(alias) => setBlockTargetAlias(alias)}
            />
          )}

          {/* VIEW: MESSAGES (INBOX & CHAT) */}
          {activeView === 'messages' && (
            <ConversationInbox
              initialConversationId={viewParams.conversationId}
              onOpenRequests={() => navigateTo('messages_requests')}
              onReport={(alias) => setReportTarget({ id: alias, type: 'user' })}
              onBlock={(alias) => setBlockTargetAlias(alias)}
            />
          )}

          {/* VIEW: CHAT REQUESTS */}
          {activeView === 'messages_requests' && (
            <ChatRequestsView
              onBack={() => navigateTo('messages')}
              onOpenConversation={(convId) => navigateTo('messages', { conversationId: convId })}
            />
          )}

          {/* VIEW: COMMUNITY RULES */}
          {activeView === 'rules' && (
            <RulesPage onBack={() => navigateTo('feed')} />
          )}

          {/* VIEW: PRIVACY NOTICE */}
          {activeView === 'privacy' && (
            <PrivacyPage onBack={() => navigateTo('feed')} />
          )}

          {/* VIEW: SETTINGS */}
          {activeView === 'settings' && (
            <SettingsPage onBack={() => navigateTo('feed')} />
          )}

          {/* VIEW: MODERATOR DASHBOARD */}
          {activeView === 'admin_moderation' && (
            <ModerationDashboard onBack={() => navigateTo('feed')} />
          )}

        </section>

        {/* Right Sidebar (Trending & Trust Charter) */}
        <RightSidebar
          rooms={rooms}
          onOpenThread={openPostModal}
        />

      </main>

      {/* Mobile Navigation Dock */}
      <MobileNav onOpenCreatePost={() => setShowCreatePostModal(true)} />

      {/* Global Modals */}

      {/* Thread Detail Modal */}
      {postModalId && (
        <DiscussionDetailModal
          postId={postModalId}
          onClose={closePostModal}
          onReport={(id, type) => setReportTarget({ id, type })}
        />
      )}

      {/* Create Room Modal */}
      {showCreateRoomModal && (
        <CreateRoomModal
          onClose={() => setShowCreateRoomModal(false)}
          onRoomCreated={(slug) => {
            setShowCreateRoomModal(false);
            navigateTo('room_detail', { slug });
          }}
        />
      )}

      {/* Create Post Modal */}
      {showCreatePostModal && (
        <div
          onClick={() => setShowCreatePostModal(false)}
          className="fixed inset-0 z-50 overflow-y-auto bg-[var(--neu-backdrop)] backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg"
          >
            <PostComposer
              initialExpanded={true}
              onCancel={() => setShowCreatePostModal(false)}
              onPostCreated={() => {
                setShowCreatePostModal(false);
                fetchPosts();
              }}
            />
          </div>
        </div>
      )}

      {/* Report Modal */}
      {reportTarget && (
        <ReportModal
          targetId={reportTarget.id}
          targetType={reportTarget.type}
          onClose={() => setReportTarget(null)}
        />
      )}

      {/* Block User Modal */}
      {blockTargetAlias && (
        <BlockModal
          targetAlias={blockTargetAlias}
          onClose={() => setBlockTargetAlias(null)}
          onBlocked={() => {
            alert(`User ${blockTargetAlias} has been blocked.`);
            fetchPosts();
          }}
        />
      )}

      {/* Auth Modal */}
      {showAuthModal && (
        <AuthModal
          initialMode={authMode}
          onClose={() => setShowAuthModal(false)}
          onSuccess={() => {
            setShowAuthModal(false);
            navigateTo('feed');
          }}
        />
      )}

    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <MainAppContent />
    </AuthProvider>
  );
}
