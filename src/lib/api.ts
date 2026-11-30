import {
  CurrentUser,
  Post,
  Room,
  PublicProfile,
  ProfileBuilderPayload,
  DMRequest,
  Conversation,
  DirectMessage,
  NotificationItem,
  ReportItem,
  AuditLogItem,
  PollData,
  SupabaseSystemStatus,
} from '../types';
import { getSupabaseSessionToken } from './supabase';

// Hold active session token strictly in JS memory (never localStorage) to prevent token exfiltration.
let currentSessionToken: string = '';

export function setActiveSessionUser(token: string) {
  currentSessionToken = token;
}

export function getActiveSessionUser(): string {
  return currentSessionToken;
}

async function resolveBearerToken(): Promise<string> {
  const supabaseJwt = await getSupabaseSessionToken();
  if (supabaseJwt) {
    return supabaseJwt;
  }
  return currentSessionToken;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('Content-Type', 'application/json');

  const bearerToken = await resolveBearerToken();
  if (bearerToken) {
    headers.set('Authorization', `Bearer ${bearerToken}`);
  }

  const res = await fetch(path, { ...options, headers });
  const data = await res.json();

  if (!res.ok) {
    throw new Error(data.error || 'Network request failed');
  }

  return data as T;
}

export const api = {
  // Passwordless 6-digit @niet.co.in Email OTP (local preview fallback when Supabase keys are unset)
  async requestOtp(email: string) {
    return request<{
      message: string;
      email: string;
      expiresInSeconds: number;
      previewCode?: string;
    }>('/api/auth/otp/request', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  async verifyOtpCode(email: string, otp: string) {
    const res = await request<{
      token: string;
      user: CurrentUser;
      needsPasswordSetup: boolean;
      needsProfileSetup: boolean;
      message: string;
    }>('/api/auth/otp/verify', {
      method: 'POST',
      body: JSON.stringify({ email, otp }),
    });
    if (res.token) {
      setActiveSessionUser(res.token);
    }
    return res;
  },

  // Sync verified Supabase Auth OTP session into PostgreSQL private_profiles & public_profiles
  async syncSupabaseSession() {
    return request<{
      user: CurrentUser;
      needsPasswordSetup: boolean;
      needsProfileSetup: boolean;
    }>('/api/auth/supabase-sync', {
      method: 'POST',
    });
  },

  // Set initial password after OTP verification or update existing password in Settings
  async setPassword(password: string, currentPassword?: string) {
    return request<{
      message: string;
      user: CurrentUser;
    }>('/api/auth/set-password', {
      method: 'POST',
      body: JSON.stringify({ password, ...(currentPassword ? { currentPassword } : {}) }),
    });
  },

  // Legacy Email + Password registration/verification endpoints (kept hardened)
  async register(email: string, password: string) {
    return request<{ message: string; userId: string; verificationToken?: string; alias: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  async verify(userId: string, token: string) {
    return request<{ message: string; token?: string }>('/api/auth/verify', {
      method: 'POST',
      body: JSON.stringify({ userId, token, otp: token }),
    });
  },

  async resendOtp(userId: string) {
    return request<{ message: string; userId: string; verificationToken?: string; otp?: string }>('/api/auth/resend-otp', {
      method: 'POST',
      body: JSON.stringify({ userId }),
    });
  },

  async getSupabaseStatus() {
    return request<SupabaseSystemStatus>('/api/system/supabase-status');
  },

  async login(email: string, password: string) {
    const res = await request<{ token: string; user: CurrentUser; needsProfileSetup?: boolean }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setActiveSessionUser(res.token);
    return res;
  },

  async getMe() {
    return request<{ user: CurrentUser | null }>('/api/auth/me');
  },

  async completeOnboarding(gender: string, alias?: string) {
    return request<{ message: string; token?: string }>('/api/auth/onboarding', {
      method: 'POST',
      body: JSON.stringify({ gender, alias }),
    });
  },

  // Full 3-Step Student Profile Builder (onboarding + anytime inline editing)
  async saveProfileBuilder(payload: ProfileBuilderPayload) {
    const res = await request<{ message: string; user: CurrentUser; token?: string }>('/api/profile/builder', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.token && !currentSessionToken.includes('.')) {
      setActiveSessionUser(res.token);
    }
    return res;
  },

  async logout() {
    return request<{ message: string }>('/api/auth/logout', {
      method: 'POST',
    });
  },

  // Posts
  async getPosts(params: { tab?: string; category?: string; roomId?: string; search?: string } = {}) {
    const qs = new URLSearchParams();
    if (params.tab) qs.set('tab', params.tab);
    if (params.category) qs.set('category', params.category);
    if (params.roomId) qs.set('roomId', params.roomId);
    if (params.search) qs.set('search', params.search);
    return request<{ posts: Post[] }>(`/api/posts?${qs.toString()}`);
  },

  async getPost(id: string) {
    return request<{ post: Post & { comments: any[] } }>(`/api/posts/${id}`);
  },

  async createPost(data: { title: string; body: string; category?: string; roomId?: string; poll?: any }) {
    return request<{ id: string; message: string }>('/api/posts', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async votePost(id: string, value: number) {
    return request<{ upvotes: number; downvotes: number; user_vote: number }>(`/api/posts/${id}/vote`, {
      method: 'POST',
      body: JSON.stringify({ value }),
    });
  },

  async votePoll(postId: string, optionId: string) {
    return request<{ poll: PollData; message: string }>(`/api/posts/${postId}/poll/vote`, {
      method: 'POST',
      body: JSON.stringify({ optionId }),
    });
  },

  async addComment(postId: string, body: string, parentId?: string) {
    return request<{ id: string; message: string }>(`/api/posts/${postId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ body, parent_id: parentId }),
    });
  },

  async toggleBookmark(postId: string) {
    return request<{ bookmarked: boolean }>(`/api/posts/${postId}/bookmark`, {
      method: 'POST',
    });
  },

  async deletePost(postId: string) {
    return request<{ message: string }>(`/api/posts/${postId}`, {
      method: 'DELETE',
    });
  },

  // Rooms
  async getRooms(params: { tab?: string; category?: string; search?: string } = {}) {
    const qs = new URLSearchParams();
    if (params.tab) qs.set('tab', params.tab);
    if (params.category) qs.set('category', params.category);
    if (params.search) qs.set('search', params.search);
    return request<{ rooms: Room[] }>(`/api/rooms?${qs.toString()}`);
  },

  async getRoom(idOrSlug: string) {
    return request<{ room: Room }>(`/api/rooms/${idOrSlug}`);
  },

  async createRoom(data: { name: string; description: string; category: string; join_policy: string }) {
    return request<{ id: string; slug: string; message: string }>('/api/rooms', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async joinRoom(id: string) {
    return request<{ status: string; message: string }>(`/api/rooms/${id}/join`, {
      method: 'POST',
    });
  },

  async getRoomRequests(roomId: string) {
    return request<{ requests: any[] }>(`/api/rooms/${roomId}/requests`);
  },

  async reviewRoomRequest(roomId: string, requestId: string, action: 'approve' | 'reject') {
    return request<{ message: string }>(`/api/rooms/${roomId}/requests/${requestId}`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
  },

  // Profiles
  async getProfile(alias: string) {
    return request<{ profile: PublicProfile }>(`/api/profiles/${encodeURIComponent(alias)}`);
  },

  // Direct Messages & Chat Requests
  async getDMRequests() {
    return request<{ incoming: DMRequest[]; sent: DMRequest[] }>('/api/messages/requests');
  },

  async sendDMRequest(targetAlias: string, introNote?: string) {
    return request<{ id: string; message: string }>('/api/messages/requests', {
      method: 'POST',
      body: JSON.stringify({ targetAlias, introNote }),
    });
  },

  async reviewDMRequest(requestId: string, action: 'accept' | 'reject') {
    return request<{ message: string; conversationId?: string }>(`/api/messages/requests/${requestId}`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
  },

  async getConversations() {
    return request<{ conversations: Conversation[] }>('/api/messages');
  },

  async getConversation(conversationId: string) {
    return request<{
      conversation: {
        id: string;
        partner: { id: string; alias: string; avatar_seed: string };
        messages: DirectMessage[];
      };
    }>(`/api/messages/${conversationId}`);
  },

  async sendMessage(conversationId: string, body: string) {
    return request<{ message: DirectMessage }>(`/api/messages/${conversationId}`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    });
  },

  // Safety & Moderation
  async report(data: { targetType: string; targetId: string; reason: string; description?: string }) {
    return request<{ message: string }>('/api/reports', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async blockUser(targetAlias: string) {
    return request<{ message: string }>('/api/blocks', {
      method: 'POST',
      body: JSON.stringify({ targetAlias }),
    });
  },

  async getAdminReports() {
    return request<{ reports: ReportItem[] }>('/api/admin/reports');
  },

  async takeModerationAction(reportId: string, action: string, reason?: string) {
    return request<{ message: string }>(`/api/admin/reports/${reportId}/action`, {
      method: 'POST',
      body: JSON.stringify({ action, reason }),
    });
  },

  async getAdminAudit() {
    return request<{ logs: AuditLogItem[] }>('/api/admin/audit');
  },

  // Notifications
  async getNotifications() {
    return request<{ notifications: NotificationItem[] }>('/api/notifications');
  },

  async markNotificationRead(id?: string) {
    return request<{ message: string }>('/api/notifications/read', {
      method: 'POST',
      body: JSON.stringify({ id }),
    });
  },

  // Settings
  async updateSettings(data: { allow_dm_requests?: boolean; bio?: string; gender?: string }) {
    return request<{ message: string }>('/api/settings', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
};
