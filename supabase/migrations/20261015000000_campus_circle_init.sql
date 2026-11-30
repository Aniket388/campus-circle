-- ==============================================================================
-- CAMPUS CIRCLE: Supabase PostgreSQL Schema & Row Level Security (RLS)
-- Target Campus: Noida Institute of Engineering and Technology (NIET)
-- Email Domain Restriction: @niet.co.in
-- Version: 2.0 (Complete Profile Builder + 12 NIET Channels + Poll Votes + Full RLS)
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. PRIVATE PROFILES (Account security, sensitive verification records)
-- Strictly separated from public profiles. Not queryable by other students.
CREATE TABLE IF NOT EXISTS public.private_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  email_verified_at TIMESTAMPTZ,
  account_status TEXT NOT NULL DEFAULT 'active' CHECK (account_status IN ('active', 'suspended', 'deactivated')),
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'moderator', 'admin')),
  onboarding_completed_at TIMESTAMPTZ,
  allow_dm_requests BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. PUBLIC PROFILES (Anonymous pseudonymous community identity + Student Profile Builder)
-- Exposes alias, avatar styling, academic context, skills/clubs, and bio.
-- Gender is compulsory and disclosed ONLY on the detailed profile page.
CREATE TABLE IF NOT EXISTS public.public_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  alias TEXT UNIQUE NOT NULL,
  gender TEXT NOT NULL CHECK (gender IN ('Male', 'Female', 'Non-binary')),
  avatar_seed TEXT NOT NULL,
  avatar_style TEXT NOT NULL DEFAULT 'blue' CHECK (avatar_style IN ('blue', 'pink')),
  branch TEXT DEFAULT '',
  academic_year TEXT DEFAULT '',
  campus_status TEXT DEFAULT '',
  skills_interests TEXT[] NOT NULL DEFAULT '{}',
  clubs TEXT[] NOT NULL DEFAULT '{}',
  bio TEXT DEFAULT '',
  profile_completed BOOLEAN NOT NULL DEFAULT FALSE,
  rules_accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. ROOMS (Student-created topic communities across all 12 NIET channels)
CREATE TABLE IF NOT EXISTS public.rooms (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN (
    'General',
    'Academics',
    'Campus Issues',
    'Tech & Projects',
    'Clubs & Events',
    'Opportunities',
    'Placements & Careers',
    'Hostel & PG Life',
    'Confessions & Tea',
    'Exam Prep & Resources',
    'Sports & Gaming',
    'Buy, Sell & Lost-Found'
  )),
  visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'unlisted')),
  join_policy TEXT NOT NULL DEFAULT 'request' CHECK (join_policy IN ('open', 'request', 'invite')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived', 'suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. ROOM MEMBERS
CREATE TABLE IF NOT EXISTS public.room_members (
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'moderator', 'member')),
  membership_status TEXT NOT NULL DEFAULT 'active' CHECK (membership_status IN ('active', 'pending', 'rejected', 'banned')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (room_id, user_id)
);

-- 5. ROOM JOIN REQUESTS
CREATE TABLE IF NOT EXISTS public.room_join_requests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  UNIQUE(room_id, user_id)
);

-- 6. POSTS (Campus discussions, polls & room posts)
CREATE TABLE IF NOT EXISTS public.posts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  author_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  room_id UUID REFERENCES public.rooms(id) ON DELETE SET NULL,
  category TEXT NOT NULL DEFAULT 'General',
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  poll_data JSONB,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'hidden', 'removed')),
  upvotes INTEGER NOT NULL DEFAULT 0,
  downvotes INTEGER NOT NULL DEFAULT 0,
  comment_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. COMMENTS & REPLIES (parent_id unified with Express API)
CREATE TABLE IF NOT EXISTS public.comments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  post_id UUID NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  parent_id UUID REFERENCES public.comments(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'removed')),
  upvotes INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. VOTES (Enforces single vote per user per target)
CREATE TABLE IF NOT EXISTS public.votes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('post', 'comment')),
  target_id UUID NOT NULL,
  vote_value SMALLINT NOT NULL CHECK (vote_value IN (-1, 1)),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, target_type, target_id)
);

-- 9. POLL VOTES (Enforces single anonymous poll vote per user per post)
CREATE TABLE IF NOT EXISTS public.poll_votes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  post_id UUID NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  option_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(post_id, user_id)
);

