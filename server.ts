import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  validateNietEmail,
  generateAnonymousAlias,
  canAccessRoomContent,
  calculateTrendingScore,
  validatePollInput,
  validateMandatoryGender,
  maskEmailForDisplay,
  sanitizeZeroIdLeak,
  validateProfileBuilderInput,
  validatePasswordStrength,
} from './src/lib/logic.js';
import {
  isServerSupabaseConfigured,
  supabaseAdmin,
  createAnonAuthClient,
  verifySupabaseBearerToken,
  checkServerSupabaseTables,
} from './src/lib/supabaseAdmin.js';

const app = express();
app.use(express.json());

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value);
}

function getDb() {
  if (!supabaseAdmin) {
    throw new Error(
      'Supabase is not configured. Set VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY.'
    );
  }
  return supabaseAdmin;
}

function parseStringArray(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.filter((v): v is string => typeof v === 'string');
  }
  return [];
}

function formatCurrentUserPayload(priv: any, pub: any) {
  return {
    id: pub?.alias || 'student',
    email: maskEmailForDisplay(priv.email),
    email_verified: Boolean(priv.email_verified_at),
    onboarding_completed: Boolean(priv.onboarding_completed_at),
    role: priv.role || 'student',
    allow_dm_requests: priv.allow_dm_requests !== false,
    alias: pub?.alias || '',
    gender: pub?.gender || '',
    avatar_seed: pub?.avatar_seed || pub?.alias || 'student',
    avatar_style: pub?.avatar_style === 'pink' ? 'pink' : 'blue',
    branch: pub?.branch || '',
    academic_year: pub?.academic_year || '',
    campus_status: pub?.campus_status || '',
    skills_interests: parseStringArray(pub?.skills_interests),
    clubs: parseStringArray(pub?.clubs),
    bio: pub?.bio || '',
    profile_completed: Boolean(pub?.profile_completed || priv.onboarding_completed_at),
    has_password: Boolean(priv.password_set),
    auth_provider: 'supabase' as const,
  };
}

/**
 * Batch-fetches public_profiles for an array of user UUIDs (avoids PostgREST FK join issues).
 */
async function getPublicProfilesMap(userIds: string[]): Promise> {
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  const map = new Map<string, any>();
  if (uniqueIds.length === 0) return map;

  const { data } = await getDb()
    .from('public_profiles')
    .select('*')
    .in('user_id', uniqueIds);

  for (const row of data || []) {
    map.set(row.user_id, row);
  }
  return map;
}

/**
 * Returns Set of all user IDs blocked by OR blocking the given userId.
 */
async function getBlockedUserIds(userId: string): Promise<Set<string>> {
  const { data } = await getDb()
    .from('blocks')
    .select('blocker_id, blocked_id')
    .or(`blocker_id.eq.${userId},blocked_id.eq.${userId}`);

  const blocked = new Set<string>();
  for (const row of data || []) {
    if (row.blocker_id === userId) blocked.add(row.blocked_id);
    if (row.blocked_id === userId) blocked.add(row.blocker_id);
  }
  return blocked;
}

/**
 * Looks up a room safely by either UUID or slug.
 */
async function findRoomByIdOrSlug(idOrSlug: string) {
  const db = getDb();
  const query = isValidUuid(idOrSlug)
    ? db.from('rooms').select('*').eq('id', idOrSlug).maybeSingle()
    : db.from('rooms').select('*').eq('slug', idOrSlug).maybeSingle();
  const { data } = await query;
  return data;
}

/**
 * Ensures a verified Supabase Auth user (@niet.co.in) has rows in private_profiles & public_profiles.
 */
async function syncVerifiedSupabaseUser(sbUser: { id: string; email?: string | null }) {
  const emailCheck = validateNietEmail(sbUser.email || '');
  if (!emailCheck.valid || !emailCheck.normalizedEmail) {
    return null;
  }

  const db = getDb();
  const userId = sbUser.id;
  const normalizedEmail = emailCheck.normalizedEmail;

  let { data: priv } = await db
    .from('private_profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (!priv) {
    const { data: inserted, error } = await db
      .from('private_profiles')
      .upsert(
        {
          id: userId,
          email: normalizedEmail,
          email_verified_at: new Date().toISOString(),
          account_status: 'active',
          role: 'student',
        },
        { onConflict: 'id' }
      )
      .select('*')
      .single();

    if (error) {
      throw new Error(`Failed to initialize private_profiles: ${error.message}`);
    }
    priv = inserted;
  }

  let { data: pub } = await db
    .from('public_profiles')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (!pub) {
    const { data: aliasRows } = await db.from('public_profiles').select('alias');
    const existingAliases = (aliasRows || []).map((r: any) => r.alias);
    const alias = generateAnonymousAlias(existingAliases);

    const { data: insertedPub, error: pubErr } = await db
      .from('public_profiles')
      .insert({
        user_id: userId,
        alias,
        gender: 'Female',
        avatar_seed: alias,
        avatar_style: 'blue',
        bio: '',
        profile_completed: false,
      })
      .select('*')
      .single();

    if (pubErr) {
      throw new Error(`Failed to initialize public_profiles: ${pubErr.message}`);
    }
    pub = insertedPub;
  }

  return { user: priv, publicProfile: pub };
}

function getRawBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.substring(7).trim();
  }
  return null;
}

async function resolveAuthenticatedUser(req: Request) {
  const token = getRawBearerToken(req);
  if (!token || !isServerSupabaseConfigured()) return null;

  const sbUser = await verifySupabaseBearerToken(token);
  if (!sbUser) return null;

  return syncVerifiedSupabaseUser(sbUser);
}

async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const resolved = await resolveAuthenticatedUser(req);
    if (!resolved) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (resolved.user.account_status !== 'active') {
      return res.status(403).json({ error: `Account is ${resolved.user.account_status}` });
    }
    (req as any).user = resolved.user;
    (req as any).publicProfile = resolved.publicProfile;
    next();
  } catch (err: any) {
    return res.status(401).json({ error: err?.message || 'Session verification failed' });
  }
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  requireAuth(req, res, () => {
    const user = (req as any).user;
    if (user.role !== 'admin' && user.role !== 'moderator') {
      return res.status(403).json({ error: 'Moderator or Admin privileges required' });
    }
    next();
  });
}

// ==============================================================================
// AUTHENTICATION & PROFILE BUILDER API
// ==============================================================================

