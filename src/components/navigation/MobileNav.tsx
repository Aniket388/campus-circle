import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { Home, Users, Plus, MessageSquare, User, Layers } from 'lucide-react';

interface MobileNavProps {
  onOpenCreatePost: () => void;
}

export const MobileNav: React.FC<MobileNavProps> = ({ onOpenCreatePost }) => {
  const { activeView, navigateTo, currentUser, pendingRequestsCount } = useAuth();

  return (
    <nav
      aria-label="Mobile navigation"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 neu-bottom-nav px-2 pt-1.5 pb-2.5"
    >
      <div className="flex items-center justify-around h-14 max-w-md mx-auto">

        {/* Guide */}
        <button
          type="button"
          onClick={() => navigateTo('landing')}
          className={`flex flex-col items-center justify-center w-14 h-12 rounded-2xl text-[11px] font-medium transition-all ${
            activeView === 'landing' ? 'neu-active-item' : 'text-[var(--neu-text)]'
          }`}
        >
          <Layers className="w-4 h-4 mb-0.5" />
          <span>Guide</span>
        </button>

        {/* Feed */}
        <button
          type="button"
          onClick={() => navigateTo('feed')}
          className={`flex flex-col items-center justify-center w-14 h-12 rounded-2xl text-[11px] font-medium transition-all ${
            activeView === 'feed' ? 'neu-active-item' : 'text-[var(--neu-text)]'
          }`}
        >
          <Home className="w-4 h-4 mb-0.5" />
          <span>Feed</span>
        </button>

        {/* Center: Primary Create Post CTA */}
        <button
          type="button"
          onClick={onOpenCreatePost}
          className="neu-btn-accent flex items-center justify-center w-12 h-12 -mt-4 shrink-0"
          aria-label="Create Post"
        >
          <Plus className="w-5 h-5 stroke-[2.5]" />
        </button>

        {/* Circles */}
        <button
          type="button"
          onClick={() => navigateTo('rooms')}
          className={`flex flex-col items-center justify-center w-14 h-12 rounded-2xl text-[11px] font-medium transition-all ${
            activeView === 'rooms' ? 'neu-active-item' : 'text-[var(--neu-text)]'
          }`}
        >
          <Users className="w-4 h-4 mb-0.5" />
          <span>Circles</span>
        </button>

        {/* Chats */}
        <button
          type="button"
          onClick={() => navigateTo('messages')}
          className={`flex flex-col items-center justify-center w-14 h-12 rounded-2xl text-[11px] font-medium relative transition-all ${
            activeView === 'messages' || activeView === 'messages_requests'
              ? 'neu-active-item'
              : 'text-[var(--neu-text)]'
          }`}
        >
          <div className="relative">
            <MessageSquare className="w-4 h-4 mb-0.5" />
            {pendingRequestsCount > 0 && (
              <span className="absolute -top-1 -right-2 w-4 h-4 rounded-full bg-[#7B68EE] text-white text-[9px] font-mono font-bold tabular-nums flex items-center justify-center">
                {pendingRequestsCount}
              </span>
            )}
          </div>
          <span>Chats</span>
        </button>

        {/* Profile */}
        <button
          type="button"
          onClick={() => {
            if (currentUser?.alias) {
              navigateTo('profile', { alias: currentUser.alias });
            } else {
              navigateTo('settings');
            }
          }}
          className={`flex flex-col items-center justify-center w-14 h-12 rounded-2xl text-[11px] font-medium transition-all ${
            activeView === 'profile' || activeView === 'settings'
              ? 'neu-active-item'
              : 'text-[var(--neu-text)]'
          }`}
        >
          <User className="w-4 h-4 mb-0.5" />
          <span>Profile</span>
        </button>

      </div>
    </nav>
  );
};