-- 10. PERSONAL CHAT REQUESTS (Consent-based messaging gate)
CREATE TABLE IF NOT EXISTS public.dm_requests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  sender_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  intro_note TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'blocked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  UNIQUE(sender_id, recipient_id)
);

-- 11. CONVERSATIONS (Created only after request acceptance)
CREATE TABLE IF NOT EXISTS public.conversations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  participant_1 UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  participant_2 UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_from_request_id UUID REFERENCES public.dm_requests(id) ON DELETE SET NULL,
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(participant_1, participant_2)
);

-- 12. DIRECT MESSAGES
CREATE TABLE IF NOT EXISTS public.direct_messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'read', 'deleted')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  edited_at TIMESTAMPTZ
);

-- 13. BLOCKS
CREATE TABLE IF NOT EXISTS public.blocks (
  blocker_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (blocker_id, blocked_id)
);

-- 14. REPORTS (Confidential moderation flags)
CREATE TABLE IF NOT EXISTS public.reports (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  reporter_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('post', 'comment', 'user', 'room', 'message')),
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  description TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'actioned', 'dismissed')),
  review_action TEXT,
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ
);

-- 15. MODERATION ACTIONS & AUDIT LOGS
CREATE TABLE IF NOT EXISTS public.moderation_actions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  target_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  moderator_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  action_type TEXT NOT NULL CHECK (action_type IN ('warning', 'content_removed', 'suspension', 'ban')),
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  action_type TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. NOTIFICATIONS
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  recipient_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  link TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. BOOKMARKS
CREATE TABLE IF NOT EXISTS public.bookmarks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  post_id UUID NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, post_id)
);

-- ==============================================================================
-- INDEXES FOR SCALE & SPEED
-- ==============================================================================
CREATE INDEX IF NOT EXISTS idx_posts_created_at ON public.posts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_room_id ON public.posts(room_id);
CREATE INDEX IF NOT EXISTS idx_posts_category ON public.posts(category);
CREATE INDEX IF NOT EXISTS idx_comments_post_id ON public.comments(post_id);
CREATE INDEX IF NOT EXISTS idx_poll_votes_post_id ON public.poll_votes(post_id);
CREATE INDEX IF NOT EXISTS idx_room_members_user ON public.room_members(user_id);
CREATE INDEX IF NOT EXISTS idx_conversations_p1 ON public.conversations(participant_1);
CREATE INDEX IF NOT EXISTS idx_conversations_p2 ON public.conversations(participant_2);
CREATE INDEX IF NOT EXISTS idx_direct_messages_conv ON public.direct_messages(conversation_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON public.notifications(recipient_id, is_read, created_at DESC);

-- ==============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES — COMPLETE COVERAGE ACROSS ALL 17 TABLES
-- ==============================================================================
ALTER TABLE public.private_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.public_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_join_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.poll_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dm_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.direct_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.moderation_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookmarks ENABLE ROW LEVEL SECURITY;

-- Private profiles: self only
DROP POLICY IF EXISTS "Private profile self access only" ON public.private_profiles;
CREATE POLICY "Private profile self access only" ON public.private_profiles
  FOR ALL USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- Public profiles: authenticated read, own insert/update
DROP POLICY IF EXISTS "Public profiles read by authenticated" ON public.public_profiles;
CREATE POLICY "Public profiles read by authenticated" ON public.public_profiles
  FOR SELECT USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Public profiles insert own" ON public.public_profiles;
CREATE POLICY "Public profiles insert own" ON public.public_profiles
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Public profiles update own" ON public.public_profiles;
CREATE POLICY "Public profiles update own" ON public.public_profiles
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Rooms: visible to authenticated students, owners manage their rooms
DROP POLICY IF EXISTS "Rooms select active" ON public.rooms;
CREATE POLICY "Rooms select active" ON public.rooms
  FOR SELECT USING (auth.role() = 'authenticated' AND status = 'active');

DROP POLICY IF EXISTS "Rooms insert authenticated" ON public.rooms;
CREATE POLICY "Rooms insert authenticated" ON public.rooms
  FOR INSERT WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Rooms update owner" ON public.rooms;
CREATE POLICY "Rooms update owner" ON public.rooms
  FOR UPDATE USING (auth.uid() = owner_id);

-- Room members: authenticated read, self join open rooms or owner manages
DROP POLICY IF EXISTS "Room members select" ON public.room_members;
CREATE POLICY "Room members select" ON public.room_members
  FOR SELECT USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Room members insert" ON public.room_members;
CREATE POLICY "Room members insert" ON public.room_members
  FOR INSERT WITH CHECK (
    auth.uid() = user_id OR
    EXISTS (SELECT 1 FROM public.rooms r WHERE r.id = room_id AND r.owner_id = auth.uid())
  );

DROP POLICY IF EXISTS "Room members update" ON public.room_members;
CREATE POLICY "Room members update" ON public.room_members
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM public.rooms r WHERE r.id = room_id AND r.owner_id = auth.uid())
  );