app.post('/api/auth/supabase-sync', async (req: Request, res: Response) => {
  try {
    const token = getRawBearerToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Supabase access token is required' });
    }
    if (!isServerSupabaseConfigured()) {
      return res.status(503).json({ error: 'Supabase is not configured on this server' });
    }

    const sbUser = await verifySupabaseBearerToken(token);
    if (!sbUser) {
      return res.status(401).json({ error: 'Invalid or expired Supabase session token' });
    }

    const emailCheck = validateNietEmail(sbUser.email || '');
    if (!emailCheck.valid) {
      return res.status(403).json({
        error: emailCheck.error || 'Only verified @niet.co.in email addresses are permitted',
      });
    }

    const synced = await syncVerifiedSupabaseUser(sbUser);
    if (!synced) {
      return res.status(500).json({ error: 'Unable to synchronize student profile' });
    }

    const needsPasswordSetup = !Boolean(synced.user.password_set);
    const needsProfileSetup = !Boolean(
      synced.user.onboarding_completed_at && synced.publicProfile?.profile_completed
    );

    return res.json({
      user: formatCurrentUserPayload(synced.user, synced.publicProfile),
      needsPasswordSetup,
      needsProfileSetup,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Sync failed' });
  }
});

// Direct password login fallback (verifies directly against Supabase Auth)
app.post('/api/auth/login', async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body || {};
    const emailCheck = validateNietEmail(email);
    if (!emailCheck.valid || !emailCheck.normalizedEmail) {
      return res.status(400).json({ error: emailCheck.error || 'Valid @niet.co.in email is required' });
    }
    if (!password || typeof password !== 'string') {
      return res.status(400).json({ error: 'Password is required' });
    }

    const anonClient = createAnonAuthClient();
    if (!anonClient) {
      return res.status(503).json({ error: 'Supabase Auth is not configured' });
    }

    const { data, error } = await anonClient.auth.signInWithPassword({
      email: emailCheck.normalizedEmail,
      password,
    });

    if (error || !data.session || !data.user) {
      return res.status(401).json({ error: 'Invalid college email or password' });
    }

    const synced = await syncVerifiedSupabaseUser(data.user);
    if (!synced) {
      return res.status(403).json({ error: 'Only @niet.co.in accounts are permitted' });
    }

    const needsProfileSetup = !Boolean(
      synced.user.onboarding_completed_at && synced.publicProfile?.profile_completed
    );

    return res.json({
      token: data.session.access_token,
      user: formatCurrentUserPayload(synced.user, synced.publicProfile),
      needsProfileSetup,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Login failed' });
  }
});

// Guard legacy local-only OTP endpoints so production exclusively uses Supabase Email OTP
app.post('/api/auth/otp/request', (_req: Request, res: Response) => {
  return res.status(503).json({
    error: 'Email OTP is handled directly via Supabase Auth. Please check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
  });
});

app.post('/api/auth/otp/verify', (_req: Request, res: Response) => {
  return res.status(503).json({
    error: 'Email OTP verification is handled directly via Supabase Auth.',
  });
});

app.post('/api/auth/set-password', requireAuth, async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const { password, currentPassword } = req.body || {};

    const pwCheck = validatePasswordStrength(password);
    if (!pwCheck.valid) {
      return res.status(400).json({ error: pwCheck.error || 'Password does not meet security requirements.' });
    }

    const db = getDb();

    // If changing an existing password from Settings, verify currentPassword first
    if (Boolean(user.password_set)) {
      if (!currentPassword || typeof currentPassword !== 'string') {
        return res.status(400).json({ error: 'Current password is required to change an existing password.' });
      }
      const anonClient = createAnonAuthClient();
      if (!anonClient) {
        return res.status(503).json({ error: 'Auth verification unavailable' });
      }
      const { error: verifyErr } = await anonClient.auth.signInWithPassword({
        email: user.email,
        password: currentPassword,
      });
      if (verifyErr) {
        return res.status(401).json({ error: 'Current password is incorrect.' });
      }
    }

    const { error: updateAuthErr } = await db.auth.admin.updateUserById(user.id, { password });
    if (updateAuthErr) {
      return res.status(400).json({ error: updateAuthErr.message });
    }

    const { data: updatedPriv } = await db
      .from('private_profiles')
      .update({ password_set: true, updated_at: new Date().toISOString() })
      .eq('id', user.id)
      .select('*')
      .single();

    const { data: pub } = await db
      .from('public_profiles')
      .select('*')
      .eq('user_id', user.id)
      .single();

    return res.json({
      message: Boolean(user.password_set)
        ? 'Password updated successfully.'
        : 'Password saved! You can now sign in with your @niet.co.in email and password anytime.',
      user: formatCurrentUserPayload(updatedPriv || { ...user, password_set: true }, pub),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Could not update password' });
  }
});

app.get('/api/auth/me', async (req: Request, res: Response) => {
  try {
    const resolved = await resolveAuthenticatedUser(req);
    if (!resolved) {
      return res.json({ user: null });
    }
    return res.json({
      user: formatCurrentUserPayload(resolved.user, resolved.publicProfile),
    });
  } catch {
    return res.json({ user: null });
  }
});

async function handleProfileBuilderSave(req: Request, res: Response) {
  try {
    const user = (req as any).user;
    const currentPub = (req as any).publicProfile;
    const db = getDb();

    const validation = validateProfileBuilderInput({
      alias: req.body.alias ?? currentPub?.alias,
      gender: req.body.gender ?? currentPub?.gender,
      avatar_seed: req.body.avatar_seed ?? req.body.alias ?? currentPub?.avatar_seed,
      avatar_style: req.body.avatar_style ?? currentPub?.avatar_style ?? 'blue',
      branch: req.body.branch ?? currentPub?.branch ?? '',
      academic_year: req.body.academic_year ?? currentPub?.academic_year ?? '',
      campus_status: req.body.campus_status ?? currentPub?.campus_status ?? '',
      skills_interests: req.body.skills_interests ?? parseStringArray(currentPub?.skills_interests),
      clubs: req.body.clubs ?? parseStringArray(currentPub?.clubs),
      bio: req.body.bio ?? currentPub?.bio ?? '',
    });

    if (!validation.valid || !validation.cleaned) {
      return res.status(400).json({ error: validation.error || 'Invalid profile details' });
    }

    const cleaned = validation.cleaned;

    // Check case-insensitive alias uniqueness
    const { data: aliasConflict } = await db
      .from('public_profiles')
      .select('user_id')
      .ilike('alias', cleaned.alias)
      .neq('user_id', user.id)
      .maybeSingle();

    if (aliasConflict) {
      return res.status(409).json({
        error: 'This anonymous alias is already taken. Please pick or generate another.',
      });
    }

    const now = new Date().toISOString();
    const { data: updatedPub, error: pubErr } = await db
      .from('public_profiles')
      .upsert(
        {
          user_id: user.id,
          alias: cleaned.alias,
          gender: cleaned.gender,
          avatar_seed: cleaned.avatar_seed,
          avatar_style: cleaned.avatar_style,
          branch: cleaned.branch,
          academic_year: cleaned.academic_year,
          campus_status: cleaned.campus_status,
          skills_interests: cleaned.skills_interests,
          clubs: cleaned.clubs,
          bio: cleaned.bio,
          profile_completed: true,
          updated_at: now,
        },
        { onConflict: 'user_id' }
      )
      .select('*')
      .single();

    if (pubErr) {
      if (pubErr.code === '23505') {
        return res.status(409).json({ error: 'This anonymous alias is already in use.' });
      }
      return res.status(500).json({ error: pubErr.message });
    }

    const { data: updatedPriv } = await db
      .from('private_profiles')
      .update({
        onboarding_completed_at: user.onboarding_completed_at || now,
        updated_at: now,
      })
      .eq('id', user.id)
      .select('*')
      .single();

    return res.json({
      message: 'Student profile saved successfully.',
      user: formatCurrentUserPayload(updatedPriv || user, updatedPub),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to save profile' });
  }
}

app.post('/api/auth/onboarding', requireAuth, handleProfileBuilderSave);
app.post('/api/profile/builder', requireAuth, handleProfileBuilderSave);

app.post('/api/auth/logout', (_req: Request, res: Response) => {
  return res.json({ message: 'Signed out successfully' });
});

app.get('/api/system/supabase-status', requireAuth, async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const isAdmin = user.role === 'admin' || user.role === 'moderator';
    const isConfigured = isServerSupabaseConfigured();
    const { tablesReady, tableHealth } = await checkServerSupabaseTables();
    const db = getDb();

    const [usersRes, postsRes, roomsRes, convsRes] = await Promise.all([
      db.from('private_profiles').select('*', { count: 'exact', head: true }),
      db.from('posts').select('*', { count: 'exact', head: true }),
      db.from('rooms').select('*', { count: 'exact', head: true }),
      db.from('conversations').select('*', { count: 'exact', head: true }),
    ]);

    return res.json({
      isConfigured,
      supabaseUrl: isAdmin && isConfigured ? (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL) : null,
      authMode: 'supabase_otp',
      storageEngine: 'Supabase PostgreSQL (Cloud-Native + Full RLS)',
      tablesReady,
      tableHealth: isAdmin ? tableHealth : undefined,
      nietVerification: {
        domain: 'niet.co.in',
        otpLength: 6,
        method: 'Supabase Auth 6-digit Email OTP + Server JWT Verification + Zero-ID-Leak Vault',
      },
      localCounts: {
        users: usersRes.count || 0,
        posts: postsRes.count || 0,
        rooms: roomsRes.count || 0,
        conversations: convsRes.count || 0,
      },
      migrationFileAvailable: false,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Status check failed' });
  }
});

// ==============================================================================
// CAMPUS POSTS & FEEDS API
// ==============================================================================

app.get('/api/posts', requireAuth, async (req: Request, res: Response) => {
  try {
    const currentUserId = (req as any).user.id;
    const { tab = 'for-you', category, roomId, search } = req.query;
    const db = getDb();

    let query = db
      .from('posts')
      .select('id, author_id, room_id, category, title, body, poll_data, upvotes, downvotes, comment_count, status, created_at')
      .eq('status', 'published');

    if (roomId && typeof roomId === 'string') {
      if (!isValidUuid(roomId)) {
        return res.json({ posts: [] });
      }
      query = query.eq('room_id', roomId);
    }

    if (category && typeof category === 'string' && category !== 'All') {
      query = query.eq('category', category);
    }

    if (search && typeof search === 'string' && search.trim()) {
      const term = search.trim().replace(/[,()]/g, '');
      query = query.or(`title.ilike.%${term}%,body.ilike.%${term}%`);
    }

    query = query.order('created_at', { ascending: false }).limit(100);

    const { data: rawPosts, error } = await query;
    if (error) return res.status(500).json({ error: error.message });

    const [blockedIds, memberRowsRes, roomsRes] = await Promise.all([
      getBlockedUserIds(currentUserId),
      db
        .from('room_members')
        .select('room_id')
        .eq('user_id', currentUserId)
        .eq('membership_status', 'active'),
      db.from('rooms').select('id, name, slug, join_policy'),
    ]);

    const activeMemberRoomIds = new Set((memberRowsRes.data || []).map((r: any) => r.room_id));
    const roomMap = new Map<string, any>();
    for (const r of roomsRes.data || []) roomMap.set(r.id, r);

    // Filter out blocked authors & unauthorized private rooms
    let filtered = (rawPosts || []).filter((p: any) => {
      if (blockedIds.has(p.author_id)) return false;
      if (!roomId && p.room_id) {
        const room = roomMap.get(p.room_id);
        if (!room) return false;
        if (room.join_policy !== 'open' && !activeMemberRoomIds.has(p.room_id)) {
          return false;
        }
      }
      return true;
    });

    // Apply tab sorting
    if (tab === 'trending') {
      filtered.sort(
        (a: any, b: any) =>
          calculateTrendingScore({
            upvotes: b.upvotes,
            downvotes: b.downvotes,
            commentCount: b.comment_count,
            createdAt: b.created_at,
          }) -
          calculateTrendingScore({
            upvotes: a.upvotes,
            downvotes: a.downvotes,
            commentCount: a.comment_count,
            createdAt: a.created_at,
          })
      );
    } else if (tab === 'for-you') {
      filtered.sort((a: any, b: any) => {
        if (b.upvotes !== a.upvotes) return b.upvotes - a.upvotes;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
    }

    filtered = filtered.slice(0, 50);
    const postIds = filtered.map((p: any) => p.id);
    const authorIds = filtered.map((p: any) => p.author_id);

    const [profileMap, votesRes, bookmarksRes, pollVotesRes] = await Promise.all([
      getPublicProfilesMap(authorIds),
      postIds.length
        ? db
            .from('votes')
            .select('target_id, vote_value')
            .eq('user_id', currentUserId)
            .eq('target_type', 'post')
            .in('target_id', postIds)
        : Promise.resolve({ data: [] }),
      postIds.length
        ? db
            .from('bookmarks')
            .select('post_id')
            .eq('user_id', currentUserId)
            .in('post_id', postIds)
        : Promise.resolve({ data: [] }),
      postIds.length
        ? db
            .from('poll_votes')
            .select('post_id, option_id')
            .eq('user_id', currentUserId)
            .in('post_id', postIds)
        : Promise.resolve({ data: [] }),
    ]);

    const voteMap = new Map<string, number>();
    for (const v of votesRes.data || []) voteMap.set(v.target_id, v.vote_value);

    const bookmarkSet = new Set<string>((bookmarksRes.data || []).map((b: any) => b.post_id));

    const pollVoteMap = new Map<string, string>();
    for (const pv of pollVotesRes.data || []) pollVoteMap.set(pv.post_id, pv.option_id);

    const enriched = filtered.map((post: any) => {
      const author = profileMap.get(post.author_id);
      const room = post.room_id ? roomMap.get(post.room_id) : null;
      let parsedPoll = post.poll_data ? { ...post.poll_data } : null;
      if (parsedPoll && pollVoteMap.has(post.id)) {
        parsedPoll.userVotedOptionId = pollVoteMap.get(post.id);
      }

      return {
        id: post.id,
        category: post.category,
        title: post.title,
        body: post.body,
        poll: parsedPoll,
        upvotes: post.upvotes,
        downvotes: post.downvotes,
        comment_count: post.comment_count,
        created_at: post.created_at,
        author: {
          alias: author?.alias || 'NIET-Student',
          avatar_seed: author?.avatar_seed || author?.alias || 'student',
          avatar_style: author?.avatar_style === 'pink' ? 'pink' : 'blue',
        },
        room: room ? { id: room.id, name: room.name, slug: room.slug } : null,
        user_vote: voteMap.get(post.id) || 0,
        is_bookmarked: bookmarkSet.has(post.id),
      };
    });

    return res.json({ posts: enriched });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load posts' });
  }
});

app.post('/api/posts', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const { title, body, category = 'General', roomId, poll } = req.body;
    const db = getDb();

    if (!title || !title.trim()) {
      return res.status(400).json({ error: 'Post title is required' });
    }
    if (!body || !body.trim()) {
      return res.status(400).json({ error: 'Post content is required' });
    }

    const cleanRoomId = roomId && isValidUuid(roomId) ? roomId : null;
    if (roomId && !cleanRoomId) {
      return res.status(404).json({ error: 'Room not found' });
    }

    if (cleanRoomId) {
      const { data: room } = await db.from('rooms').select('*').eq('id', cleanRoomId).maybeSingle();
      if (!room) {
        return res.status(404).json({ error: 'Room not found' });
      }
      const { data: member } = await db
        .from('room_members')
        .select('*')
        .eq('room_id', cleanRoomId)
        .eq('user_id', userId)
        .maybeSingle();

      const access = canAccessRoomContent({
        joinPolicy: room.join_policy,
        membershipStatus: member?.membership_status,
        userRole: member?.role,
      });

      if (!access.canPost) {
        return res.status(403).json({ error: 'You must be an active member to post in this room' });
      }
    }

    let cleanPollObj: any = null;
    if (poll) {
      const rawOptions = Array.isArray(poll.options)
        ? poll.options.map((o: any) => (typeof o === 'string' ? o : o?.text || ''))
        : [];
      const pollValidation = validatePollInput(poll.question, rawOptions);
      if (!pollValidation.valid) {
        return res.status(400).json({ error: pollValidation.error || 'Invalid poll configuration' });
      }
      cleanPollObj = {
        question: pollValidation.cleanQuestion!,
        options: pollValidation.cleanOptions!.map((text, idx) => ({
          id: String(idx + 1),
          text,
          votes: 0,
        })),
      };
    }

    const { data: created, error } = await db
      .from('posts')
      .insert({
        author_id: userId,
        room_id: cleanRoomId,
        category,
        title: title.trim(),
        body: body.trim(),
        poll_data: cleanPollObj,
        upvotes: 1,
        downvotes: 0,
        comment_count: 0,
      })
      .select('id')
      .single();

    if (error || !created) {
      return res.status(500).json({ error: error?.message || 'Failed to create post' });
    }

    await db.from('votes').insert({
      user_id: userId,
      target_type: 'post',
      target_id: created.id,
      vote_value: 1,
    });

    return res.status(201).json({ id: created.id, message: 'Post created successfully' });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to create post' });
  }
});

app.get('/api/posts/:id', requireAuth, async (req: Request, res: Response) => {
  try {
    const currentUserId = (req as any).user.id;
    const { id } = req.params;
    if (!isValidUuid(id)) {
      return res.status(404).json({ error: 'Post not found' });
    }

    const db = getDb();
    const { data: post } = await db.from('posts').select('*').eq('id', id).maybeSingle();
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }

    const [rawCommentsRes, roomRes, voteRes, bookmarkRes, pollVoteRes, blockedIds] =
      await Promise.all([
        db
          .from('comments')
          .select('*')
          .eq('post_id', id)
          .eq('status', 'published')
          .order('created_at', { ascending: true }),
        post.room_id
          ? db.from('rooms').select('id, name, slug').eq('id', post.room_id).maybeSingle()
          : Promise.resolve({ data: null }),
        db
          .from('votes')
          .select('vote_value')
          .eq('user_id', currentUserId)
          .eq('target_type', 'post')
          .eq('target_id', id)
          .maybeSingle(),
        db
          .from('bookmarks')
          .select('id')
          .eq('user_id', currentUserId)
          .eq('post_id', id)
          .maybeSingle(),
        db
          .from('poll_votes')
          .select('option_id')
          .eq('post_id', id)
          .eq('user_id', currentUserId)
          .maybeSingle(),
        getBlockedUserIds(currentUserId),
      ]);

    const visibleComments = (rawCommentsRes.data || []).filter(
      (c: any) => !blockedIds.has(c.author_id)
    );
    const allUserIds = [post.author_id, ...visibleComments.map((c: any) => c.author_id)];
    const profileMap = await getPublicProfilesMap(allUserIds);

    const postAuthor = profileMap.get(post.author_id);
    let parsedPoll = post.poll_data ? { ...post.poll_data } : null;
    if (parsedPoll && pollVoteRes.data?.option_id) {
      parsedPoll.userVotedOptionId = pollVoteRes.data.option_id;
    }

    const comments = visibleComments.map((c: any) => {
      const cAuthor = profileMap.get(c.author_id);
      return {
        id: c.id,
        post_id: c.post_id,
        parent_id: c.parent_id,
        body: c.body,
        upvotes: c.upvotes,
        created_at: c.created_at,
        author: {
          alias: cAuthor?.alias || 'NIET-Student',
          avatar_seed: cAuthor?.avatar_seed || cAuthor?.alias || 'student',
          avatar_style: cAuthor?.avatar_style === 'pink' ? 'pink' : 'blue',
        },
      };
    });

    return res.json({
      post: {
        id: post.id,
        category: post.category,
        title: post.title,
        body: post.body,
        poll: parsedPoll,
        upvotes: post.upvotes,
        downvotes: post.downvotes,
        comment_count: post.comment_count,
        created_at: post.created_at,
        author: {
          alias: postAuthor?.alias || 'NIET-Student',
          avatar_seed: postAuthor?.avatar_seed || postAuthor?.alias || 'student',
          avatar_style: postAuthor?.avatar_style === 'pink' ? 'pink' : 'blue',
        },
        room: roomRes.data
          ? { id: roomRes.data.id, name: roomRes.data.name, slug: roomRes.data.slug }
          : null,
        user_vote: voteRes.data?.vote_value || 0,
        is_bookmarked: Boolean(bookmarkRes.data),
        comments,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load post' });
  }
});

app.post('/api/posts/:id/vote', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const { id } = req.params;
    const { value } = req.body;
    if (!isValidUuid(id)) return res.status(404).json({ error: 'Post not found' });

    const db = getDb();
    const { data: post } = await db.from('posts').select('id').eq('id', id).maybeSingle();
    if (!post) return res.status(404).json({ error: 'Post not found' });

    if (value === 0) {
      await db
        .from('votes')
        .delete()
        .eq('user_id', userId)
        .eq('target_type', 'post')
        .eq('target_id', id);
    } else {
      const val = value > 0 ? 1 : -1;
      await db.from('votes').upsert(
        { user_id: userId, target_type: 'post', target_id: id, vote_value: val },
        { onConflict: 'user_id,target_type,target_id' }
      );
    }

    const { data: allVotes } = await db
      .from('votes')
      .select('vote_value')
      .eq('target_type', 'post')
      .eq('target_id', id);

    let up = 0;
    let down = 0;
    for (const v of allVotes || []) {
      if (v.vote_value === 1) up++;
      else if (v.vote_value === -1) down++;
    }

    await db.from('posts').update({ upvotes: up, downvotes: down }).eq('id', id);

    return res.json({ upvotes: up, downvotes: down, user_vote: value });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Vote failed' });
  }
});

app.post('/api/posts/:id/poll/vote', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const { id } = req.params;
    const { optionId } = req.body;

    if (!isValidUuid(id)) return res.status(404).json({ error: 'Post not found' });
    if (!optionId || typeof optionId !== 'string') {
      return res.status(400).json({ error: 'Option ID is required to cast a vote' });
    }

    const db = getDb();
    const { data: post } = await db.from('posts').select('id, poll_data').eq('id', id).maybeSingle();
    if (!post) return res.status(404).json({ error: 'Post not found' });
    if (!post.poll_data || !Array.isArray(post.poll_data.options)) {
      return res.status(400).json({ error: 'This discussion does not contain a valid poll' });
    }

    const poll = {
      ...post.poll_data,
      options: post.poll_data.options.map((o: any) => ({ ...o })),
    };
    const targetOption = poll.options.find((opt: any) => String(opt.id) === String(optionId));
    if (!targetOption) {
      return res.status(400).json({ error: 'Selected option does not exist in this poll' });
    }

    const { data: existingVote } = await db
      .from('poll_votes')
      .select('option_id')
      .eq('post_id', id)
      .eq('user_id', userId)
      .maybeSingle();

    if (existingVote && String(existingVote.option_id) === String(optionId)) {
      return res.json({
        poll: { ...poll, userVotedOptionId: optionId },
        message: 'Vote already recorded',
      });
    }

    await db.from('poll_votes').upsert(
      { post_id: id, user_id: userId, option_id: optionId, created_at: new Date().toISOString() },
      { onConflict: 'post_id,user_id' }
    );

    // Recalculate authoritative vote counts from poll_votes table
    const { data: allPollVotes } = await db
      .from('poll_votes')
      .select('option_id')
      .eq('post_id', id);

    const counts = new Map<string, number>();
    for (const row of allPollVotes || []) {
      const key = String(row.option_id);
      counts.set(key, (counts.get(key) || 0) + 1);
    }

    poll.options = poll.options.map((opt: any) => ({
      ...opt,
      votes: counts.get(String(opt.id)) || 0,
    }));

    await db.from('posts').update({ poll_data: poll }).eq('id', id);

    return res.json({
      poll: { ...poll, userVotedOptionId: optionId },
      message: 'Anonymous vote cast successfully',
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Poll vote failed' });
  }
});

app.post('/api/posts/:id/comments', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const { id } = req.params;
    const { body, parent_id } = req.body;

    if (!isValidUuid(id)) return res.status(404).json({ error: 'Post not found' });
    if (!body || !body.trim()) {
      return res.status(400).json({ error: 'Comment text is required' });
    }

    const db = getDb();
    const { data: post } = await db
      .from('posts')
      .select('id, author_id, title, comment_count')
      .eq('id', id)
      .maybeSingle();

    if (!post) return res.status(404).json({ error: 'Post not found' });

    const cleanParentId = parent_id && isValidUuid(parent_id) ? parent_id : null;

    const { data: created, error } = await db
      .from('comments')
      .insert({
        post_id: id,
        author_id: userId,
        parent_id: cleanParentId,
        body: body.trim(),
      })
      .select('id')
      .single();

    if (error || !created) {
      return res.status(500).json({ error: error?.message || 'Failed to add comment' });
    }

    const { count: totalComments } = await db
      .from('comments')
      .select('*', { count: 'exact', head: true })
      .eq('post_id', id)
      .eq('status', 'published');

    await db
      .from('posts')
      .update({ comment_count: totalComments ?? (post.comment_count || 0) + 1 })
      .eq('id', id);

    if (post.author_id !== userId) {
      const actorAlias = (req as any).publicProfile?.alias || 'Someone';
      await db.from('notifications').insert({
        recipient_id: post.author_id,
        actor_id: userId,
        type: 'comment',
        title: 'New Comment',
        body: `${actorAlias} commented on your post: "${post.title.slice(0, 35)}..."`,
        link: '/feed',
      });
    }

    return res.status(201).json({ id: created.id, message: 'Comment added' });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to add comment' });
  }
});

app.post('/api/posts/:id/bookmark', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const { id } = req.params;
    if (!isValidUuid(id)) return res.status(404).json({ error: 'Post not found' });

    const db = getDb();
    const { data: existing } = await db
      .from('bookmarks')
      .select('id')
      .eq('user_id', userId)
      .eq('post_id', id)
      .maybeSingle();

    if (existing) {
      await db.from('bookmarks').delete().eq('id', existing.id);
      return res.json({ bookmarked: false });
    } else {
      await db.from('bookmarks').insert({ user_id: userId, post_id: id });
      return res.json({ bookmarked: true });
    }
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Bookmark update failed' });
  }
});

