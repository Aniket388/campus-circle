export type UserRole = 'student' | 'moderator' | 'admin';
export type AvatarStyle = 'blue' | 'pink';

export interface CurrentUser {
  id: string;
  email: string;
  email_verified: boolean;
  onboarding_completed: boolean;
  role: UserRole;
  alias?: string;
  gender?: string;
  avatar_seed?: string;
  avatar_style?: AvatarStyle;
  branch?: string;
  academic_year?: string;
  campus_status?: string;
  skills_interests?: string[];
  clubs?: string[];
  bio?: string;
  profile_completed?: boolean;
  allow_dm_requests?: boolean;
  has_password?: boolean;
  auth_provider?: 'supabase' | 'local';
}

export interface PublicProfile {
  alias: string;
  avatar_seed: string;
  avatar_style?: AvatarStyle;
  gender?: string; // Visible on profile detail ONLY
  branch?: string;
  academic_year?: string;
  campus_status?: string;
  skills_interests?: string[];
  clubs?: string[];
  bio?: string;
  profile_completed?: boolean;
  role: UserRole;
  created_at: string;
  email?: string; // Exclusively visible to self
  post_count: number;
  allow_dm_requests: boolean;
  dm_status: 'none' | 'pending' | 'accepted' | 'rejected' | 'self';
  is_blocked: boolean;
  is_self: boolean;
}

export interface ProfileBuilderPayload {
  alias: string;
  gender: string;
  avatar_seed?: string;
  avatar_style?: AvatarStyle;
  branch?: string;
  academic_year?: string;
  campus_status?: string;
  skills_interests?: string[];
  clubs?: string[];
  bio?: string;
  accept_rules?: boolean;
}

export interface SupabaseTableHealth {
  table: string;
  ready: boolean;
  rowCount?: number | null;
  error?: string;
}

export interface SupabaseSystemStatus {
  isConfigured: boolean;
  supabaseUrl: string | null;
  authMode: 'supabase_otp' | 'local_preview_otp';
  storageEngine: string;
  tablesReady: boolean;
  tableHealth: SupabaseTableHealth[];
  nietVerification: {
    domain: string;
    otpLength: number;
    method: string;
  };
  localCounts: {
    users: number;
    posts: number;
    rooms: number;
    conversations: number;
  };
  migrationFileAvailable: boolean;
  v2MigrationPath: string;
  v2MigrationSql?: string;
}

export interface PollOption {
  id: string;
  text: string;
  votes: number;
}

export interface PollData {
  question: string;
  options: PollOption[];
  userVotedOptionId?: string;
}

export interface Post {
  id: string;
  category: string;
  title: string;
  body: string;
  poll: PollData | null;
  upvotes: number;
  downvotes: number;
  comment_count: number;
  created_at: string;
  author: {
    alias: string;
    avatar_seed: string;
    avatar_style?: AvatarStyle;
  };
  room: {
    id: string;
    name: string;
    slug: string;
  } | null;
  user_vote: number;
  is_bookmarked: boolean;
}

export interface Comment {
  id: string;
  post_id: string;
  parent_id: string | null;
  body: string;
  upvotes: number;
  created_at: string;
  author: {
    alias: string;
    avatar_seed: string;
    avatar_style?: AvatarStyle;
  };
}

export interface Room {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  join_policy: 'open' | 'request' | 'invite';
  visibility: 'public' | 'unlisted';
  member_count: number;
  post_count: number;
  owner_alias: string;
  is_owner?: boolean;
  is_member: boolean;
  my_role: 'owner' | 'moderator' | 'member' | null;
  pending_request: boolean;
  access?: {
    canViewContent: boolean;
    canPost: boolean;
    canRequestJoin: boolean;
  };
}

export interface RoomJoinRequest {
  id: string;
  room_id: string;
  user_id: string;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
  applicant_alias: string;
  applicant_avatar_seed: string;
}

export interface DMRequest {
  id: string;
  sender_id: string;
  recipient_id: string;
  intro_note?: string;
  status: 'pending' | 'accepted' | 'rejected';
  created_at: string;
  sender_alias?: string;
  sender_avatar_seed?: string;
  recipient_alias?: string;
  recipient_avatar_seed?: string;
}

export interface Conversation {
  id: string;
  partner_id: string;
  partner_alias: string;
  partner_avatar_seed: string;
  last_message_body?: string;
  last_message_time?: string;
}

export interface DirectMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  sender_alias?: string;
  body: string;
  status: 'sent' | 'read';
  created_at: string;
}

export interface NotificationItem {
  id: string;
  recipient_id: string;
  actor_id: string;
  type: string;
  title: string;
  body: string;
  link?: string;
  is_read: number;
  created_at: string;
}

export interface ReportItem {
  id: string;
  reporter_id: string;
  reporter_alias: string;
  target_type: 'post' | 'comment' | 'user' | 'room' | 'message';
  target_id: string;
  reason: string;
  description?: string;
  status: 'pending' | 'reviewed';
  review_action?: string;
  created_at: string;
}

export interface AuditLogItem {
  id: string;
  actor_id: string;
  actor_alias?: string;
  action_type: string;
  target_type: string;
  target_id: string;
  details?: string;
  created_at: string;
}
