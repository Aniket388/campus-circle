# Campus Circle — Supabase Architecture & Migration Guide

This directory contains the production-ready PostgreSQL database migrations and Row Level Security (RLS) policies for **Campus Circle** (NIET verified student community).

## 1. Migration File

- `supabase/migrations/20261015000000_campus_circle_init.sql`
  - Creates the core schema: `private_profiles`, `public_profiles`, `rooms`, `room_members`, `room_join_requests`, `posts`, `comments`, `votes`, `dm_requests`, `conversations`, `direct_messages`, `blocks`, `reports`, `moderation_actions`, `audit_logs`, `notifications`, `bookmarks`.
  - Sets up PostgreSQL indexes for high-throughput chronological feeds, participant lookups, and category filtering.
  - Enforces database Row Level Security (RLS) on all exposed tables.

## 2. Deploying to Supabase

### Prerequisites
1. Install Supabase CLI: `npm install -g supabase`
2. Create a project at [supabase.com](https://supabase.com).

### Applying Migrations
```bash
# Link your project
supabase link --project-ref your-project-id

# Push migrations
supabase db push
```

Alternatively, copy the SQL content from `supabase/migrations/20261015000000_campus_circle_init.sql` directly into the Supabase SQL Editor.

## 3. Configuring Email Verification for @niet.co.in

In your Supabase Dashboard:
1. Navigate to **Authentication** > **Providers** > **Email**.
2. Enable "Confirm email".
3. Under **Authentication** > **URL Configuration**, set Site URL to your application domain.
4. Set up an SMTP provider (e.g. Resend, SendGrid, or AWS SES) for reliable delivery to `@niet.co.in` inboxes.

## 4. Row Level Security Verification

All student data is partitioned by RLS:
- **Private Profiles**: Can only be read/updated by the authenticated user (`auth.uid() = id`).
- **Direct Messages**: Can only be selected or inserted by participants in an accepted conversation.
- **Private Rooms**: Content is accessible only to students with an active membership record.
- **Reports**: Visible to the original reporter and authorized moderators only.