app.delete('/api/posts/:id', requireAuth, async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const { id } = req.params;
    if (!isValidUuid(id)) return res.status(404).json({ error: 'Post not found' });

    const db = getDb();
    const { data: post } = await db.from('posts').select('*').eq('id', id).maybeSingle();
    if (!post) return res.status(404).json({ error: 'Post not found' });

    const isAuthor = post.author_id === user.id;
    const isMod = user.role === 'admin' || user.role === 'moderator';

    if (!isAuthor && !isMod) {
      return res.status(403).json({ error: 'Unauthorized to delete this post' });
    }

    await db.from('posts').delete().eq('id', id);

    if (isMod && !isAuthor) {
      await db.from('audit_logs').insert({
        actor_id: user.id,
        action_type: 'post_delete',
        target_type: 'post',
        target_id: id,
        details: { reason: 'Moderator removal' },
      });
    }

    return res.json({ message: 'Post removed successfully' });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Delete failed' });
  }
});

// ==============================================================================
// ROOMS (STUDENT GROUPS) API
// ==============================================================================

app.get('/api/rooms', requireAuth, async (req: Request, res: Response) => {
  try {
    const currentUserId = (req as any).user.id;
    const { tab = 'all', category, search } = req.query;
    const db = getDb();

    let query = db.from('rooms').select('*').eq('status', 'active');
    if (category && typeof category === 'string' && category !== 'All') {
      query = query.eq('category', category);
    }
    if (search && typeof search === 'string' && search.trim()) {
      const term = search.trim().replace(/[,()]/g, '');
      query = query.or(`name.ilike.%${term}%,description.ilike.%${term}%`);
    }

    const { data: rooms, error } = await query;
    if (error) return res.status(500).json({ error: error.message });

    const roomList = rooms || [];
    const ownerIds = roomList.map((r: any) => r.owner_id);

    const [profileMap, membersRes, postsRes, pendingReqsRes] = await Promise.all([
      getPublicProfilesMap(ownerIds),
      db.from('room_members').select('room_id, user_id, role, membership_status').eq('membership_status', 'active'),
      db.from('posts').select('room_id').not('room_id', 'is', null).eq('status', 'published'),
      db
        .from('room_join_requests')
        .select('room_id')
        .eq('user_id', currentUserId)
        .eq('status', 'pending'),
    ]);

    const memberCountMap = new Map<string, number>();
    const myRoleMap = new Map<string, string>();
    for (const m of membersRes.data || []) {
      memberCountMap.set(m.room_id, (memberCountMap.get(m.room_id) || 0) + 1);
      if (m.user_id === currentUserId) {
        myRoleMap.set(m.room_id, m.role);
      }
    }

    const postCountMap = new Map<string, number>();
    for (const p of postsRes.data || []) {
      postCountMap.set(p.room_id, (postCountMap.get(p.room_id) || 0) + 1);
    }

    const pendingRoomIds = new Set((pendingReqsRes.data || []).map((r: any) => r.room_id));

    let enriched = roomList.map((room: any) => {
      const myRole = myRoleMap.get(room.id) || null;
      return {
        id: room.id,
        name: room.name,
        slug: room.slug,
        description: room.description,
        category: room.category,
        join_policy: room.join_policy,
        visibility: room.visibility,
        member_count: memberCountMap.get(room.id) || 0,
        post_count: postCountMap.get(room.id) || 0,
        owner_alias: profileMap.get(room.owner_id)?.alias || 'NIET-Student',
        is_member: myRole !== null,
        my_role: myRole,
        pending_request: pendingRoomIds.has(room.id),
      };
    });

    if (tab === 'my-rooms') {
      enriched = enriched.filter((r) => r.is_member);
    }

    enriched.sort((a, b) => b.member_count - a.member_count);
    return res.json({ rooms: enriched });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load rooms' });
  }
});

