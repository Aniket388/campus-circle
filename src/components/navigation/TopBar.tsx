import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { Avatar } from '../common/Avatar';
import { AppLogo } from '../common/AppLogo';
import {
  Bell,
  Plus,
  Search,
  Shield,
  ShieldCheck,
  LogOut,
  User,
  Settings,
  FileText,
  Moon,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { api } from '../../lib/api';

interface TopBarProps {
  onOpenCreatePost: () => void;
  onOpenAuth?: () => void;
  searchTerm: string;
  onSearchChange: (val: string) => void;
}

export const TopBar: React.FC<TopBarProps> = ({ onOpenCreatePost, searchTerm, onSearchChange }) => {
  const {
    currentUser,
    navigateTo,
    unreadNotifications,
    pendingRequestsCount,
    refreshCounts,
    logout,
  } = useAuth();
  const { isDark, toggleTheme, soundEnabled, toggleSound } = useTheme();

  const [showNotifications, setShowNotifications] = useState(false);
  const [notificationsList, setNotificationsList] = useState<any[]>([]);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showMobileSearch, setShowMobileSearch] = useState(false);

  const handleOpenNotifications = async () => {
    setShowNotifications(!showNotifications);
    setShowUserMenu(false);
    if (!showNotifications) {
      try {
        const res = await api.getNotifications();
        setNotificationsList(res.notifications);
        if (unreadNotifications > 0) {
          await api.markNotificationRead();
          refreshCounts();
        }
      } catch (err) {
        console.error(err);
      }
    }
  };

  return (
    <header className="sticky top-0 z-40 neu-nav">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">

        {/* Mobile Full-Width Search Input */}
        {showMobileSearch ? (
          <div className="flex-1 flex items-center gap-2.5 sm:hidden py-1">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[var(--neu-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search discussions, polls, circles..."
                aria-label="Search campus discussions"
                className="w-full pl-10 pr-8 py-2 neu-input text-xs"
                autoFocus
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[var(--neu-muted)] hover:text-[var(--neu-heading)] p-0.5"
                >
                  ✕
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setShowMobileSearch(false);
                onSearchChange('');
              }}
              className="text-xs font-semibold text-[var(--neu-accent)] px-2 py-1 shrink-0"
            >
              Cancel
            </button>
          </div>
        ) : (
          <>
            {/* Left: Clean Brand Wordmark (No cluttered sub-badges) */}
            <button
              type="button"
              onClick={() => navigateTo('feed')}
              className="flex items-center gap-2.5 cursor-pointer group shrink-0 text-left rounded-2xl"
              aria-label="Campus Circle Home Feed"
            >
              <AppLogo size="sm" />
              <span className="font-bold text-base text-[var(--neu-heading)] tracking-tight whitespace-nowrap group-hover:text-[var(--neu-accent)] transition-colors">
                Campus Circle
              </span>
            </button>

            {/* Center: Debossed Search Well (Desktop / Tablet) */}
            <div className="flex-1 max-w-md hidden sm:block">
              <div className="relative group">
                <Search className="w-4 h-4 text-[var(--neu-muted)] group-focus-within:text-[var(--neu-accent)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-colors" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Search discussions, polls, circles..."
                  aria-label="Search campus discussions"
                  className="w-full pl-10 pr-14 py-2 neu-input text-xs sm:text-sm"
                />
                {searchTerm ? (
                  <button
                    type="button"
                    onClick={() => onSearchChange('')}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-[var(--neu-accent)] hover:underline"
                  >
                    Clear
                  </button>
                ) : (
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 hidden md:inline-block text-[10px] font-mono text-[var(--neu-muted)] pointer-events-none">
                    ⌘K
                  </span>
                )}
              </div>
            </div>

            {/* Right: Streamlined Tactile Controls */}
            <div className="flex items-center gap-2.5 shrink-0">

              {/* Mobile Search Toggle */}
              <button
                type="button"
                onClick={() => setShowMobileSearch(true)}
                className="sm:hidden neu-icon-btn w-10 h-10 flex items-center justify-center"
                aria-label="Search campus"
              >
                <Search className="w-4 h-4" />
              </button>

              {/* Primary Create Post CTA */}
              <button
                type="button"
                onClick={onOpenCreatePost}
                className="hidden sm:inline-flex neu-btn-accent items-center gap-1.5 px-4 py-2 text-xs whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>New Post</span>
              </button>

              {/* Dark / Light Theme Switcher */}
              <button
                type="button"
                data-sound="toggle"
                onClick={toggleTheme}
                className="neu-icon-btn w-10 h-10 flex items-center justify-center shrink-0"
                aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              >
                {isDark ? (
                  <Sun className="w-4 h-4 text-[var(--neu-warn)] animate-neu-bounce" />
                ) : (
                  <Moon className="w-4 h-4 animate-neu-bounce" />
                )}
              </button>

              {/* Notifications Button & Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={handleOpenNotifications}
                  className="neu-icon-btn w-10 h-10 flex items-center justify-center relative"
                  aria-label="Notifications"
                >
                  <Bell className="w-4 h-4" />
                  {unreadNotifications > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 w-4.5 h-4.5 rounded-full bg-[#7B68EE] text-white text-[10px] font-mono font-bold tabular-nums flex items-center justify-center shadow-sm">
                      {unreadNotifications > 9 ? '9+' : unreadNotifications}
                    </span>
                  )}
                </button>

                {showNotifications && (
                  <div className="absolute right-0 mt-3 w-80 sm:w-96 neu-popover p-2 z-50">
                    <div className="px-3.5 py-2.5 border-b border-[var(--neu-border)] flex items-center justify-between">
                      <span className="font-semibold text-xs text-[var(--neu-heading)]">Notifications</span>
                      {pendingRequestsCount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowNotifications(false);
                            navigateTo('messages_requests');
                          }}
                          className="text-xs font-semibold text-[var(--neu-accent)] hover:underline"
                        >
                          {pendingRequestsCount} Pending Request{pendingRequestsCount > 1 ? 's' : ''}
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-[var(--neu-border)]">
                      {notificationsList.length === 0 ? (
                        <div className="p-6 text-center text-xs text-[var(--neu-muted)]">
                          No notifications yet. You're all caught up.
                        </div>
                      ) : (
                        notificationsList.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              setShowNotifications(false);
                              if (n.link === '/messages/requests') {
                                navigateTo('messages_requests');
                              } else {
                                navigateTo('feed');
                              }
                            }}
                            className={`w-full text-left p-3 text-xs rounded-xl hover:bg-[var(--neu-hover)] transition-colors ${
                              !n.is_read ? 'bg-[var(--neu-blue-soft)]' : ''
                            }`}
                          >
                            <p className="font-semibold text-[var(--neu-heading)]">{n.title}</p>
                            <p className="text-[var(--neu-text)] mt-0.5 line-clamp-2">{n.body}</p>
                            <span className="text-[10px] font-mono text-[var(--neu-muted)] mt-1 block tabular-nums">
                              {new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* User Profile Menu */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowUserMenu(!showUserMenu);
                    setShowNotifications(false);
                  }}
                  aria-label="Open account menu"
                  className="flex items-center gap-2 p-1 md:pl-3 rounded-full bg-[var(--neu-base)] shadow-[-4px_-4px_10px_var(--neu-light),4px_4px_10px_var(--neu-dark)] active:shadow-[inset_-3px_-3px_8px_var(--neu-light),inset_3px_3px_8px_var(--neu-dark)] transition-all"
                >
                  <span className="text-xs font-semibold text-[var(--neu-heading)] hidden md:block whitespace-nowrap">
                    {currentUser?.alias || 'Profile'}
                  </span>
                  <Avatar
                    seed={currentUser?.avatar_seed || currentUser?.alias || 'User'}
                    avatarStyle={currentUser?.avatar_style}
                    size="sm"
                  />
                </button>

                {showUserMenu && (
                  <div className="absolute right-0 mt-3 w-60 neu-popover p-2 z-50">
                    <div className="px-3 py-2.5 border-b border-[var(--neu-border)] mb-1">
                      <p className="text-xs font-semibold text-[var(--neu-heading)] flex items-center gap-1.5">
                        <span>{currentUser?.alias}</span>
                        <ShieldCheck className="w-3.5 h-3.5 text-[var(--neu-success)]" />
                      </p>
                      <p className="text-[11px] text-[var(--neu-muted)] truncate">
                        Verified NIET Student
                      </p>
                    </div>

                    <div className="space-y-0.5 py-1">
                      <button
                        type="button"
                        onClick={() => {
                          setShowUserMenu(false);
                          if (currentUser?.alias) {
                            navigateTo('profile', { alias: currentUser.alias });
                          }
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl text-xs font-medium text-[var(--neu-text)] hover:text-[var(--neu-heading)] hover:bg-[var(--neu-hover)] flex items-center gap-2.5 transition-colors"
                      >
                        <User className="w-4 h-4 text-[var(--neu-accent)]" />
                        <span>My Student Profile</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowUserMenu(false);
                          navigateTo('messages_requests');
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl text-xs font-medium text-[var(--neu-text)] hover:text-[var(--neu-heading)] hover:bg-[var(--neu-hover)] flex items-center justify-between transition-colors"
                      >
                        <span className="flex items-center gap-2.5">
                          <FileText className="w-4 h-4 text-[var(--neu-accent)]" />
                          <span>Chat Requests</span>
                        </span>
                        {pendingRequestsCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#7B68EE] text-white font-semibold tabular-nums">
                            {pendingRequestsCount}
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowUserMenu(false);
                          navigateTo('settings');
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl text-xs font-medium text-[var(--neu-text)] hover:text-[var(--neu-heading)] hover:bg-[var(--neu-hover)] flex items-center gap-2.5 transition-colors"
                      >
                        <Settings className="w-4 h-4 text-[var(--neu-muted)]" />
                        <span>Settings & Privacy</span>
                      </button>

                      <button
                        type="button"
                        data-sound="toggle"
                        onClick={() => toggleTheme()}
                        className="w-full text-left px-3 py-2 rounded-xl text-xs font-medium text-[var(--neu-text)] hover:text-[var(--neu-heading)] hover:bg-[var(--neu-hover)] flex items-center justify-between transition-colors"
                      >
                        <span className="flex items-center gap-2.5">
                          {isDark ? (
                            <Sun className="w-4 h-4 text-[var(--neu-warn)]" />
                          ) : (
                            <Moon className="w-4 h-4 text-[var(--neu-accent)]" />
                          )}
                          <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>
                        </span>
                        <span className="text-[10px] font-mono text-[var(--neu-muted)]">
                          {isDark ? 'Dark' : 'Light'}
                        </span>
                      </button>

                      <button
                        type="button"
                        data-sound="none"
                        onClick={() => toggleSound()}
                        className="w-full text-left px-3 py-2 rounded-xl text-xs font-medium text-[var(--neu-text)] hover:text-[var(--neu-heading)] hover:bg-[var(--neu-hover)] flex items-center justify-between transition-colors"
                      >
                        <span className="flex items-center gap-2.5">
                          {soundEnabled ? (
                            <Volume2 className="w-4 h-4 text-[var(--neu-accent)]" />
                          ) : (
                            <VolumeX className="w-4 h-4 text-[var(--neu-muted)]" />
                          )}
                          <span>Button Sounds</span>
                        </span>
                        <span className="text-[10px] font-mono text-[var(--neu-muted)]">
                          {soundEnabled ? 'On' : 'Muted'}
                        </span>
                      </button>

                      {currentUser?.role === 'moderator' && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowUserMenu(false);
                            navigateTo('admin_moderation');
                          }}
                          className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-[var(--neu-accent)] hover:bg-[var(--neu-hover)] flex items-center gap-2.5 transition-colors"
                        >
                          <Shield className="w-4 h-4 text-[var(--neu-accent)]" />
                          <span>Moderation Dashboard</span>
                        </button>
                      )}
                    </div>

                    <div className="pt-1 mt-1 border-t border-[var(--neu-border)]">
                      <button
                        type="button"
                        onClick={() => {
                          setShowUserMenu(false);
                          logout();
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-[var(--neu-danger)] hover:bg-[var(--neu-danger-bg)] flex items-center gap-2.5 transition-colors"
                      >
                        <LogOut className="w-4 h-4 text-[var(--neu-danger)]" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

            </div>
          </>
        )}

      </div>
    </header>
  );
};