-- Room join requests: applicant or room owner/moderator
DROP POLICY IF EXISTS "Room join requests select" ON public.room_join_requests;
CREATE POLICY "Room join requests select" ON public.room_join_requests
  FOR SELECT USING (
    auth.uid() = user_id OR
    EXISTS (SELECT 1 FROM public.rooms r WHERE r.id = room_id AND r.owner_id = auth.uid())
  );

DROP POLICY IF EXISTS "Room join requests insert" ON public.room_join_requests;
CREATE POLICY "Room join requests insert" ON public.room_join_requests
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Room join requests update" ON public.room_join_requests;
CREATE POLICY "Room join requests update" ON public.room_join_requests
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM public.rooms r WHERE r.id = room_id AND r.owner_id = auth.uid())
  );

-- Posts: campus posts visible to all verified; room posts only to open rooms or active members
DROP POLICY IF EXISTS "Posts select policy" ON public.posts;
CREATE POLICY "Posts select policy" ON public.posts
  FOR SELECT USING (
    status = 'published' AND (
      room_id IS NULL OR
      EXISTS (SELECT 1 FROM public.rooms r WHERE r.id = room_id AND r.join_policy = 'open') OR
      EXISTS (SELECT 1 FROM public.room_members rm WHERE rm.room_id = posts.room_id AND rm.user_id = auth.uid() AND rm.membership_status = 'active')
    )
  );

DROP POLICY IF EXISTS "Posts insert policy" ON public.posts;
CREATE POLICY "Posts insert policy" ON public.posts
  FOR INSERT WITH CHECK (
    auth.uid() = author_id AND (
      room_id IS NULL OR
      EXISTS (SELECT 1 FROM public.room_members rm WHERE rm.room_id = posts.room_id AND rm.user_id = auth.uid() AND rm.membership_status = 'active') OR
      EXISTS (SELECT 1 FROM public.rooms r WHERE r.id = room_id AND r.join_policy = 'open')
    )
  );

DROP POLICY IF EXISTS "Posts update own or moderator" ON public.posts;
CREATE POLICY "Posts update own or moderator" ON public.posts
  FOR UPDATE USING (
    auth.uid() = author_id OR
    EXISTS (SELECT 1 FROM public.private_profiles p WHERE p.id = auth.uid() AND p.role IN ('moderator', 'admin'))
  );

DROP POLICY IF EXISTS "Posts delete own or moderator" ON public.posts;
CREATE POLICY "Posts delete own or moderator" ON public.posts
  FOR DELETE USING (
    auth.uid() = author_id OR
    EXISTS (SELECT 1 FROM public.private_profiles p WHERE p.id = auth.uid() AND p.role IN ('moderator', 'admin'))
  );

-- Comments: published visible to authenticated, authors insert/update/delete own
DROP POLICY IF EXISTS "Comments select published" ON public.comments;
CREATE POLICY "Comments select published" ON public.comments
  FOR SELECT USING (auth.role() = 'authenticated' AND status = 'published');

DROP POLICY IF EXISTS "Comments insert own" ON public.comments;
CREATE POLICY "Comments insert own" ON public.comments
  FOR INSERT WITH CHECK (auth.uid() = author_id);

DROP POLICY IF EXISTS "Comments delete own or moderator" ON public.comments;
CREATE POLICY "Comments delete own or moderator" ON public.comments
  FOR DELETE USING (
    auth.uid() = author_id OR
    EXISTS (SELECT 1 FROM public.private_profiles p WHERE p.id = auth.uid() AND p.role IN ('moderator', 'admin'))
  );

-- Votes: self CRUD
DROP POLICY IF EXISTS "Votes self access" ON public.votes;
CREATE POLICY "Votes self access" ON public.votes
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Poll votes: self CRUD
DROP POLICY IF EXISTS "Poll votes self access" ON public.poll_votes;
CREATE POLICY "Poll votes self access" ON public.poll_votes
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- DM Requests: sender or recipient only
DROP POLICY IF EXISTS "DM requests participant select" ON public.dm_requests;
CREATE POLICY "DM requests participant select" ON public.dm_requests
  FOR SELECT USING (auth.uid() = sender_id OR auth.uid() = recipient_id);