app.post('/api/rooms', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const { name, description, category = 'General', join_policy = 'request' } = req.body;
    const db = getDb();

    if (!name || !name.trim()) return res.status(400).json({ error: 'Room name is required' });
    if (!description || !description.trim()) {
      return res.status(400).json({ error: 'Room description is required' });
    }

    const slug =
      name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)+/g, '') +
      '-' +
      Math.floor(100 + Math.random() * 900);

    const { data: created, error } = await db
      .from('rooms')
      .insert({
        owner_id: userId,
        name: name.trim(),
        slug,
        description: description.trim(),
        category,
        join_policy,
      })
      .select('id, slug')
      .single();

    if (error || !created) {
      return res.status(400).json({ error: error?.message || 'Failed to create room' });
    }

    await db.from('room_members').insert({
      room_id: created.id,
      user_id: userId,
      role: 'owner',
      membership_status: 'active',
    });

    return res.status(201).json({ id: created.id, slug: created.slug, message: 'Room created successfully' });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to create room' });
  }
});

app.get('/api/rooms/:id', requireAuth, async (req: Request, res: Response) => {
  try {
    const currentUserId = (req as any).user.id;
    const room = await findRoomByIdOrSlug(req.params.id);
    if (!room) return res.status(404).json({ error: 'Room not found' });

    const db = getDb();
    const [ownerMap, memberCountRes, myMemRes, pendingRes] = await Promise.all([
      getPublicProfilesMap([room.owner_id]),
      db
        .from('room_members')
        .select('*', { count: 'exact', head: true })
        .eq('room_id', room.id)
        .eq('membership_status', 'active'),
      db
        .from('room_members')
        .select('role, membership_status')
        .eq('room_id', room.id)
        .eq('user_id', currentUserId)
        .eq('membership_status', 'active')
        .maybeSingle(),
      db
        .from('room_join_requests')
        .select('status')
        .eq('room_id', room.id)
        .eq('user_id', currentUserId)
        .eq('status', 'pending')
        .maybeSingle(),
    ]);

    const myMemberRole = myMemRes.data?.role || null;
    const isPending = Boolean(pendingRes.data);

    const access = canAccessRoomContent({
      joinPolicy: room.join_policy,
      membershipStatus: myMemberRole ? 'active' : isPending ? 'pending' : null,
      userRole: myMemberRole,
    });

    return res.json({
      room: {
        id: room.id,
        name: room.name,
        slug: room.slug,
        description: room.description,
        category: room.category,
        join_policy: room.join_policy,
        visibility: room.visibility,
        member_count: memberCountRes.count || 0,
        owner_alias: ownerMap.get(room.owner_id)?.alias || 'NIET-Student',
        is_owner: room.owner_id === currentUserId,
        is_member: myMemberRole !== null,
        my_role: myMemberRole,
        pending_request: isPending,
        access,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load room' });
  }
});

app.post('/api/rooms/:id/join', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const room = await findRoomByIdOrSlug(req.params.id);
    if (!room) return res.status(404).json({ error: 'Room not found' });

    const db = getDb();
    const { data: existingMember } = await db
      .from('room_members')
      .select('*')
      .eq('room_id', room.id)
      .eq('user_id', userId)
      .eq('membership_status', 'active')
      .maybeSingle();

    if (existingMember) {
      return res.status(400).json({ error: 'You are already a member of this room' });
    }

    if (room.join_policy === 'open') {
      await db.from('room_members').upsert(
        { room_id: room.id, user_id: userId, role: 'member', membership_status: 'active' },
        { onConflict: 'room_id,user_id' }
      );
      return res.json({ status: 'joined', message: 'Joined room successfully' });
    }

    if (room.join_policy === 'request') {
      const { data: existingReq } = await db
        .from('room_join_requests')
        .select('status')
        .eq('room_id', room.id)
        .eq('user_id', userId)
        .maybeSingle();

      if (existingReq?.status === 'pending') {
        return res.status(400).json({ error: 'A join request is already pending for this room' });
      }

      await db.from('room_join_requests').upsert(
        { room_id: room.id, user_id: userId, status: 'pending', created_at: new Date().toISOString() },
        { onConflict: 'room_id,user_id' }
      );

      const userAlias = (req as any).publicProfile?.alias || 'A student';
      await db.from('notifications').insert({
        recipient_id: room.owner_id,
        actor_id: userId,
        type: 'room_request',
        title: 'New Room Join Request',
        body: `${userAlias} requested to join your room "${room.name}"`,
        link: `/rooms/${room.slug}`,
      });

      return res.json({ status: 'requested', message: 'Join request submitted to room owner' });
    }

    return res.status(403).json({ error: 'This room is invite-only' });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to join room' });
  }
});

app.get('/api/rooms/:id/requests', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const room = await findRoomByIdOrSlug(req.params.id);
    if (!room) return res.status(404).json({ error: 'Room not found' });

    const db = getDb();
    const { data: mem } = await db
      .from('room_members')
      .select('role')
      .eq('room_id', room.id)
      .eq('user_id', userId)
      .maybeSingle();

    if (!mem || (mem.role !== 'owner' && mem.role !== 'moderator')) {
      return res.status(403).json({ error: 'Only room owners and moderators can review requests' });
    }

    const { data: reqs } = await db
      .from('room_join_requests')
      .select('*')
      .eq('room_id', room.id)
      .eq('status', 'pending')
      .order('created_at', { ascending: true });

    const profileMap = await getPublicProfilesMap((reqs || []).map((r: any) => r.user_id));
    const enriched = (reqs || []).map((r: any) => {
      const applicant = profileMap.get(r.user_id);
      return {
        ...r,
        applicant_alias: applicant?.alias || 'NIET-Student',
        applicant_avatar_seed: applicant?.avatar_seed || applicant?.alias || 'student',
      };
    });

    return res.json({ requests: sanitizeZeroIdLeak(enriched, userId) });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load room requests' });
  }
});

