import React from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  Home,
  Flame,
  Clock,
  Users,
  Plus,
  MessageSquare,
  ShieldAlert,
  Settings,
  BookOpen,
  Shield,
} from 'lucide-react';
import { CATEGORIES, getCategoryTheme } from '../../lib/theme';

interface SidebarProps {
  currentCategory?: string;
  onSelectCategory?: (category: string) => void;
  onOpenCreateRoom: () => void;
  onOpenReportModal: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentCategory = 'All',
  onSelectCategory,
  onOpenCreateRoom,
  onOpenReportModal,
}) => {
  const { activeView, navigateTo, currentUser, pendingRequestsCount } = useAuth();

  const navItems = [
    { id: 'feed', label: 'Campus Feed', icon: Home, view: 'feed' },
    { id: 'latest', label: 'Latest Posts', icon: Clock, view: 'feed', category: 'Latest' },
    { id: 'trending', label: 'Trending Discussions', icon: Flame, view: 'feed', category: 'Trending' },
  ];

  return (
    <aside className="w-64 shrink-0 hidden lg:block sticky top-22 self-start pb-8 space-y-6">

      {/* Primary Navigation */}
      <div className="card p-3 space-y-1">
        <div className="px-3 pt-1 pb-2 text-xs font-semibold text-[var(--neu-muted)]">
          Explore
        </div>
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            item.view === 'landing'
              ? activeView === 'landing'
              : activeView === item.view && (item.category ? currentCategory === item.category : currentCategory === 'All');
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.view === 'landing') {
                  navigateTo('landing');
                  return;
                }
                navigateTo('feed');
                if (onSelectCategory) {
                  onSelectCategory(item.category || 'All');
                }
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-xs font-medium transition-all ${
                isActive
                  ? 'neu-active-item'
                  : 'text-[var(--neu-text)] hover:text-[var(--neu-heading)] hover:bg-[var(--neu-hover)]'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[var(--neu-accent)]' : 'text-[var(--neu-muted)]'}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Campus Channels (12 Topics) */}
      <div className="card p-3 space-y-1">
        <div className="px-3 pt-1 pb-2 flex items-center justify-between">
          <span className="text-xs font-semibold text-[var(--neu-muted)]">
            Campus Channels
          </span>
          <span className="text-[11px] font-mono text-[var(--neu-accent)] font-semibold tabular-nums">
            {CATEGORIES.length}
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            navigateTo('feed');
            if (onSelectCategory) onSelectCategory('All');
          }}
          className={`w-full flex items-center justify-between px-3.5 py-2 rounded-2xl text-xs font-medium transition-all ${
            activeView === 'feed' && currentCategory === 'All'
              ? 'neu-active-item'
              : 'text-[var(--neu-text)] hover:text-[var(--neu-heading)] hover:bg-[var(--neu-hover)]'
          }`}
        >
          <span className="truncate">All Channels</span>
        </button>

        <div className="max-h-72 overflow-y-auto pr-1 space-y-1">
          {CATEGORIES.map((label) => {
            const theme = getCategoryTheme(label);
            const ThemeIcon = theme.icon;
            const isActive = activeView === 'feed' && currentCategory === label;
            return (
              <button
                key={label}
                type="button"
                onClick={() => {
                  navigateTo('feed');
                  if (onSelectCategory) onSelectCategory(label);
                }}
                className={`w-full flex items-center justify-between px-3.5 py-2 rounded-2xl text-xs font-medium transition-all ${
                  isActive
                    ? 'neu-active-item'
                    : 'text-[var(--neu-text)] hover:text-[var(--neu-heading)] hover:bg-[var(--neu-hover)]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <ThemeIcon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-[var(--neu-accent)]' : theme.color}`} />
                  <span className="truncate">{label}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Communities & Messages */}
      <div className="card p-3 space-y-1">
        <div className="px-3 pt-1 pb-2 flex items-center justify-between">
          <span className="text-xs font-semibold text-[var(--neu-muted)]">
            Communities
          </span>
          <button
            type="button"
            onClick={onOpenCreateRoom}
            className="text-xs font-semibold text-[var(--neu-accent)] hover:underline flex items-center gap-0.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => navigateTo('rooms')}
          className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-xs font-medium transition-all ${
            activeView === 'rooms'
              ? 'neu-active-item'
              : 'text-[var(--neu-text)] hover:text-[var(--neu-heading)] hover:bg-[var(--neu-hover)]'
          }`}
        >
          <Users className={`w-4 h-4 shrink-0 ${activeView === 'rooms' ? 'text-[var(--neu-accent)]' : 'text-[var(--neu-muted)]'}`} />
          <span>Explore Circles</span>
        </button>

        <button
          type="button"
          onClick={() => navigateTo('messages')}
          className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-xs font-medium transition-all ${
            activeView === 'messages' || activeView === 'messages_requests'
              ? 'neu-active-item'
              : 'text-[var(--neu-text)] hover:text-[var(--neu-heading)] hover:bg-[var(--neu-hover)]'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <MessageSquare className={`w-4 h-4 shrink-0 ${
              activeView === 'messages' || activeView === 'messages_requests' ? 'text-[var(--neu-accent)]' : 'text-[var(--neu-muted)]'
            }`} />
            <span className="truncate">Direct Messages</span>
          </div>
          {pendingRequestsCount > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#7B68EE] text-white font-semibold tabular-nums">
              {pendingRequestsCount}
            </span>
          )}
        </button>
      </div>

      {/* Safety & Preferences */}
      <div className="card p-3 space-y-1 text-xs">
        <button
          type="button"
          onClick={() => navigateTo('rules')}
          className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl font-medium transition-all ${
            activeView === 'rules'
              ? 'neu-active-item'
              : 'text-[var(--neu-text)] hover:text-[var(--neu-heading)] hover:bg-[var(--neu-hover)]'
          }`}
        >
          <BookOpen className={`w-4 h-4 shrink-0 ${activeView === 'rules' ? 'text-[var(--neu-accent)]' : 'text-[var(--neu-muted)]'}`} />
          <span>Guidelines</span>
        </button>

        <button
          type="button"
          onClick={onOpenReportModal}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-[var(--neu-text)] hover:text-[var(--neu-danger)] hover:bg-[var(--neu-danger-bg)] transition-colors font-medium"
        >
          <ShieldAlert className="w-4 h-4 shrink-0 text-[var(--neu-danger)]" />
          <span>Report Incident</span>
        </button>

        <button
          type="button"
          onClick={() => navigateTo('settings')}
          className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl font-medium transition-all ${
            activeView === 'settings'
              ? 'neu-active-item'
              : 'text-[var(--neu-text)] hover:text-[var(--neu-heading)] hover:bg-[var(--neu-hover)]'
          }`}
        >
          <Settings className={`w-4 h-4 shrink-0 ${activeView === 'settings' ? 'text-[var(--neu-accent)]' : 'text-[var(--neu-muted)]'}`} />
          <span>Settings</span>
        </button>

        {currentUser?.role === 'moderator' && (
          <button
            type="button"
            onClick={() => navigateTo('admin_moderation')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl font-semibold transition-all ${
              activeView === 'admin_moderation'
                ? 'neu-active-item'
                : 'text-[var(--neu-accent)] hover:bg-[var(--neu-hover)]'
            }`}
          >
            <Shield className="w-4 h-4 shrink-0" />
            <span>Moderator</span>
          </button>
        )}
      </div>

    </aside>
  );
};