DROP POLICY IF EXISTS "DM requests sender insert" ON public.dm_requests;
CREATE POLICY "DM requests sender insert" ON public.dm_requests
  FOR INSERT WITH CHECK (auth.uid() = sender_id);

DROP POLICY IF EXISTS "DM requests recipient update" ON public.dm_requests;
CREATE POLICY "DM requests recipient update" ON public.dm_requests
  FOR UPDATE USING (auth.uid() = recipient_id);

-- Conversations: participants only
DROP POLICY IF EXISTS "Conversations participant access" ON public.conversations;
CREATE POLICY "Conversations participant access" ON public.conversations
  FOR ALL USING (auth.uid() = participant_1 OR auth.uid() = participant_2)
  WITH CHECK (auth.uid() = participant_1 OR auth.uid() = participant_2);

-- Direct Messages: strictly accessible only by the two conversation participants
DROP POLICY IF EXISTS "Direct messages participant access" ON public.direct_messages;
CREATE POLICY "Direct messages participant access" ON public.direct_messages
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id AND (c.participant_1 = auth.uid() OR c.participant_2 = auth.uid())
    )
  );

DROP POLICY IF EXISTS "Direct messages send policy" ON public.direct_messages;
CREATE POLICY "Direct messages send policy" ON public.direct_messages
  FOR INSERT WITH CHECK (
    auth.uid() = sender_id AND
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id AND (c.participant_1 = auth.uid() OR c.participant_2 = auth.uid())
    )
  );

-- Blocks: blocker manages own blocks
DROP POLICY IF EXISTS "Blocks self access" ON public.blocks;
CREATE POLICY "Blocks self access" ON public.blocks
  FOR ALL USING (auth.uid() = blocker_id) WITH CHECK (auth.uid() = blocker_id);

-- Reports: reporter creates/views own; moderators view/review all
DROP POLICY IF EXISTS "Reports insert by reporter" ON public.reports;
CREATE POLICY "Reports insert by reporter" ON public.reports
  FOR INSERT WITH CHECK (auth.uid() = reporter_id);

DROP POLICY IF EXISTS "Reports viewable by reporter or moderator" ON public.reports;
CREATE POLICY "Reports viewable by reporter or moderator" ON public.reports
  FOR SELECT USING (
    auth.uid() = reporter_id OR
    EXISTS (SELECT 1 FROM public.private_profiles p WHERE p.id = auth.uid() AND p.role IN ('moderator', 'admin'))
  );

DROP POLICY IF EXISTS "Reports moderator update" ON public.reports;
CREATE POLICY "Reports moderator update" ON public.reports
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM public.private_profiles p WHERE p.id = auth.uid() AND p.role IN ('moderator', 'admin'))
  );

-- Moderation actions & Audit logs: moderators/admins only
DROP POLICY IF EXISTS "Moderation actions moderator access" ON public.moderation_actions;
CREATE POLICY "Moderation actions moderator access" ON public.moderation_actions
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.private_profiles p WHERE p.id = auth.uid() AND p.role IN ('moderator', 'admin'))
  );

DROP POLICY IF EXISTS "Audit logs moderator access" ON public.audit_logs;
CREATE POLICY "Audit logs moderator access" ON public.audit_logs
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.private_profiles p WHERE p.id = auth.uid() AND p.role IN ('moderator', 'admin'))
  );

-- Notifications: recipient reads/updates own, authenticated actors can trigger
DROP POLICY IF EXISTS "Notifications recipient select" ON public.notifications;
CREATE POLICY "Notifications recipient select" ON public.notifications
  FOR SELECT USING (auth.uid() = recipient_id);

DROP POLICY IF EXISTS "Notifications recipient update" ON public.notifications;
CREATE POLICY "Notifications recipient update" ON public.notifications
  FOR UPDATE USING (auth.uid() = recipient_id);

DROP POLICY IF EXISTS "Notifications insert authenticated" ON public.notifications;
CREATE POLICY "Notifications insert authenticated" ON public.notifications
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

-- Bookmarks: self CRUD
DROP POLICY IF EXISTS "Bookmarks self access" ON public.bookmarks;
CREATE POLICY "Bookmarks self access" ON public.bookmarks
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