app.post('/api/rooms/:id/requests/:requestId', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const { requestId } = req.params;
    const { action } = req.body;
    const room = await findRoomByIdOrSlug(req.params.id);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    if (!isValidUuid(requestId)) return res.status(404).json({ error: 'Join request not found' });

    const db = getDb();
    const { data: mem } = await db
      .from('room_members')
      .select('role')
      .eq('room_id', room.id)
      .eq('user_id', userId)
      .maybeSingle();

    if (!mem || (mem.role !== 'owner' && mem.role !== 'moderator')) {
      return res.status(403).json({ error: 'Unauthorized to review requests' });
    }

    const { data: request } = await db
      .from('room_join_requests')
      .select('*')
      .eq('id', requestId)
      .eq('room_id', room.id)
      .maybeSingle();

    if (!request) return res.status(404).json({ error: 'Join request not found' });

    const now = new Date().toISOString();
    if (action === 'approve') {
      await db
        .from('room_join_requests')
        .update({ status: 'approved', reviewed_at: now, reviewed_by: userId })
        .eq('id', requestId);

      await db.from('room_members').upsert(
        { room_id: room.id, user_id: request.user_id, role: 'member', membership_status: 'active' },
        { onConflict: 'room_id,user_id' }
      );

      await db.from('notifications').insert({
        recipient_id: request.user_id,
        actor_id: userId,
        type: 'room_approved',
        title: 'Room Request Approved',
        body: `Your request to join "${room.name}" was approved!`,
        link: `/rooms/${room.slug}`,
      });

      return res.json({ message: 'Request approved and member added' });
    } else {
      await db
        .from('room_join_requests')
        .update({ status: 'rejected', reviewed_at: now, reviewed_by: userId })
        .eq('id', requestId);
      return res.json({ message: 'Request rejected' });
    }
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to review request' });
  }
});

