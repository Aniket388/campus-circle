-- ==============================================================================
-- CAMPUS CIRCLE V2 IDEMPOTENT MIGRATION:
-- Upgrades existing Supabase PostgreSQL projects safely:
-- 1. Adds Profile Builder columns & enforces compulsory gender constraint
-- 2. Expands rooms.category constraint to all 12 NIET channels
-- 3. Adds missing poll_votes table
-- 4. Unifies comments.parent_id column name
-- 5. Installs complete Row Level Security (RLS) policies on all 17 tables
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Upgrade public_profiles for Profile Builder + Compulsory Gender
ALTER TABLE public.public_profiles
  ADD COLUMN IF NOT EXISTS avatar_style TEXT NOT NULL DEFAULT 'blue',
  ADD COLUMN IF NOT EXISTS branch TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS academic_year TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS campus_status TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS skills_interests TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS clubs TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS profile_completed BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE public.public_profiles
SET gender = 'Male'
WHERE gender IS NULL OR gender NOT IN ('Male', 'Female', 'Non-binary');

ALTER TABLE public.public_profiles DROP CONSTRAINT IF EXISTS public_profiles_gender_check;
ALTER TABLE public.public_profiles
  ADD CONSTRAINT public_profiles_gender_check CHECK (gender IN ('Male', 'Female', 'Non-binary'));

ALTER TABLE public.public_profiles DROP CONSTRAINT IF EXISTS public_profiles_avatar_style_check;
ALTER TABLE public.public_profiles
  ADD CONSTRAINT public_profiles_avatar_style_check CHECK (avatar_style IN ('blue', 'pink'));

-- 2. Expand rooms.category CHECK constraint to all 12 NIET channels
ALTER TABLE public.rooms DROP CONSTRAINT IF EXISTS rooms_category_check;
ALTER TABLE public.rooms
  ADD CONSTRAINT rooms_category_check CHECK (category IN (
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
  ));

-- 3. Add missing poll_votes table
CREATE TABLE IF NOT EXISTS public.poll_votes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  post_id UUID NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  option_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(post_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_poll_votes_post_id ON public.poll_votes(post_id);

-- 4. Unify comments.parent_id (rename parent_comment_id if present)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'comments' AND column_name = 'parent_comment_id'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'comments' AND column_name = 'parent_id'
  ) THEN
    ALTER TABLE public.comments RENAME COLUMN parent_comment_id TO parent_id;
  END IF;
END $$;

-- 5. Enable RLS & apply complete policies across all 17 tables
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

DROP POLICY IF EXISTS "Private profile self access only" ON public.private_profiles;
CREATE POLICY "Private profile self access only" ON public.private_profiles
  FOR ALL USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Public profiles read by authenticated" ON public.public_profiles;
CREATE POLICY "Public profiles read by authenticated" ON public.public_profiles
  FOR SELECT USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Public profiles insert own" ON public.public_profiles;
CREATE POLICY "Public profiles insert own" ON public.public_profiles
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Public profiles update own" ON public.public_profiles;
CREATE POLICY "Public profiles update own" ON public.public_profiles
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Rooms select active" ON public.rooms;
CREATE POLICY "Rooms select active" ON public.rooms
  FOR SELECT USING (auth.role() = 'authenticated' AND status = 'active');

DROP POLICY IF EXISTS "Rooms insert authenticated" ON public.rooms;
CREATE POLICY "Rooms insert authenticated" ON public.rooms
  FOR INSERT WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Rooms update owner" ON public.rooms;
CREATE POLICY "Rooms update owner" ON public.rooms
  FOR UPDATE USING (auth.uid() = owner_id);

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

DROP POLICY IF EXISTS "Votes self access" ON public.votes;
CREATE POLICY "Votes self access" ON public.votes
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Poll votes self access" ON public.poll_votes;
CREATE POLICY "Poll votes self access" ON public.poll_votes
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "DM requests participant select" ON public.dm_requests;
CREATE POLICY "DM requests participant select" ON public.dm_requests
  FOR SELECT USING (auth.uid() = sender_id OR auth.uid() = recipient_id);

DROP POLICY IF EXISTS "DM requests sender insert" ON public.dm_requests;
CREATE POLICY "DM requests sender insert" ON public.dm_requests
  FOR INSERT WITH CHECK (auth.uid() = sender_id);

DROP POLICY IF EXISTS "DM requests recipient update" ON public.dm_requests;
CREATE POLICY "DM requests recipient update" ON public.dm_requests
  FOR UPDATE USING (auth.uid() = recipient_id);

DROP POLICY IF EXISTS "Conversations participant access" ON public.conversations;
CREATE POLICY "Conversations participant access" ON public.conversations
  FOR ALL USING (auth.uid() = participant_1 OR auth.uid() = participant_2)
  WITH CHECK (auth.uid() = participant_1 OR auth.uid() = participant_2);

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

DROP POLICY IF EXISTS "Blocks self access" ON public.blocks;
CREATE POLICY "Blocks self access" ON public.blocks
  FOR ALL USING (auth.uid() = blocker_id) WITH CHECK (auth.uid() = blocker_id);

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

DROP POLICY IF EXISTS "Notifications recipient select" ON public.notifications;
CREATE POLICY "Notifications recipient select" ON public.notifications
  FOR SELECT USING (auth.uid() = recipient_id);

DROP POLICY IF EXISTS "Notifications recipient update" ON public.notifications;
CREATE POLICY "Notifications recipient update" ON public.notifications
  FOR UPDATE USING (auth.uid() = recipient_id);

DROP POLICY IF EXISTS "Notifications insert authenticated" ON public.notifications;
CREATE POLICY "Notifications insert authenticated" ON public.notifications
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Bookmarks self access" ON public.bookmarks;
CREATE POLICY "Bookmarks self access" ON public.bookmarks
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
