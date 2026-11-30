import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { CurrentUser } from '../types';
import { api, setActiveSessionUser } from '../lib/api';
import { supabase, signOutSupabase } from '../lib/supabase';

interface AuthContextType {
  currentUser: CurrentUser | null;
  loading: boolean;
  activeView: string;
  viewParams: Record<string, string>;
  unreadNotifications: number;
  pendingRequestsCount: number;
  navigateTo: (view: string, params?: Record<string, string>) => void;
  refreshUser: () => Promise<void>;
  refreshCounts: () => Promise<void>;
  logout: () => Promise<void>;
  openPostModal: (postId: string) => void;
  postModalId: string | null;
  closePostModal: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [activeView, setActiveView] = useState<string>('feed');
  const [viewParams, setViewParams] = useState<Record<string, string>>({});
  const [unreadNotifications, setUnreadNotifications] = useState<number>(0);
  const [pendingRequestsCount, setPendingRequestsCount] = useState<number>(0);
  const [postModalId, setPostModalId] = useState<string | null>(null);

  const refreshCounts = useCallback(async () => {
    try {
      const [notifRes, dmRes] = await Promise.all([
        api.getNotifications().catch(() => ({ notifications: [] })),
        api.getDMRequests().catch(() => ({ incoming: [], sent: [] })),
      ]);

      const unread = notifRes.notifications.filter((n) => !n.is_read).length;
      setUnreadNotifications(unread);
      setPendingRequestsCount(dmRes.incoming.length);
    } catch {
      // quiet fallback
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const meRes = await api.getMe();
      setCurrentUser(meRes.user);
      if (meRes.user) {
        await refreshCounts();
      } else {
        setUnreadNotifications(0);
        setPendingRequestsCount(0);
      }
    } catch {
      setCurrentUser(null);
      setUnreadNotifications(0);
      setPendingRequestsCount(0);
    } finally {
      setLoading(false);
    }
  }, [refreshCounts]);

  useEffect(() => {
    refreshUser();

    // Subscribe to live Supabase Auth session changes when Supabase is configured
    const subscription = supabase?.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_IN' && session?.access_token) {
        try {
          const synced = await api.syncSupabaseSession();
          setCurrentUser(synced.user);
          await refreshCounts();
        } catch {
          await refreshUser();
        }
      } else if (event === 'SIGNED_OUT') {
        setCurrentUser(null);
      }
    });

    return () => {
      subscription?.data?.subscription?.unsubscribe();
    };
  }, [refreshUser, refreshCounts]);

  useEffect(() => {
    if (!currentUser) return;
    const interval = setInterval(refreshCounts, 12000);
    return () => clearInterval(interval);
  }, [currentUser, refreshCounts]);

  const logout = async () => {
    await api.logout().catch(() => {});
    await signOutSupabase();
    setActiveSessionUser('');
    setCurrentUser(null);
    setUnreadNotifications(0);
    setPendingRequestsCount(0);
    setActiveView('landing');
  };

  const navigateTo = (view: string, params: Record<string, string> = {}) => {
    setActiveView(view);
    setViewParams(params);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openPostModal = (postId: string) => {
    setPostModalId(postId);
  };

  const closePostModal = () => {
    setPostModalId(null);
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        loading,
        activeView,
        viewParams,
        unreadNotifications,
        pendingRequestsCount,
        navigateTo,
        refreshUser,
        refreshCounts,
        logout,
        openPostModal,
        postModalId,
        closePostModal,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