// ==============================================================================
// PERSONAL CHAT REQUESTS & DIRECT MESSAGING API
// (Note: /api/messages/requests routes MUST remain above /api/messages/:conversationId)
// ==============================================================================

app.get('/api/messages/requests', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const db = getDb();

    const [incomingRes, sentRes] = await Promise.all([
      db
        .from('dm_requests')
        .select('*')
        .eq('recipient_id', userId)
        .eq('status', 'pending')
        .order('created_at', { ascending: false }),
      db
        .from('dm_requests')
        .select('*')
        .eq('sender_id', userId)
        .order('created_at', { ascending: false }),
    ]);

    const peerIds = [
      ...(incomingRes.data || []).map((r: any) => r.sender_id),
      ...(sentRes.data || []).map((r: any) => r.recipient_id),
    ];
    const profileMap = await getPublicProfilesMap(peerIds);

    const incoming = (incomingRes.data || []).map((r: any) => {
      const sender = profileMap.get(r.sender_id);
      return {
        ...r,
        sender_alias: sender?.alias || 'NIET-Student',
        sender_avatar_seed: sender?.avatar_seed || sender?.alias || 'student',
        sender_joined_at: sender?.created_at,
      };
    });

    const sent = (sentRes.data || []).map((r: any) => {
      const recipient = profileMap.get(r.recipient_id);
      return {
        ...r,
        recipient_alias: recipient?.alias || 'NIET-Student',
        recipient_avatar_seed: recipient?.avatar_seed || recipient?.alias || 'student',
      };
    });

    return res.json({
      incoming: sanitizeZeroIdLeak(incoming, userId),
      sent: sanitizeZeroIdLeak(sent, userId),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load chat requests' });
  }
});

app.post('/api/messages/requests', requireAuth, async (req: Request, res: Response) => {
  try {
    const senderId = (req as any).user.id;
    const { targetAlias, introNote } = req.body;
    const db = getDb();

    if (!targetAlias || !targetAlias.trim()) {
      return res.status(400).json({ error: 'Target student alias is required' });
    }

    const { data: targetProfile } = await db
      .from('public_profiles')
      .select('user_id, alias')
      .eq('alias', targetAlias.trim())
      .maybeSingle();

    if (!targetProfile) {
      return res.status(404).json({ error: 'Student profile not found' });
    }

    const recipientId = targetProfile.user_id;
    if (recipientId === senderId) {
      return res.status(400).json({ error: 'You cannot send a chat request to yourself' });
    }

    const blockedIds = await getBlockedUserIds(senderId);
    if (blockedIds.has(recipientId)) {
      return res.status(403).json({ error: 'Unable to send request to this account' });
    }

    const { data: recipientPriv } = await db
      .from('private_profiles')
      .select('allow_dm_requests')
      .eq('id', recipientId)
      .maybeSingle();

    if (recipientPriv && recipientPriv.allow_dm_requests === false) {
      return res.status(403).json({ error: 'This student has disabled direct chat requests' });
    }

    const { data: existing } = await db
      .from('dm_requests')
      .select('*')
      .eq('sender_id', senderId)
      .eq('recipient_id', recipientId)
      .maybeSingle();

    if (existing) {
      if (existing.status === 'accepted') {
        return res.status(400).json({ error: 'You already have an active conversation with this student' });
      }
      if (existing.status === 'pending') {
        return res.status(400).json({ error: 'Chat request is already pending' });
      }
      if (existing.status === 'rejected') {
        return res.status(400).json({ error: 'Chat request was previously declined' });
      }
    }

    const { data: created, error } = await db
      .from('dm_requests')
      .insert({
        sender_id: senderId,
        recipient_id: recipientId,
        intro_note: introNote ? introNote.trim() : null,
        status: 'pending',
      })
      .select('id')
      .single();

    if (error || !created) {
      return res.status(500).json({ error: error?.message || 'Failed to send chat request' });
    }

    const senderAlias = (req as any).publicProfile?.alias || 'A student';
    await db.from('notifications').insert({
      recipient_id: recipientId,
      actor_id: senderId,
      type: 'dm_request',
      title: 'New Chat Request',
      body: `${senderAlias} sent you a personal chat request`,
      link: '/messages/requests',
    });

    return res.status(201).json({ id: created.id, message: 'Chat request sent successfully' });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to send chat request' });
  }
});

app.post('/api/messages/requests/:id', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const { id } = req.params;
    const { action } = req.body;
    if (!isValidUuid(id)) return res.status(404).json({ error: 'Chat request not found' });

    const db = getDb();
    const { data: request } = await db
      .from('dm_requests')
      .select('*')
      .eq('id', id)
      .eq('recipient_id', userId)
      .maybeSingle();

    if (!request) {
      return res.status(404).json({ error: 'Chat request not found or not addressed to you' });
    }

    const now = new Date().toISOString();
    if (action === 'accept') {
      await db
        .from('dm_requests')
        .update({ status: 'accepted', reviewed_at: now })
        .eq('id', id);

      const [p1, p2] = [request.sender_id, request.recipient_id].sort();
      let { data: conv } = await db
        .from('conversations')
        .select('id')
        .eq('participant_1', p1)
        .eq('participant_2', p2)
        .maybeSingle();

      if (!conv) {
        const { data: newConv } = await db
          .from('conversations')
          .insert({
            participant_1: p1,
            participant_2: p2,
            created_from_request_id: id,
            last_message_at: now,
          })
          .select('id')
          .single();
        conv = newConv;
      }

      const myAlias = (req as any).publicProfile?.alias || 'Student';
      await db.from('notifications').insert({
        recipient_id: request.sender_id,
        actor_id: userId,
        type: 'dm_accepted',
        title: 'Chat Request Accepted',
        body: `${myAlias} accepted your chat request! You can now exchange private messages.`,
        link: `/messages/${conv?.id}`,
      });

      return res.json({ message: 'Chat request accepted', conversationId: conv?.id });
    } else {
      await db
        .from('dm_requests')
        .update({ status: 'rejected', reviewed_at: now })
        .eq('id', id);
      return res.json({ message: 'Chat request declined' });
    }
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to update chat request' });
  }
});

app.get('/api/messages', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const db = getDb();

    const { data: convs, error } = await db
      .from('conversations')
      .select('*')
      .or(`participant_1.eq.${userId},participant_2.eq.${userId}`)
      .order('last_message_at', { ascending: false });

    if (error) return res.status(500).json({ error: error.message });

    const convList = convs || [];
    const partnerIds = convList.map((c: any) =>
      c.participant_1 === userId ? c.participant_2 : c.participant_1
    );
    const convIds = convList.map((c: any) => c.id);

    const [profileMap, msgsRes] = await Promise.all([
      getPublicProfilesMap(partnerIds),
      convIds.length
        ? db
            .from('direct_messages')
            .select('conversation_id, body, created_at')
            .in('conversation_id', convIds)
            .order('created_at', { ascending: false })
        : Promise.resolve({ data: [] }),
    ]);

    const lastMsgMap = new Map<string, { body: string; created_at: string }>();
    for (const m of msgsRes.data || []) {
      if (!lastMsgMap.has(m.conversation_id)) {
        lastMsgMap.set(m.conversation_id, { body: m.body, created_at: m.created_at });
      }
    }

    const enriched = convList.map((c: any) => {
      const partnerId = c.participant_1 === userId ? c.participant_2 : c.participant_1;
      const partner = profileMap.get(partnerId);
      const lastMsg = lastMsgMap.get(c.id);
      return {
        ...c,
        partner_id: partnerId,
        partner_alias: partner?.alias || 'NIET-Student',
        partner_avatar_seed: partner?.avatar_seed || partner?.alias || 'student',
        last_message_body: lastMsg?.body || null,
        last_message_time: lastMsg?.created_at || c.last_message_at,
      };
    });

    return res.json({ conversations: sanitizeZeroIdLeak(enriched, userId) });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load conversations' });
  }
});

app.get('/api/messages/:conversationId', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const { conversationId } = req.params;
    if (!isValidUuid(conversationId)) {
      return res.status(404).json({ error: 'Conversation not found' });
    }

    const db = getDb();
    const { data: conv } = await db
      .from('conversations')
      .select('*')
      .eq('id', conversationId)
      .maybeSingle();

    if (!conv) return res.status(404).json({ error: 'Conversation not found' });
    if (conv.participant_1 !== userId && conv.participant_2 !== userId) {
      return res.status(403).json({ error: 'You do not have access to this conversation' });
    }

    const partnerId = conv.participant_1 === userId ? conv.participant_2 : conv.participant_1;
    const [profileMap, msgsRes] = await Promise.all([
      getPublicProfilesMap([userId, partnerId]),
      db
        .from('direct_messages')
        .select('*')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: true }),
    ]);

    const partnerProfile = profileMap.get(partnerId);
    const messages = (msgsRes.data || []).map((m: any) => ({
      ...m,
      sender_alias: profileMap.get(m.sender_id)?.alias || 'NIET-Student',
    }));

    return res.json({
      conversation: {
        id: conv.id,
        partner: {
          id: partnerProfile?.alias || 'anonymous_peer',
          alias: partnerProfile?.alias || 'NIET-Student',
          avatar_seed: partnerProfile?.avatar_seed || partnerProfile?.alias || 'student',
        },
        messages: sanitizeZeroIdLeak(messages, userId),
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load messages' });
  }
});

app.post('/api/messages/:conversationId', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const { conversationId } = req.params;
    const { body } = req.body;

    if (!isValidUuid(conversationId)) {
      return res.status(404).json({ error: 'Conversation not found' });
    }
    if (!body || !body.trim()) {
      return res.status(400).json({ error: 'Message content cannot be empty' });
    }

    const db = getDb();
    const { data: conv } = await db
      .from('conversations')
      .select('*')
      .eq('id', conversationId)
      .maybeSingle();

    if (!conv) return res.status(404).json({ error: 'Conversation not found' });
    if (conv.participant_1 !== userId && conv.participant_2 !== userId) {
      return res.status(403).json({ error: 'You do not have access to this conversation' });
    }

    const partnerId = conv.participant_1 === userId ? conv.participant_2 : conv.participant_1;
    const blockedIds = await getBlockedUserIds(userId);
    if (blockedIds.has(partnerId)) {
      return res.status(403).json({ error: 'Cannot send message; communication is blocked' });
    }

    const now = new Date().toISOString();
    const { data: created, error } = await db
      .from('direct_messages')
      .insert({
        conversation_id: conversationId,
        sender_id: userId,
        body: body.trim(),
        created_at: now,
      })
      .select('*')
      .single();

    if (error || !created) {
      return res.status(500).json({ error: error?.message || 'Failed to send message' });
    }

    await db.from('conversations').update({ last_message_at: now }).eq('id', conversationId);

    return res.status(201).json({
      message: sanitizeZeroIdLeak(created, userId),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to send message' });
  }
});

// ==============================================================================
// PUBLIC PROFILES API
// ==============================================================================

app.get('/api/profiles/:alias', requireAuth, async (req: Request, res: Response) => {
  try {
    const currentUserId = (req as any).user.id;
    const { alias } = req.params;
    const db = getDb();

    const { data: profile } = await db
      .from('public_profiles')
      .select('*')
      .eq('alias', alias)
      .maybeSingle();

    if (!profile) {
      return res.status(404).json({ error: 'Student profile not found' });
    }

    const { data: priv } = await db
      .from('private_profiles')
      .select('role, email, allow_dm_requests')
      .eq('id', profile.user_id)
      .maybeSingle();

    const isSelf = currentUserId === profile.user_id;
    let dmStatus: 'none' | 'pending' | 'accepted' | 'rejected' | 'self' = isSelf ? 'self' : 'none';
    let isBlocked = false;

    if (!isSelf) {
      const [dmReqRes, blockRes] = await Promise.all([
        db
          .from('dm_requests')
          .select('status')
          .or(
            `and(sender_id.eq.${currentUserId},recipient_id.eq.${profile.user_id}),and(sender_id.eq.${profile.user_id},recipient_id.eq.${currentUserId})`
          )
          .maybeSingle(),
        db
          .from('blocks')
          .select('blocker_id')
          .eq('blocker_id', currentUserId)
          .eq('blocked_id', profile.user_id)
          .maybeSingle(),
      ]);

      if (dmReqRes.data?.status) dmStatus = dmReqRes.data.status;
      if (blockRes.data) isBlocked = true;
    }

    const { count: postCount } = await db
      .from('posts')
      .select('*', { count: 'exact', head: true })
      .eq('author_id', profile.user_id)
      .eq('status', 'published');

    return res.json({
      profile: {
        alias: profile.alias,
        avatar_seed: profile.avatar_seed,
        avatar_style: profile.avatar_style === 'pink' ? 'pink' : 'blue',
        gender: profile.gender,
        branch: profile.branch || '',
        academic_year: profile.academic_year || '',
        campus_status: profile.campus_status || '',
        skills_interests: parseStringArray(profile.skills_interests),
        clubs: parseStringArray(profile.clubs),
        bio: profile.bio || '',
        profile_completed: Boolean(profile.profile_completed),
        role: priv?.role || 'student',
        created_at: profile.created_at,
        email: isSelf ? maskEmailForDisplay(priv?.email) : undefined,
        post_count: postCount || 0,
        allow_dm_requests: priv?.allow_dm_requests !== false,
        dm_status: dmStatus,
        is_blocked: isBlocked,
        is_self: isSelf,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load profile' });
  }
});

// ==============================================================================
// SAFETY, REPORTING & ADMIN MODERATION API
// ==============================================================================

app.post('/api/reports', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const { targetType, targetId, reason, description } = req.body;
    if (!targetType || !targetId || !reason) {
      return res.status(400).json({ error: 'Target type, target ID, and reason are required' });
    }

    const { error } = await getDb().from('reports').insert({
      reporter_id: userId,
      target_type: targetType,
      target_id: String(targetId),
      reason,
      description: description ? description.trim() : '',
    });

    if (error) return res.status(400).json({ error: error.message });

    return res.status(201).json({
      message: 'Thank you for helping keep Campus Circle safe. Report submitted for review.',
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to submit report' });
  }
});

app.post('/api/blocks', requireAuth, async (req: Request, res: Response) => {
  try {
    const blockerId = (req as any).user.id;
    const { targetAlias } = req.body;
    const db = getDb();

    const { data: target } = await db
      .from('public_profiles')
      .select('user_id')
      .eq('alias', targetAlias)
      .maybeSingle();

    if (!target) return res.status(404).json({ error: 'User not found' });

    await db
      .from('blocks')
      .upsert({ blocker_id: blockerId, blocked_id: target.user_id }, { onConflict: 'blocker_id,blocked_id' });

    return res.json({ message: 'User blocked' });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Block failed' });
  }
});

app.get('/api/admin/reports', requireAdmin, async (req: Request, res: Response) => {
  try {
    const adminId = (req as any).user.id;
    const { data: reports } = await getDb()
      .from('reports')
      .select('*')
      .order('created_at', { ascending: false });

    const profileMap = await getPublicProfilesMap((reports || []).map((r: any) => r.reporter_id));
    const enriched = (reports || []).map((r: any) => ({
      ...r,
      reporter_alias: profileMap.get(r.reporter_id)?.alias || 'NIET-Student',
    }));

    return res.json({ reports: sanitizeZeroIdLeak(enriched, adminId) });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load reports' });
  }
});

app.post('/api/admin/reports/:id/action', requireAdmin, async (req: Request, res: Response) => {
  try {
    const adminId = (req as any).user.id;
    const { id } = req.params;
    const { action, reason } = req.body;
    if (!isValidUuid(id)) return res.status(404).json({ error: 'Report not found' });

    const db = getDb();
    const { data: report } = await db.from('reports').select('*').eq('id', id).maybeSingle();
    if (!report) return res.status(404).json({ error: 'Report not found' });

    await db
      .from('reports')
      .update({
        status: 'reviewed',
        review_action: action,
        reviewed_by: adminId,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', id);

    if (action === 'content_removed' && report.target_type === 'post' && isValidUuid(report.target_id)) {
      await db.from('posts').update({ status: 'removed' }).eq('id', report.target_id);
    }

    await db.from('audit_logs').insert({
      actor_id: adminId,
      action_type: `moderation_${action}`,
      target_type: report.target_type,
      target_id: report.target_id,
      details: { reason: reason || 'Enforcing community standards' },
    });

    return res.json({ message: `Report marked as ${action}` });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Moderation action failed' });
  }
});

app.get('/api/admin/audit', requireAdmin, async (req: Request, res: Response) => {
  try {
    const adminId = (req as any).user.id;
    const { data: logs } = await getDb()
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    const profileMap = await getPublicProfilesMap((logs || []).map((l: any) => l.actor_id));
    const enriched = (logs || []).map((l: any) => ({
      ...l,
      actor_alias: profileMap.get(l.actor_id)?.alias || 'System',
    }));

    return res.json({ logs: sanitizeZeroIdLeak(enriched, adminId) });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load audit logs' });
  }
});

// ==============================================================================
// NOTIFICATIONS & SETTINGS API
// ==============================================================================

app.get('/api/notifications', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const { data: notifs } = await getDb()
      .from('notifications')
      .select('*')
      .eq('recipient_id', userId)
      .order('created_at', { ascending: false })
      .limit(50);

    return res.json({ notifications: sanitizeZeroIdLeak(notifs || [], userId) });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load notifications' });
  }
});

app.post('/api/notifications/read', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const { id } = req.body || {};
    const db = getDb();

    if (id && isValidUuid(id)) {
      await db
        .from('notifications')
        .update({ is_read: true })
        .eq('id', id)
        .eq('recipient_id', userId);
    } else {
      await db.from('notifications').update({ is_read: true }).eq('recipient_id', userId);
    }

    return res.json({ message: 'Notifications marked as read' });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to mark notifications read' });
  }
});

app.post('/api/settings', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const { allow_dm_requests, bio, gender } = req.body;
    const db = getDb();

    const pubUpdate: Record<string, any> = {};
    const privUpdate: Record<string, any> = {};

    if (gender !== undefined) {
      const genderCheck = validateMandatoryGender(gender);
      if (!genderCheck.valid || !genderCheck.normalizedGender) {
        return res.status(400).json({ error: genderCheck.error || 'Compulsory gender is required' });
      }
      pubUpdate.gender = genderCheck.normalizedGender;
    }

    if (typeof allow_dm_requests === 'boolean') {
      privUpdate.allow_dm_requests = allow_dm_requests;
    }

    if (typeof bio === 'string') {
      pubUpdate.bio = bio.trim().slice(0, 200);
    }

    const now = new Date().toISOString();
    if (Object.keys(pubUpdate).length > 0) {
      await db.from('public_profiles').update({ ...pubUpdate, updated_at: now }).eq('user_id', userId);
    }
    if (Object.keys(privUpdate).length > 0) {
      await db.from('private_profiles').update({ ...privUpdate, updated_at: now }).eq('id', userId);
    }

    return res.json({ message: 'Settings updated' });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to update settings' });
  }
});

app.all('/api/*', (_req: Request, res: Response) => {
  return res.status(404).json({ error: 'API endpoint not found' });
});

// ==============================================================================
// SERVER STARTUP (DEV VITE MIDDLEWARE / PRODUCTION STATIC DIST)
// ==============================================================================
async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Campus Circle server running on http://0.0.0.0:${PORT} (${isProduction ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
