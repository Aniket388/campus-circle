import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  validateNietEmail,
  generateAnonymousAlias,
  canAccessRoomContent,
  canExchangeDirectMessages,
  filterProfileForContext,
  calculateTrendingScore,
  validatePollInput,
  validateMandatoryGender,
  maskEmailForDisplay,
  sanitizeZeroIdLeak,
  validateOtpCode,
  validateProfileBuilderInput,
  validatePasswordStrength,
} from './src/lib/logic.js';
import {
  isServerSupabaseConfigured,
  supabaseAdmin,
  verifySupabaseBearerToken,
  checkServerSupabaseTables,
} from './src/lib/supabaseAdmin.js';

// Ensure data directory exists
const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'campus_circle.db');
const db = new DatabaseSync(DB_PATH);

// Enable WAL mode and foreign keys for high performance and integrity
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

// ==============================================================================
// INITIALIZE SQLITE SCHEMA
// ==============================================================================
db.exec(`
  CREATE TABLE IF NOT EXISTS private_profiles (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    email_verified INTEGER NOT NULL DEFAULT 0,
    verification_token TEXT,
    account_status TEXT NOT NULL DEFAULT 'active',
    role TEXT NOT NULL DEFAULT 'student',
    onboarding_completed INTEGER NOT NULL DEFAULT 0,
    allow_dm_requests INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS public_profiles (
    user_id TEXT PRIMARY KEY,
    alias TEXT UNIQUE NOT NULL,
    gender TEXT NOT NULL,
    avatar_seed TEXT NOT NULL,
    bio TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES private_profiles(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS rooms (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL,
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL,
    visibility TEXT NOT NULL DEFAULT 'public',
    join_policy TEXT NOT NULL DEFAULT 'request',
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (owner_id) REFERENCES private_profiles(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS room_members (
    room_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'member',
    membership_status TEXT NOT NULL DEFAULT 'active',
    joined_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (room_id, user_id),
    FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES private_profiles(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS room_join_requests (
    id TEXT PRIMARY KEY,
    room_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    reviewed_at TEXT,
    reviewed_by TEXT,
    UNIQUE(room_id, user_id),
    FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES private_profiles(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS posts (
    id TEXT PRIMARY KEY,
    author_id TEXT NOT NULL,
    room_id TEXT,
    category TEXT NOT NULL DEFAULT 'General',
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    poll_data TEXT,
    status TEXT NOT NULL DEFAULT 'published',
    upvotes INTEGER NOT NULL DEFAULT 0,
    downvotes INTEGER NOT NULL DEFAULT 0,
    comment_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (author_id) REFERENCES private_profiles(id) ON DELETE CASCADE,
    FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS comments (
    id TEXT PRIMARY KEY,
    post_id TEXT NOT NULL,
    author_id TEXT NOT NULL,
    parent_id TEXT,
    body TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'published',
    upvotes INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
    FOREIGN KEY (author_id) REFERENCES private_profiles(id) ON DELETE CASCADE,
    FOREIGN KEY (parent_id) REFERENCES comments(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS votes (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    vote_value INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(user_id, target_type, target_id),
    FOREIGN KEY (user_id) REFERENCES private_profiles(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS dm_requests (
    id TEXT PRIMARY KEY,
    sender_id TEXT NOT NULL,
    recipient_id TEXT NOT NULL,
    intro_note TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    reviewed_at TEXT,
    UNIQUE(sender_id, recipient_id),
    FOREIGN KEY (sender_id) REFERENCES private_profiles(id) ON DELETE CASCADE,
    FOREIGN KEY (recipient_id) REFERENCES private_profiles(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    participant_1 TEXT NOT NULL,
    participant_2 TEXT NOT NULL,
    created_from_request_id TEXT,
    last_message_at TEXT NOT NULL DEFAULT (datetime('now')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(participant_1, participant_2),
    FOREIGN KEY (participant_1) REFERENCES private_profiles(id) ON DELETE CASCADE,
    FOREIGN KEY (participant_2) REFERENCES private_profiles(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS direct_messages (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    sender_id TEXT NOT NULL,
    body TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'sent',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
    FOREIGN KEY (sender_id) REFERENCES private_profiles(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS blocks (
    blocker_id TEXT NOT NULL,
    blocked_id TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (blocker_id, blocked_id),
    FOREIGN KEY (blocker_id) REFERENCES private_profiles(id) ON DELETE CASCADE,
    FOREIGN KEY (blocked_id) REFERENCES private_profiles(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS reports (
    id TEXT PRIMARY KEY,
    reporter_id TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    reason TEXT NOT NULL,
    description TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending',
    review_action TEXT,
    reviewed_by TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    reviewed_at TEXT,
    FOREIGN KEY (reporter_id) REFERENCES private_profiles(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS moderation_actions (
    id TEXT PRIMARY KEY,
    target_user_id TEXT NOT NULL,
    moderator_id TEXT NOT NULL,
    action_type TEXT NOT NULL,
    reason TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (target_user_id) REFERENCES private_profiles(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    actor_id TEXT,
    action_type TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    details TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    recipient_id TEXT NOT NULL,
    actor_id TEXT,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    link TEXT,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (recipient_id) REFERENCES private_profiles(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS bookmarks (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    post_id TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(user_id, post_id),
    FOREIGN KEY (user_id) REFERENCES private_profiles(id) ON DELETE CASCADE,
    FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS poll_votes (
    id TEXT PRIMARY KEY,
    post_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    option_id TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(post_id, user_id),
    FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES private_profiles(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES private_profiles(id) ON DELETE CASCADE
  );
`);

// ==============================================================================
// IDEMPOTENT SCHEMA UPGRADES & PASSWORD HASHING HELPERS
// ==============================================================================
function ensureColumn(table: string, column: string, definition: string) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function ensureSchemaUpgrades() {
  ensureColumn('private_profiles', 'otp_expires_at', 'TEXT');
  ensureColumn('private_profiles', 'otp_attempts', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('private_profiles', 'otp_sent_at', 'TEXT');
  ensureColumn('private_profiles', 'password_set', 'INTEGER NOT NULL DEFAULT 0');

  ensureColumn('public_profiles', 'avatar_style', "TEXT NOT NULL DEFAULT 'blue'");
  ensureColumn('public_profiles', 'branch', "TEXT DEFAULT ''");
  ensureColumn('public_profiles', 'academic_year', "TEXT DEFAULT ''");
  ensureColumn('public_profiles', 'campus_status', "TEXT DEFAULT ''");
  ensureColumn('public_profiles', 'skills_interests', "TEXT DEFAULT '[]'");
  ensureColumn('public_profiles', 'clubs', "TEXT DEFAULT '[]'");
  ensureColumn('public_profiles', 'profile_completed', 'INTEGER NOT NULL DEFAULT 0');

  // Ensure built-in demo accounts can sign in with password
  db.prepare(
    "UPDATE private_profiles SET password_set = 1 WHERE id IN ('usr_orbit_482', 'usr_nova_294', 'usr_pixel_731', 'usr_zenith_915')"
  ).run();
}

ensureSchemaUpgrades();

function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPasswordHash(password: string, storedHash: string): boolean {
  if (!storedHash || typeof storedHash !== 'string') return false;
  if (storedHash.startsWith('scrypt$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 3) return false;
    const [, salt, keyHex] = parts;
    const derived = crypto.scryptSync(password, salt, 64);
    const storedBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derived, storedBuf);
  }
  // Backwards-compatible check for legacy seeded sha256 records
  const legacyHash = crypto.createHash('sha256').update(password).digest('hex');
  const a = Buffer.from(legacyHash, 'utf8');
  const b = Buffer.from(storedHash, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function parseJsonStringArray(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.filter((v): v is string => typeof v === 'string');
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((v): v is string => typeof v === 'string');
      }
    } catch {
      return [];
    }
  }
  return [];
}

function createOpaqueSessionToken(userId: string): string {
  const token = 'tok_' + crypto.randomBytes(24).toString('hex');
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 7).toISOString();
  db.prepare(`
    INSERT INTO sessions (token, user_id, expires_at)
    VALUES (?, ?, ?)
  `).run(token, userId, expiresAt);
  return token;
}

// ==============================================================================
// SEED AUTHENTIC NIET CAMPUS DATA IF DATABASE IS EMPTY
// ==============================================================================
function seedInitialData() {
  const userCount = db.prepare('SELECT count(*) as count FROM private_profiles').get() as { count: number };
  if (userCount.count > 0) return;

  console.log('Seeding authentic NIET campus data...');

  const hashPassword = (pw: string) => hashPasswordScrypt(pw);

  // Seed Users:
  // Orbit-482 (student), Nova-294 (student), Pixel-731 (student), Zenith-915 (admin/moderator)
  const users = [
    {
      id: 'usr_orbit_482',
      email: 'student.orbit@niet.co.in',
      alias: 'Orbit-482',
      gender: 'Female',
      role: 'student',
      bio: 'B.Tech CSE 3rd Year • Open source contributor & robotics enthusiast',
    },
    {
      id: 'usr_nova_294',
      email: 'student.nova@niet.co.in',
      alias: 'Nova-294',
      gender: 'Male',
      role: 'student',
      bio: 'ECE 2nd Year • Exploring VLSI & embedded systems',
    },
    {
      id: 'usr_pixel_731',
      email: 'student.pixel@niet.co.in',
      alias: 'Pixel-731',
      gender: 'Male',
      role: 'student',
      bio: 'IT 4th Year • Placement prep & competitive programmer',
    },
    {
      id: 'usr_zenith_915',
      email: 'moderator.zenith@niet.co.in',
      alias: 'Zenith-915',
      gender: 'Non-binary',
      role: 'moderator',
      bio: 'Campus Circle Safety & Community Moderator • NIET',
    },
  ];

  const insertUser = db.prepare(`
    INSERT INTO private_profiles (id, email, password_hash, email_verified, onboarding_completed, role)
    VALUES (?, ?, ?, 1, 1, ?)
  `);

  const insertPublic = db.prepare(`
    INSERT INTO public_profiles (user_id, alias, gender, avatar_seed, bio)
    VALUES (?, ?, ?, ?, ?)
  `);

  for (const u of users) {
    insertUser.run(u.id, u.email, hashPassword('NietPassword123!'), u.role);
    insertPublic.run(u.id, u.alias, u.gender, u.alias, u.bio);
  }

  // Seed Rooms
  const rooms = [
    {
      id: 'room_dev_circle',
      owner_id: 'usr_orbit_482',
      name: 'NIET Developers & Coders',
      slug: 'niet-developers',
      description: 'Collaborate on open-source, web/app projects, hackathons (SIH, internal hackathons), and peer code reviews.',
      category: 'Tech & Projects',
      join_policy: 'open',
    },
    {
      id: 'room_aktu_prep',
      owner_id: 'usr_pixel_731',
      name: 'AKTU Exam Prep & Notes',
      slug: 'aktu-exam-prep',
      description: 'Previous year question papers, quantum notes, internal exam schedules, and syllabus clarifications.',
      category: 'Academics',
      join_policy: 'open',
    },
    {
      id: 'room_hostel_life',
      owner_id: 'usr_nova_294',
      name: 'Hostel & Campus Mess Voice',
      slug: 'hostel-mess-voice',
      description: 'Constructive discussion on hostel facilities, mess menu feedback, library timings, and campus life.',
      category: 'Campus Issues',
      join_policy: 'request',
    },
    {
      id: 'room_placements_2026',
      owner_id: 'usr_pixel_731',
      name: 'Placements & Internships 2026',
      slug: 'placements-2026',
      description: 'On-campus drive updates, interview experiences with TCS, Infosys, Capgemini, AWS, and referral requests.',
      category: 'Opportunities',
      join_policy: 'request',
    },
    {
      id: 'room_competitive_coding',
      owner_id: 'usr_orbit_482',
      name: 'LeetCode & Codeforces Guild',
      slug: 'coding-guild',
      description: 'Daily algorithmic challenges, contest discussion, and mock technical rounds.',
      category: 'Tech & Projects',
      join_policy: 'invite',
    },
  ];

  const insertRoom = db.prepare(`
    INSERT INTO rooms (id, owner_id, name, slug, description, category, join_policy)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertMember = db.prepare(`
    INSERT INTO room_members (room_id, user_id, role, membership_status)
    VALUES (?, ?, ?, 'active')
  `);

  for (const r of rooms) {
    insertRoom.run(r.id, r.owner_id, r.name, r.slug, r.description, r.category, r.join_policy);
    insertMember.run(r.id, r.owner_id, 'owner');
  }

  // Add membership for Orbit-482 in aktu prep and hostel
  insertMember.run('room_aktu_prep', 'usr_orbit_482', 'member');
  insertMember.run('room_hostel_life', 'usr_orbit_482', 'member');

  // Seed sample join request for Nova-294 on Placements room
  db.prepare(`
    INSERT INTO room_join_requests (id, room_id, user_id, status)
    VALUES ('req_join_1', 'room_placements_2026', 'usr_nova_294', 'pending')
  `).run();

  // Seed Campus Posts
  const posts = [
    {
      id: 'post_wifi_issues',
      author_id: 'usr_orbit_482',
      room_id: null,
      category: 'Campus Issues',
      title: 'WiFi connectivity in Ramanujan Block 3rd floor labs drops frequently during practicals',
      body: `Over the past week during our afternoon lab sessions in Block B (Ramanujan Block 3rd Floor), the campus student WiFi connection repeatedly disassociates every 10–15 minutes. 
This is affecting students trying to push code to GitHub and clone repositories during practicals. 

Has anyone else noticed this in other departments or blocks? Should we file a consolidated ticket with the IT Helpdesk?`,
      upvotes: 38,
      comment_count: 6,
      created_at: new Date(Date.now() - 3600000 * 4).toISOString(),
    },
    {
      id: 'post_sih_team',
      author_id: 'usr_nova_294',
      room_id: 'room_dev_circle',
      category: 'Tech & Projects',
      title: 'Looking for 2 teammates for Smart India Hackathon (SIH 2026) — Domain: Smart Education',
      body: `Hey everyone! We are a team of 4 (2 frontend/React developers and 1 backend/Python engineer) looking for:
1. One student skilled in UI/UX and Figma prototyping
2. One student familiar with AI/ML or API pipelines

We are planning an automated accessibility platform for local schools. If you are passionate and willing to brainstorm after college hours, drop a comment or request a chat from my profile!`,
      upvotes: 24,
      comment_count: 4,
      created_at: new Date(Date.now() - 3600000 * 8).toISOString(),
    },
    {
      id: 'post_aktu_pyq',
      author_id: 'usr_pixel_731',
      room_id: 'room_aktu_prep',
      category: 'Academics',
      title: 'Tips for AKTU 5th semester end-term exams & high scoring strategies?',
      body: `5th semester has a lot of core subjects (Database Management Systems, Web Tech, Compiler Design, Design and Analysis of Algorithms). 
For those who scored 8.5+ SGPA in previous years, what is your advice on balancing standard textbook preparation vs solving past 5 years' AKTU question banks (Quantum)?`,
      upvotes: 42,
      comment_count: 8,
      created_at: new Date(Date.now() - 3600000 * 18).toISOString(),
    },
    {
      id: 'post_poll_library',
      author_id: 'usr_orbit_482',
      room_id: null,
      category: 'Campus Issues',
      title: 'Poll: Should the Central Library remain open till 10:00 PM during exam months?',
      body: `Currently the library closes at 7:30 PM. Many day scholars and hostelers feel having quiet study spaces till 10:00 PM during end-semester exams would help immensely.`,
      poll_data: JSON.stringify({
        question: 'Support extending library hours till 10:00 PM in Nov-Dec?',
        options: [
          { id: '1', text: 'Yes, absolutely needed for exam focus', votes: 124 },
          { id: '2', text: 'Yes, but until 9:00 PM only', votes: 31 },
          { id: '3', text: 'Current timings are sufficient', votes: 12 },
        ],
      }),
      upvotes: 56,
      comment_count: 11,
      created_at: new Date(Date.now() - 3600000 * 24).toISOString(),
    },
    {
      id: 'post_ebullience_2026',
      author_id: 'usr_nova_294',
      room_id: null,
      category: 'Clubs & Events',
      title: 'NIET Annual Fest Ebullience 2026 — Brainstorming themes & tech competitions',
      body: `Ebullience planning committee will be convening soon. What new competitive tracks would you love to see this year? (e.g. 24-hour LAN hackathon, drone obstacle racing, RoboWars, or algorithmic speed-coding)?`,
      upvotes: 29,
      comment_count: 5,
      created_at: new Date(Date.now() - 3600000 * 36).toISOString(),
    },
  ];

  const insertPost = db.prepare(`
    INSERT INTO posts (id, author_id, room_id, category, title, body, poll_data, upvotes, comment_count, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const p of posts) {
    insertPost.run(p.id, p.author_id, p.room_id, p.category, p.title, p.body, p.poll_data || null, p.upvotes, p.comment_count, p.created_at);
  }

  // Seed Comments
  const comments = [
    {
      id: 'cmt_1',
      post_id: 'post_wifi_issues',
      author_id: 'usr_pixel_731',
      body: 'Confirmed! It happened in Lab 5 today around 2:30 PM. Our entire batch had to switch to mobile hotspots. Definitely support filing a ticket.',
      created_at: new Date(Date.now() - 3600000 * 3).toISOString(),
    },
    {
      id: 'cmt_2',
      post_id: 'post_wifi_issues',
      author_id: 'usr_nova_294',
      body: 'I spoke with one of the lab technicians; they mentioned the access point in corridor B-304 had a DHCP lease pool exhaustion. A ticket will expedite replacing the switch.',
      created_at: new Date(Date.now() - 3600000 * 2).toISOString(),
    },
    {
      id: 'cmt_3',
      post_id: 'post_sih_team',
      author_id: 'usr_pixel_731',
      body: 'I have experience with Figma and built design systems for 2 collegiate projects! Sent you a chat request to connect.',
      created_at: new Date(Date.now() - 3600000 * 6).toISOString(),
    },
  ];

  const insertComment = db.prepare(`
    INSERT INTO comments (id, post_id, author_id, body, created_at)
    VALUES (?, ?, ?, ?, ?)
  `);

  for (const c of comments) {
    insertComment.run(c.id, c.post_id, c.author_id, c.body, c.created_at);
  }

  // Seed DM Request & Conversation
  // Pixel-731 requested chat with Orbit-482, which Orbit-482 accepted!
  db.prepare(`
    INSERT INTO dm_requests (id, sender_id, recipient_id, intro_note, status, created_at, reviewed_at)
    VALUES ('dm_req_1', 'usr_pixel_731', 'usr_orbit_482', 'Hey Orbit-482! Saw your post on open source projects, would love to exchange notes.', 'accepted', datetime('now', '-2 days'), datetime('now', '-1 day'))
  `).run();

  db.prepare(`
    INSERT INTO conversations (id, participant_1, participant_2, created_from_request_id, last_message_at)
    VALUES ('conv_orbit_pixel', 'usr_orbit_482', 'usr_pixel_731', 'dm_req_1', datetime('now', '-1 hour'))
  `).run();

  db.prepare(`
    INSERT INTO direct_messages (id, conversation_id, sender_id, body, created_at)
    VALUES 
      ('dm_1', 'conv_orbit_pixel', 'usr_pixel_731', 'Hi Orbit-482! Thanks for accepting my chat request.', datetime('now', '-2 hours')),
      ('dm_2', 'conv_orbit_pixel', 'usr_orbit_482', 'Hey Pixel-731! Great to connect. Are you also participating in the upcoming college hackathon?', datetime('now', '-1 hour'))
  `).run();

  // Seed Pending DM request from Nova-294 to Orbit-482 (for testing acceptance flow)
  db.prepare(`
    INSERT INTO dm_requests (id, sender_id, recipient_id, intro_note, status, created_at)
    VALUES ('dm_req_2', 'usr_nova_294', 'usr_orbit_482', 'Hi Orbit, saw your discussion on Ramanujan Block lab wifi, wanted to share the IT helpdesk contact number.', 'pending', datetime('now', '-30 minutes'))
  `).run();

  // Seed Notifications for Orbit-482
  db.prepare(`
    INSERT INTO notifications (id, recipient_id, actor_id, type, title, body, link, is_read)
    VALUES 
      ('notif_1', 'usr_orbit_482', 'usr_nova_294', 'dm_request', 'New Chat Request', 'Nova-294 requested a personal conversation with you.', '/messages/requests', 0),
      ('notif_2', 'usr_orbit_482', 'usr_pixel_731', 'comment', 'New Comment on your post', 'Pixel-731 commented on: "WiFi connectivity in Ramanujan Block..."', '/feed', 0)
  `).run();

  console.log('Seed completed successfully.');
}

function seedExpandedChannelPosts() {
  const extraPosts = [
    {
      id: 'post_placements_capgemini',
      author_id: 'usr_orbit_482',
      room_id: 'room_placements_2026',
      category: 'Placements & Careers',
      title: 'On-campus SDE & Analyst OA patterns for 2026 batch — Complete breakdown',
      body: 'Compiled the coding & pseudo-code question patterns asked in the last 3 campus drives at NIET. Focus heavily on graphs, sliding window, SQL joins, and cloud fundamentals. Happy to share my preparation checklist!',
      upvotes: 64,
      comment_count: 14,
      created_at: new Date(Date.now() - 3600000 * 5).toISOString(),
    },
    {
      id: 'post_hostel_kp2_pg',
      author_id: 'usr_nova_294',
      room_id: null,
      category: 'Hostel & PG Life',
      title: 'Best PGs & flats near Knowledge Park II / Alpha 1 with reliable power backup?',
      body: 'Looking to shift next month with 2 batchmates. Which PGs or societies near Alpha-1 metro station have good WiFi, hygienic meals, and no strict curfew issues during exam week?',
      upvotes: 37,
      comment_count: 9,
      created_at: new Date(Date.now() - 3600000 * 9).toISOString(),
    },
    {
      id: 'post_confession_wholesome',
      author_id: 'usr_pixel_731',
      room_id: null,
      category: 'Confessions & Tea',
      title: 'Shoutout to the senior who helped me debug my Docker container before internal viva!',
      body: 'To the 4th-year senior in the Ramanujan Block ground floor lobby who spent 25 minutes fixing my port binding right before my project evaluation—you literally saved my internal grade. Thank you!',
      upvotes: 89,
      comment_count: 12,
      created_at: new Date(Date.now() - 3600000 * 11).toISOString(),
    },
    {
      id: 'post_exam_prep_gate',
      author_id: 'usr_orbit_482',
      room_id: 'room_aktu_prep',
      category: 'Exam Prep & Resources',
      title: 'GATE CS 2027 & Semester 6 Core Subject overlapping study roadmap',
      body: 'Since Operating Systems, DBMS, Computer Networks, and TOC overlap 80% with our semester syllabus, anyone interested in a daily 1-hour PYQ problem-solving accountability group?',
      upvotes: 48,
      comment_count: 7,
      created_at: new Date(Date.now() - 3600000 * 15).toISOString(),
    },
    {
      id: 'post_sports_valorant',
      author_id: 'usr_pixel_731',
      room_id: null,
      category: 'Sports & Gaming',
      title: 'Inter-hostel 5v5 Valorant & Weekend Turf Cricket squad signups',
      body: 'Hosting a friendly custom lobby this Saturday at 9 PM and booking the Greater Noida turf for Sunday 7 AM cricket. Drop a comment if your squad wants a slot!',
      upvotes: 33,
      comment_count: 6,
      created_at: new Date(Date.now() - 3600000 * 20).toISOString(),
    },
    {
      id: 'post_exchange_casio',
      author_id: 'usr_nova_294',
      room_id: null,
      category: 'Buy, Sell & Lost-Found',
      title: 'Found: Blue lanyard with lab key & passing on 2nd-year Engineering Drawing kit',
      body: 'Found a blue key lanyard near the central canteen steps today—deposited at Block A reception. Also giving away my complete ED drafter + Casio fx-991EX calculator to any 1st-year student who needs it.',
      upvotes: 41,
      comment_count: 4,
      created_at: new Date(Date.now() - 3600000 * 26).toISOString(),
    },
  ];

  const insertIgnorePost = db.prepare(`
    INSERT OR IGNORE INTO posts (id, author_id, room_id, category, title, body, poll_data, upvotes, comment_count, created_at)
    VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)
  `);

  for (const p of extraPosts) {
    insertIgnorePost.run(p.id, p.author_id, p.room_id, p.category, p.title, p.body, p.upvotes, p.comment_count, p.created_at);
  }

  // Ensure all existing profiles have a compulsory valid gender & rich NIET Profile Builder defaults
  db.prepare("UPDATE public_profiles SET gender = 'Male' WHERE gender = 'Prefer not to say' OR gender = '' OR gender IS NULL").run();

  const seededProfiles = [
    {
      id: 'usr_orbit_482',
      avatar_style: 'pink',
      branch: 'CSE',
      academic_year: '3rd Year',
      campus_status: 'Campus Hostel',
      skills_interests: JSON.stringify(['Web Dev', 'Robotics', 'SIH Hackathons', 'DSA']),
      clubs: JSON.stringify(['NIET Coding Club', 'Robotics Society']),
    },
    {
      id: 'usr_nova_294',
      avatar_style: 'blue',
      branch: 'ECE',
      academic_year: '2nd Year',
      campus_status: 'Greater Noida PG / Flat',
      skills_interests: JSON.stringify(['Robotics', 'AI / ML', 'Photography']),
      clubs: JSON.stringify(['IEEE Student Branch', 'Photography & Media']),
    },
    {
      id: 'usr_pixel_731',
      avatar_style: 'blue',
      branch: 'IT',
      academic_year: '4th Year',
      campus_status: 'Day Scholar',
      skills_interests: JSON.stringify(['Competitive Coding', 'DSA', 'Cloud & DevOps', 'GATE Prep']),
      clubs: JSON.stringify(['NIET Coding Club', 'GDG / Tech Guild']),
    },
    {
      id: 'usr_zenith_915',
      avatar_style: 'pink',
      branch: 'CSE-AIML',
      academic_year: '4th Year',
      campus_status: 'Campus Hostel',
      skills_interests: JSON.stringify(['Cybersecurity', 'AI / ML', 'UI / UX']),
      clubs: JSON.stringify(['E-Cell NIET', 'GDG / Tech Guild']),
    },
  ];

  const backfillStmt = db.prepare(`
    UPDATE public_profiles
    SET avatar_style = ?, branch = ?, academic_year = ?, campus_status = ?, skills_interests = ?, clubs = ?, profile_completed = 1
    WHERE user_id = ? AND (branch IS NULL OR branch = '')
  `);

  for (const sp of seededProfiles) {
    backfillStmt.run(
      sp.avatar_style,
      sp.branch,
      sp.academic_year,
      sp.campus_status,
      sp.skills_interests,
      sp.clubs,
      sp.id
    );
  }
}

seedInitialData();
seedExpandedChannelPosts();

// ==============================================================================
// EXPRESS APP CONFIGURATION
// ==============================================================================
const app = express();
app.use(express.json());

// ==============================================================================
// SESSION MANAGEMENT, SUPABASE AUTH JWT VERIFICATION & ZERO-ID-LEAK RESOLUTION
// ==============================================================================
function resolveInternalUserId(token: string | null | undefined): string | null {
  if (!token || typeof token !== 'string') return null;
  const trimmed = token.trim();
  if (!trimmed || !trimmed.startsWith('tok_')) return null;

  const sess = db
    .prepare('SELECT user_id, expires_at FROM sessions WHERE token = ?')
    .get(trimmed) as { user_id: string; expires_at: string } | undefined;
  if (sess && new Date(sess.expires_at).getTime() > Date.now()) {
    return sess.user_id;
  }
  return null;
}

function formatCurrentUserPayload(user: any, publicProfile: any, authProvider: 'supabase' | 'local' = 'local') {
  return {
    id: publicProfile?.alias || 'student',
    email: maskEmailForDisplay(user.email),
    email_verified: Boolean(user.email_verified),
    onboarding_completed: Boolean(user.onboarding_completed),
    role: user.role || 'student',
    allow_dm_requests: user.allow_dm_requests !== 0 && user.allow_dm_requests !== false,
    alias: publicProfile?.alias,
    gender: publicProfile?.gender,
    avatar_seed: publicProfile?.avatar_seed || publicProfile?.alias,
    avatar_style: publicProfile?.avatar_style === 'pink' ? 'pink' : 'blue',
    branch: publicProfile?.branch || '',
    academic_year: publicProfile?.academic_year || '',
    campus_status: publicProfile?.campus_status || '',
    skills_interests: parseJsonStringArray(publicProfile?.skills_interests),
    clubs: parseJsonStringArray(publicProfile?.clubs),
    bio: publicProfile?.bio || '',
    profile_completed: Boolean(publicProfile?.profile_completed || user.onboarding_completed),
    has_password: Boolean(user.password_set),
    auth_provider: authProvider,
  };
}

/**
 * Ensures a verified Supabase Auth user (@niet.co.in) exists in both Supabase PostgreSQL
 * (when service role / RLS allows) and local SQLite cache for seamless API continuity.
 */
async function syncVerifiedSupabaseUser(sbUser: { id: string; email?: string | null }) {
  const emailCheck = validateNietEmail(sbUser.email || '');
  if (!emailCheck.valid || !emailCheck.normalizedEmail) {
    return null;
  }
  const normalizedEmail = emailCheck.normalizedEmail;
  const userId = sbUser.id;

  // 1. Sync or fetch from Supabase PostgreSQL if configured
  let remotePriv: any = null;
  let remotePub: any = null;
  if (supabaseAdmin) {
    try {
      const { data: existingPriv } = await supabaseAdmin
        .from('private_profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (existingPriv) {
        remotePriv = existingPriv;
      } else {
        const { data: insertedPriv } = await supabaseAdmin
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
          .maybeSingle();
        remotePriv = insertedPriv;
      }

      const { data: existingPub } = await supabaseAdmin
        .from('public_profiles')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();
      remotePub = existingPub;
    } catch {
      // Fall back gracefully if remote tables are not yet migrated
    }
  }

  // 2. Ensure local mirror record exists for full app route compatibility
  let localPriv = db.prepare('SELECT * FROM private_profiles WHERE id = ?').get(userId) as any;
  if (!localPriv) {
    const existingByEmail = db.prepare('SELECT * FROM private_profiles WHERE email = ?').get(normalizedEmail) as any;
    if (existingByEmail) {
      localPriv = existingByEmail;
    } else {
      const placeholderHash = hashPasswordScrypt(crypto.randomBytes(24).toString('hex'));
      db.prepare(`
        INSERT INTO private_profiles (id, email, password_hash, email_verified, onboarding_completed, role, allow_dm_requests)
        VALUES (?, ?, ?, 1, ?, ?, ?)
      `).run(
        userId,
        normalizedEmail,
        placeholderHash,
        remotePriv?.onboarding_completed_at ? 1 : 0,
        remotePriv?.role || 'student',
        remotePriv?.allow_dm_requests === false ? 0 : 1
      );
      localPriv = db.prepare('SELECT * FROM private_profiles WHERE id = ?').get(userId) as any;
    }
  }

  const effectiveId = localPriv.id;
  let localPub = db.prepare('SELECT * FROM public_profiles WHERE user_id = ?').get(effectiveId) as any;

  if (remotePub) {
    const skillsJson = JSON.stringify(parseJsonStringArray(remotePub.skills_interests));
    const clubsJson = JSON.stringify(parseJsonStringArray(remotePub.clubs));
    if (!localPub) {
      db.prepare(`
        INSERT INTO public_profiles (user_id, alias, gender, avatar_seed, avatar_style, branch, academic_year, campus_status, skills_interests, clubs, bio, profile_completed)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        effectiveId,
        remotePub.alias,
        remotePub.gender || 'Female',
        remotePub.avatar_seed || remotePub.alias,
        remotePub.avatar_style === 'pink' ? 'pink' : 'blue',
        remotePub.branch || '',
        remotePub.academic_year || '',
        remotePub.campus_status || '',
        skillsJson,
        clubsJson,
        remotePub.bio || '',
        remotePub.profile_completed ? 1 : 0
      );
    } else {
      db.prepare(`
        UPDATE public_profiles
        SET alias = ?, gender = ?, avatar_seed = ?, avatar_style = ?, branch = ?, academic_year = ?, campus_status = ?, skills_interests = ?, clubs = ?, bio = ?, profile_completed = ?
        WHERE user_id = ?
      `).run(
        remotePub.alias,
        remotePub.gender || localPub.gender,
        remotePub.avatar_seed || remotePub.alias,
        remotePub.avatar_style === 'pink' ? 'pink' : 'blue',
        remotePub.branch || '',
        remotePub.academic_year || '',
        remotePub.campus_status || '',
        skillsJson,
        clubsJson,
        remotePub.bio || '',
        remotePub.profile_completed ? 1 : 0,
        effectiveId
      );
    }
    localPub = db.prepare('SELECT * FROM public_profiles WHERE user_id = ?').get(effectiveId) as any;
  } else if (!localPub) {
    const existingAliases = (db.prepare('SELECT alias FROM public_profiles').all() as any[]).map((r) => r.alias);
    const alias = generateAnonymousAlias(existingAliases);
    db.prepare(`
      INSERT INTO public_profiles (user_id, alias, gender, avatar_seed, avatar_style, bio, profile_completed)
      VALUES (?, ?, 'Female', ?, 'blue', '', 0)
    `).run(effectiveId, alias, alias);
    localPub = db.prepare('SELECT * FROM public_profiles WHERE user_id = ?').get(effectiveId) as any;
  }

  return {
    user: localPriv,
    publicProfile: localPub,
    supabaseUserId: userId,
    authProvider: 'supabase' as const,
  };
}

function getRawBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.substring(7).trim();
  }
  const customHeader = req.headers['x-user-id'] as string;
  if (customHeader && customHeader.trim()) {
    return customHeader.trim();
  }
  return null;
}

function getSessionUserId(req: Request): string | null {
  if ((req as any).resolvedUserId) {
    return (req as any).resolvedUserId;
  }
  const token = getRawBearerToken(req);
  if (token) {
    const resolved = resolveInternalUserId(token);
    if (resolved) return resolved;
  }
  return null;
}

async function resolveAuthenticatedUser(req: Request): Promise<{
  user: any;
  authProvider: 'supabase' | 'local';
  supabaseUserId?: string;
} | null> {
  const token = getRawBearerToken(req);

  // 1. Check live Supabase Auth JWT first if configured
  if (token && isServerSupabaseConfigured() && token.split('.').length === 3) {
    const sbUser = await verifySupabaseBearerToken(token);
    if (sbUser) {
      const synced = await syncVerifiedSupabaseUser(sbUser);
      if (synced) {
        (req as any).resolvedUserId = synced.user.id;
        return {
          user: synced.user,
          authProvider: 'supabase',
          supabaseUserId: synced.supabaseUserId,
        };
      }
      return null;
    }
  }

  // 2. Check opaque server session token / demo persona token
  const userId = getSessionUserId(req);
  if (!userId) return null;

  const user = db.prepare('SELECT * FROM private_profiles WHERE id = ?').get(userId) as any;
  if (!user) return null;

  (req as any).resolvedUserId = user.id;
  return { user, authProvider: 'local' };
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
    (req as any).authProvider = resolved.authProvider;
    (req as any).supabaseUserId = resolved.supabaseUserId;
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
// AUTHENTICATION, SUPABASE OTP SYNC & PROFILE BUILDER API
// ==============================================================================

// POST /api/auth/supabase-sync — Sync verified Supabase Auth Email OTP session into PostgreSQL
app.post('/api/auth/supabase-sync', async (req: Request, res: Response) => {
  const token = getRawBearerToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Supabase access token is required' });
  }
  if (!isServerSupabaseConfigured()) {
    return res.status(400).json({ error: 'Supabase is not configured on this server' });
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
  const needsProfileSetup = !Boolean(synced.user.onboarding_completed && synced.publicProfile?.profile_completed);

  return res.json({
    user: formatCurrentUserPayload(synced.user, synced.publicProfile, 'supabase'),
    needsPasswordSetup,
    needsProfileSetup,
  });
});

// POST /api/auth/otp/request — Unified passwordless 6-digit @niet.co.in OTP dispatch (local preview engine)
app.post('/api/auth/otp/request', (req: Request, res: Response) => {
  const { email } = req.body;
  const validation = validateNietEmail(email);
  if (!validation.valid || !validation.normalizedEmail) {
    return res.status(400).json({ error: validation.error || 'Please enter an official @niet.co.in email address' });
  }

  const normalizedEmail = validation.normalizedEmail;
  let user = db.prepare('SELECT * FROM private_profiles WHERE email = ?').get(normalizedEmail) as any;

  // Enforce 60-second resend cooldown on repeated requests
  if (user?.otp_sent_at) {
    const elapsedMs = Date.now() - new Date(user.otp_sent_at).getTime();
    if (elapsedMs < 60_000) {
      const waitSeconds = Math.ceil((60_000 - elapsedMs) / 1000);
      return res.status(429).json({
        error: `Please wait ${waitSeconds}s before requesting another 6-digit code.`,
      });
    }
  }

  const otpCode = crypto.randomInt(100000, 999999).toString();
  const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
  const sentAt = new Date().toISOString();

  if (!user) {
    const userId = 'usr_' + crypto.randomUUID().replace(/-/g, '').slice(0, 12);
    const randomPwHash = hashPasswordScrypt(crypto.randomBytes(24).toString('hex'));
    const existingAliases = (db.prepare('SELECT alias FROM public_profiles').all() as any[]).map((r) => r.alias);
    const alias = generateAnonymousAlias(existingAliases);

    db.prepare(`
      INSERT INTO private_profiles (id, email, password_hash, email_verified, verification_token, otp_expires_at, otp_attempts, otp_sent_at, onboarding_completed, role)
      VALUES (?, ?, ?, 0, ?, ?, 0, ?, 0, 'student')
    `).run(userId, normalizedEmail, randomPwHash, otpCode, expiresAt, sentAt);

    db.prepare(`
      INSERT INTO public_profiles (user_id, alias, gender, avatar_seed, avatar_style, bio, profile_completed)
      VALUES (?, ?, 'Female', ?, 'blue', '', 0)
    `).run(userId, alias, alias);
  } else {
    db.prepare(`
      UPDATE private_profiles
      SET verification_token = ?, otp_expires_at = ?, otp_attempts = 0, otp_sent_at = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(otpCode, expiresAt, sentAt, user.id);
  }

  console.log(`[NIET OTP] 6-digit verification code issued for ${normalizedEmail}`);

  return res.json({
    message: 'A 6-digit verification code has been dispatched to your @niet.co.in inbox.',
    email: normalizedEmail,
    expiresInSeconds: 600,
    ...(process.env.NODE_ENV === 'production' && isServerSupabaseConfigured()
      ? {}
      : { previewCode: otpCode }),
  });
});

// POST /api/auth/otp/verify — Verifies 6-digit @niet.co.in OTP with expiry & 5-attempt lockout
app.post('/api/auth/otp/verify', (req: Request, res: Response) => {
  const { email, otp } = req.body;
  const emailCheck = validateNietEmail(email);
  if (!emailCheck.valid || !emailCheck.normalizedEmail) {
    return res.status(400).json({ error: emailCheck.error || 'Valid @niet.co.in email is required' });
  }

  const otpCheck = validateOtpCode(otp);
  if (!otpCheck.valid || !otpCheck.cleanCode) {
    return res.status(400).json({ error: otpCheck.error || 'Enter a valid 6-digit OTP code' });
  }

  const user = db.prepare('SELECT * FROM private_profiles WHERE email = ?').get(emailCheck.normalizedEmail) as any;
  if (!user || !user.verification_token) {
    return res.status(400).json({ error: 'No active OTP found for this email. Please request a fresh code.' });
  }

  if ((user.otp_attempts || 0) >= 5) {
    return res.status(429).json({
      error: 'Too many incorrect attempts. Please wait and request a new 6-digit code.',
    });
  }

  if (user.otp_expires_at && new Date(user.otp_expires_at).getTime() < Date.now()) {
    return res.status(400).json({ error: 'This 6-digit code has expired. Please request a fresh code.' });
  }

  const expected = Buffer.from(String(user.verification_token), 'utf8');
  const provided = Buffer.from(otpCheck.cleanCode, 'utf8');
  const matches = expected.length === provided.length && crypto.timingSafeEqual(expected, provided);

  if (!matches) {
    const nextAttempts = (user.otp_attempts || 0) + 1;
    db.prepare('UPDATE private_profiles SET otp_attempts = ? WHERE id = ?').run(nextAttempts, user.id);
    const remaining = Math.max(0, 5 - nextAttempts);
    return res.status(400).json({
      error:
        remaining > 0
          ? `Incorrect 6-digit verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
          : 'Too many incorrect attempts. Please request a new 6-digit code.',
    });
  }

  db.prepare(`
    UPDATE private_profiles
    SET email_verified = 1, verification_token = NULL, otp_expires_at = NULL, otp_attempts = 0, updated_at = datetime('now')
    WHERE id = ?
  `).run(user.id);

  const refreshedUser = db.prepare('SELECT * FROM private_profiles WHERE id = ?').get(user.id) as any;
  const publicProfile = db.prepare('SELECT * FROM public_profiles WHERE user_id = ?').get(user.id) as any;
  const sessionToken = createOpaqueSessionToken(user.id);
  const needsPasswordSetup = !Boolean(refreshedUser.password_set);
  const needsProfileSetup = !Boolean(refreshedUser.onboarding_completed && publicProfile?.profile_completed);

  return res.json({
    message: 'NIET email verified successfully.',
    token: sessionToken,
    user: formatCurrentUserPayload(refreshedUser, publicProfile, 'local'),
    needsPasswordSetup,
    needsProfileSetup,
  });
});

// POST /api/auth/set-password — Set initial password after OTP verification or update existing password
app.post('/api/auth/set-password', requireAuth, (req: Request, res: Response) => {
  const user = (req as any).user;
  const authProvider = (req as any).authProvider || 'local';
  const { password, currentPassword } = req.body || {};

  if (!user.email_verified) {
    return res.status(403).json({ error: 'Verify your @niet.co.in email with OTP before setting a password.' });
  }

  const pwCheck = validatePasswordStrength(password);
  if (!pwCheck.valid) {
    return res.status(400).json({ error: pwCheck.error || 'Password does not meet security requirements.' });
  }

  // If the account already has a user-set password, require currentPassword verification before changing it
  if (Boolean(user.password_set)) {
    if (!currentPassword || typeof currentPassword !== 'string') {
      return res.status(400).json({ error: 'Current password is required to change an existing password.' });
    }
    if (!verifyPasswordHash(currentPassword, user.password_hash)) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }
  }

  const newHash = hashPasswordScrypt(password);
  db.prepare(`
    UPDATE private_profiles
    SET password_hash = ?, password_set = 1, updated_at = datetime('now')
    WHERE id = ?
  `).run(newHash, user.id);

  const refreshedUser = db.prepare('SELECT * FROM private_profiles WHERE id = ?').get(user.id) as any;
  const publicProfile = db.prepare('SELECT * FROM public_profiles WHERE user_id = ?').get(user.id) as any;

  return res.json({
    message: Boolean(user.password_set)
      ? 'Password updated successfully.'
      : 'Password saved! You can now sign in with your @niet.co.in email and password anytime.',
    user: formatCurrentUserPayload(refreshedUser, publicProfile, authProvider),
  });
});

// POST /api/auth/register
app.post('/api/auth/register', (req: Request, res: Response) => {
  const { email, password } = req.body;

  const validation = validateNietEmail(email);
  if (!validation.valid || !validation.normalizedEmail) {
    return res.status(400).json({ error: validation.error || 'Invalid college email' });
  }

  if (!password || typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters long' });
  }

  const normalizedEmail = validation.normalizedEmail;

  const existing = db.prepare('SELECT id FROM private_profiles WHERE email = ?').get(normalizedEmail);
  if (existing) {
    return res.status(409).json({ error: 'An account with this NIET email already exists. Please log in.' });
  }

  const userId = 'usr_' + crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  const verificationToken = crypto.randomInt(100000, 999999).toString();
  const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
  const sentAt = new Date().toISOString();
  const passwordHash = hashPasswordScrypt(password);

  const existingAliases = (db.prepare('SELECT alias FROM public_profiles').all() as any[]).map((r) => r.alias);
  const alias = generateAnonymousAlias(existingAliases);

  db.prepare(`
    INSERT INTO private_profiles (id, email, password_hash, password_set, email_verified, verification_token, otp_expires_at, otp_attempts, otp_sent_at, onboarding_completed, role)
    VALUES (?, ?, ?, 1, 0, ?, ?, 0, ?, 0, 'student')
  `).run(userId, normalizedEmail, passwordHash, verificationToken, expiresAt, sentAt);

  db.prepare(`
    INSERT INTO public_profiles (user_id, alias, gender, avatar_seed, avatar_style, bio, profile_completed)
    VALUES (?, ?, 'Female', ?, 'blue', '', 0)
  `).run(userId, alias, alias);

  const sessionToken = createOpaqueSessionToken(userId);
  return res.status(201).json({
    message: 'A 6-digit verification code has been sent to your @niet.co.in college mailbox.',
    userId: sessionToken,
    alias,
    ...(isServerSupabaseConfigured() ? {} : { verificationToken, otp: verificationToken }),
  });
});

// POST /api/auth/verify
app.post('/api/auth/verify', (req: Request, res: Response) => {
  const { userId, token, otp } = req.body;
  const otpCheck = validateOtpCode(token || otp || '');
  const resolvedId = resolveInternalUserId(userId);
  if (!resolvedId || !otpCheck.valid || !otpCheck.cleanCode) {
    return res.status(400).json({ error: otpCheck.error || 'Session token and 6-digit verification code are required' });
  }

  const user = db.prepare('SELECT * FROM private_profiles WHERE id = ?').get(resolvedId) as any;
  if (!user) {
    return res.status(404).json({ error: 'User account not found' });
  }

  if (user.email_verified) {
    return res.json({ message: 'Email is already verified. Please complete profile setup.' });
  }

  if ((user.otp_attempts || 0) >= 5) {
    return res.status(429).json({ error: 'Too many failed attempts. Please request a fresh OTP.' });
  }

  if (user.otp_expires_at && new Date(user.otp_expires_at).getTime() < Date.now()) {
    return res.status(400).json({ error: 'Verification code has expired. Please request a new code.' });
  }

  if (user.verification_token !== otpCheck.cleanCode) {
    db.prepare('UPDATE private_profiles SET otp_attempts = otp_attempts + 1 WHERE id = ?').run(resolvedId);
    return res.status(400).json({ error: 'Invalid or expired 6-digit verification code' });
  }

  db.prepare(`
    UPDATE private_profiles
    SET email_verified = 1, verification_token = NULL, otp_expires_at = NULL, otp_attempts = 0, updated_at = datetime('now')
    WHERE id = ?
  `).run(resolvedId);

  return res.json({
    message: 'Email verified successfully. Please complete your student profile.',
    token: createOpaqueSessionToken(resolvedId),
  });
});

// POST /api/auth/resend-otp
app.post('/api/auth/resend-otp', (req: Request, res: Response) => {
  const { userId } = req.body;
  const resolvedId = resolveInternalUserId(userId);
  if (!resolvedId) {
    return res.status(400).json({ error: 'Session token is required' });
  }

  const user = db.prepare('SELECT * FROM private_profiles WHERE id = ?').get(resolvedId) as any;
  if (!user) {
    return res.status(404).json({ error: 'User account not found' });
  }

  if (user.email_verified) {
    return res.status(400).json({ error: 'Email has already been verified' });
  }

  if (user.otp_sent_at) {
    const elapsedMs = Date.now() - new Date(user.otp_sent_at).getTime();
    if (elapsedMs < 60_000) {
      return res.status(429).json({
        error: `Please wait ${Math.ceil((60_000 - elapsedMs) / 1000)}s before resending.`,
      });
    }
  }

  const newOtp = crypto.randomInt(100000, 999999).toString();
  const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
  const sentAt = new Date().toISOString();
  db.prepare(`
    UPDATE private_profiles
    SET verification_token = ?, otp_expires_at = ?, otp_attempts = 0, otp_sent_at = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(newOtp, expiresAt, sentAt, resolvedId);

  return res.json({
    message: 'A fresh 6-digit OTP code has been dispatched to your @niet.co.in mailbox.',
    userId,
    ...(isServerSupabaseConfigured() ? {} : { verificationToken: newOtp, otp: newOtp }),
  });
});

// GET /api/system/supabase-status
app.get('/api/system/supabase-status', async (_req: Request, res: Response) => {
  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || null;
  const isConfigured = isServerSupabaseConfigured();
  const { tablesReady, tableHealth } = await checkServerSupabaseTables();

  const localCounts = {
    users: (db.prepare('SELECT count(*) as count FROM private_profiles').get() as any).count,
    posts: (db.prepare('SELECT count(*) as count FROM posts').get() as any).count,
    rooms: (db.prepare('SELECT count(*) as count FROM rooms').get() as any).count,
    conversations: (db.prepare('SELECT count(*) as count FROM conversations').get() as any).count,
  };

  const v2MigrationPath = 'supabase/migrations/20261129000000_campus_circle_v2_profile_and_rls_fix.sql';
  const absMigrationPath = path.resolve(process.cwd(), v2MigrationPath);
  const migrationFileAvailable = fs.existsSync(absMigrationPath);
  const v2MigrationSql = migrationFileAvailable ? fs.readFileSync(absMigrationPath, 'utf8') : undefined;

  return res.json({
    isConfigured,
    supabaseUrl: isConfigured ? supabaseUrl : null,
    authMode: isConfigured ? 'supabase_otp' : 'local_preview_otp',
    storageEngine:
      isConfigured && tablesReady
        ? 'Supabase PostgreSQL (Primary Cloud Store + Full RLS)'
        : isConfigured
          ? 'Supabase Connected (Run V2 SQL Migration to activate all tables)'
          : 'Schema-Matched Local Preview Engine (Add Supabase keys to enable cloud sync)',
    tablesReady,
    tableHealth,
    nietVerification: {
      domain: 'niet.co.in',
      otpLength: 6,
      method: isConfigured
        ? 'Supabase Auth 6-digit Email OTP + Server JWT Verification + Zero-ID-Leak Vault'
        : 'Hardened 6-digit @niet.co.in OTP (10m expiry, 5-attempt lockout, 60s cooldown) + Zero-ID-Leak Vault',
    },
    localCounts,
    migrationFileAvailable,
    v2MigrationPath,
    v2MigrationSql,
  });
});

// POST /api/auth/login
app.post('/api/auth/login', (req: Request, res: Response) => {
  const { email, password } = req.body || {};
  const emailCheck = validateNietEmail(email);
  if (!emailCheck.valid || !emailCheck.normalizedEmail) {
    return res.status(400).json({ error: emailCheck.error || 'Valid @niet.co.in college email is required' });
  }
  if (!password || typeof password !== 'string') {
    return res.status(400).json({ error: 'Password is required' });
  }

  const user = db.prepare('SELECT * FROM private_profiles WHERE email = ?').get(emailCheck.normalizedEmail) as any;
  if (!user) {
    return res.status(401).json({ error: 'Invalid college email or password' });
  }

  if (!user.email_verified) {
    return res.status(403).json({
      error: 'Please verify your @niet.co.in email with a 6-digit OTP first.',
    });
  }

  if (!user.password_set) {
    return res.status(401).json({
      error: 'No password has been set for this account yet. Sign in with 6-Digit Email OTP to create one.',
    });
  }

  if (!verifyPasswordHash(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid college email or password' });
  }

  const publicProfile = db.prepare('SELECT * FROM public_profiles WHERE user_id = ?').get(user.id) as any;
  const sessionToken = createOpaqueSessionToken(user.id);
  const needsProfileSetup = !Boolean(user.onboarding_completed && publicProfile?.profile_completed);

  return res.json({
    token: sessionToken,
    user: formatCurrentUserPayload(user, publicProfile, 'local'),
    needsProfileSetup,
  });
});

// GET /api/auth/me
app.get('/api/auth/me', async (req: Request, res: Response) => {
  const resolved = await resolveAuthenticatedUser(req);
  if (!resolved) {
    return res.json({ user: null });
  }

  const publicProfile = db
    .prepare('SELECT * FROM public_profiles WHERE user_id = ?')
    .get(resolved.user.id) as any;

  return res.json({
    user: formatCurrentUserPayload(resolved.user, publicProfile, resolved.authProvider),
  });
});

// Shared handler for both POST /api/profile/builder and POST /api/auth/onboarding
async function handleProfileBuilderSave(req: Request, res: Response) {
  const user = (req as any).user;
  const userId = user.id;
  const authProvider = (req as any).authProvider || 'local';
  const supabaseUserId = (req as any).supabaseUserId;

  const currentPub = db.prepare('SELECT * FROM public_profiles WHERE user_id = ?').get(userId) as any;

  const validation = validateProfileBuilderInput({
    alias: req.body.alias ?? currentPub?.alias,
    gender: req.body.gender ?? currentPub?.gender,
    avatar_seed: req.body.avatar_seed ?? req.body.alias ?? currentPub?.avatar_seed,
    avatar_style: req.body.avatar_style ?? currentPub?.avatar_style ?? 'blue',
    branch: req.body.branch ?? currentPub?.branch ?? '',
    academic_year: req.body.academic_year ?? currentPub?.academic_year ?? '',
    campus_status: req.body.campus_status ?? currentPub?.campus_status ?? '',
    skills_interests: req.body.skills_interests ?? parseJsonStringArray(currentPub?.skills_interests),
    clubs: req.body.clubs ?? parseJsonStringArray(currentPub?.clubs),
    bio: req.body.bio ?? currentPub?.bio ?? '',
  });

  if (!validation.valid || !validation.cleaned) {
    return res.status(400).json({ error: validation.error || 'Invalid profile details' });
  }

  const cleaned = validation.cleaned;

  // Enforce alias uniqueness across local cache
  const existingAlias = db
    .prepare('SELECT user_id FROM public_profiles WHERE lower(alias) = lower(?) AND user_id != ?')
    .get(cleaned.alias, userId);
  if (existingAlias) {
    return res.status(409).json({ error: 'This anonymous alias is already taken. Please pick or generate another.' });
  }

  // Persist to live Supabase PostgreSQL when configured & user has a Supabase UUID
  if (supabaseAdmin && supabaseUserId) {
    try {
      const { error: pubErr } = await supabaseAdmin.from('public_profiles').upsert(
        {
          user_id: supabaseUserId,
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
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );
      if (pubErr && pubErr.code === '23505') {
        return res.status(409).json({ error: 'This anonymous alias is already in use on Campus Circle.' });
      }
      await supabaseAdmin
        .from('private_profiles')
        .update({
          onboarding_completed_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', supabaseUserId);
    } catch (err) {
      console.error('[Supabase Profile Sync] Non-fatal sync warning:', err);
    }
  }

  // Update local SQLite mirror
  db.prepare(`
    UPDATE public_profiles
    SET alias = ?, gender = ?, avatar_seed = ?, avatar_style = ?, branch = ?, academic_year = ?, campus_status = ?, skills_interests = ?, clubs = ?, bio = ?, profile_completed = 1
    WHERE user_id = ?
  `).run(
    cleaned.alias,
    cleaned.gender,
    cleaned.avatar_seed,
    cleaned.avatar_style,
    cleaned.branch,
    cleaned.academic_year,
    cleaned.campus_status,
    JSON.stringify(cleaned.skills_interests),
    JSON.stringify(cleaned.clubs),
    cleaned.bio,
    userId
  );

  db.prepare(`
    UPDATE private_profiles
    SET onboarding_completed = 1, updated_at = datetime('now')
    WHERE id = ?
  `).run(userId);

  const updatedPriv = db.prepare('SELECT * FROM private_profiles WHERE id = ?').get(userId) as any;
  const updatedPub = db.prepare('SELECT * FROM public_profiles WHERE user_id = ?').get(userId) as any;

  return res.json({
    message: 'Student profile saved successfully.',
    user: formatCurrentUserPayload(updatedPriv, updatedPub, authProvider),
    token: authProvider === 'local' ? createOpaqueSessionToken(userId) : undefined,
  });
}

// POST /api/auth/onboarding
app.post('/api/auth/onboarding', requireAuth, handleProfileBuilderSave);

// POST /api/profile/builder
app.post('/api/profile/builder', requireAuth, handleProfileBuilderSave);

// POST /api/auth/logout — Revoke current opaque server session token
app.post('/api/auth/logout', (req: Request, res: Response) => {
  const token = getRawBearerToken(req);
  if (token && token.startsWith('tok_')) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  }
  return res.json({ message: 'Signed out successfully' });
});

// ==============================================================================
// CAMPUS POSTS & FEEDS API
// ==============================================================================

// GET /api/posts
app.get('/api/posts', requireAuth, async (req: Request, res: Response) => {
  const currentUserId = (req as any).user.id;
  const { tab = 'for-you', category, roomId, search } = req.query;

  let query = `
    SELECT 
      p.id, p.author_id, p.room_id, p.category, p.title, p.body, p.poll_data,
      p.upvotes, p.downvotes, p.comment_count, p.status, p.created_at,
      pub.alias as author_alias, pub.avatar_seed as author_avatar_seed, pub.avatar_style as author_avatar_style,
      r.name as room_name, r.slug as room_slug, r.join_policy as room_join_policy
    FROM posts p
    JOIN public_profiles pub ON pub.user_id = p.author_id
    LEFT JOIN rooms r ON r.id = p.room_id
    WHERE p.status = 'published'
  `;
  const params: any[] = [];

  if (roomId) {
    query += ` AND p.room_id = ?`;
    params.push(roomId);
  } else if (tab === 'for-you' || tab === 'latest' || tab === 'trending') {
    // Campus wide posts or open rooms
    query += ` AND (p.room_id IS NULL OR r.join_policy = 'open'`;
    if (currentUserId) {
      query += ` OR EXISTS (SELECT 1 FROM room_members rm WHERE rm.room_id = p.room_id AND rm.user_id = ? AND rm.membership_status = 'active')`;
      params.push(currentUserId);
    }
    query += `)`;
  }

  if (category && category !== 'All') {
    query += ` AND p.category = ?`;
    params.push(category);
  }

  if (search && typeof search === 'string' && search.trim()) {
    query += ` AND (p.title LIKE ? OR p.body LIKE ?)`;
    const term = `%${search.trim()}%`;
    params.push(term, term);
  }

  if (tab === 'latest') {
    query += ` ORDER BY p.created_at DESC LIMIT 50`;
  } else {
    // For-you or trending default
    query += ` ORDER BY p.upvotes DESC, p.created_at DESC LIMIT 50`;
  }

  const posts = db.prepare(query).all(...params) as any[];

  // Attach current user's vote and bookmark state
  const enriched = posts.map((post) => {
    let userVote = 0;
    let isBookmarked = false;

    if (currentUserId) {
      const voteRow = db.prepare(`
        SELECT vote_value FROM votes WHERE user_id = ? AND target_type = 'post' AND target_id = ?
      `).get(currentUserId, post.id) as any;
      if (voteRow) userVote = voteRow.vote_value;

      const bookmarkRow = db.prepare(`
        SELECT 1 FROM bookmarks WHERE user_id = ? AND post_id = ?
      `).get(currentUserId, post.id);
      if (bookmarkRow) isBookmarked = true;
    }

    let parsedPoll = null;
    if (post.poll_data) {
      try {
        parsedPoll = JSON.parse(post.poll_data);
        if (currentUserId) {
          const pollVoteRow = db.prepare(`
            SELECT option_id FROM poll_votes WHERE post_id = ? AND user_id = ?
          `).get(post.id, currentUserId) as any;
          if (pollVoteRow) {
            parsedPoll.userVotedOptionId = pollVoteRow.option_id;
          }
        }
      } catch {
        parsedPoll = null;
      }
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
        alias: post.author_alias,
        avatar_seed: post.author_avatar_seed,
        avatar_style: post.author_avatar_style === 'pink' ? 'pink' : 'blue',
        // CRITICAL PRIVACY: Gender is omitted from feed queries
      },
      room: post.room_name
        ? {
            id: post.room_id,
            name: post.room_name,
            slug: post.room_slug,
          }
        : null,
      user_vote: userVote,
      is_bookmarked: isBookmarked,
    };
  });

  return res.json({ posts: enriched });
});

// POST /api/posts
app.post('/api/posts', requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const supabaseUserId = (req as any).supabaseUserId;
  const { title, body, category = 'General', roomId, poll } = req.body;

  if (!title || !title.trim()) {
    return res.status(400).json({ error: 'Post title is required' });
  }

  if (!body || !body.trim()) {
    return res.status(400).json({ error: 'Post content is required' });
  }

  // Room access validation if posting to room
  if (roomId) {
    const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as any;
    if (!room) {
      return res.status(404).json({ error: 'Room not found' });
    }

    const member = db.prepare('SELECT * FROM room_members WHERE room_id = ? AND user_id = ?').get(roomId, userId) as any;
    const access = canAccessRoomContent({
      joinPolicy: room.join_policy,
      membershipStatus: member?.membership_status,
      userRole: member?.role,
    });

    if (!access.canPost) {
      return res.status(403).json({ error: 'You must be an active member to post in this room' });
    }
  }

  let pollJson: string | null = null;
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
    pollJson = JSON.stringify(cleanPollObj);
  }

  const postId = 'post_' + crypto.randomUUID().replace(/-/g, '').slice(0, 12);

  db.prepare(`
    INSERT INTO posts (id, author_id, room_id, category, title, body, poll_data, upvotes, downvotes, comment_count)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, 0)
  `).run(postId, userId, roomId || null, category, title.trim(), body.trim(), pollJson);

  // Auto-upvote own post
  db.prepare(`
    INSERT INTO votes (id, user_id, target_type, target_id, vote_value)
    VALUES (?, ?, 'post', ?, 1)
  `).run('v_' + crypto.randomUUID().slice(0, 10), userId, postId);

  // Mirror post to Supabase PostgreSQL when live Supabase Auth session is active
  if (supabaseAdmin && supabaseUserId) {
    try {
      await supabaseAdmin.from('posts').insert({
        author_id: supabaseUserId,
        category,
        title: title.trim(),
        body: body.trim(),
        poll_data: cleanPollObj,
        upvotes: 1,
        downvotes: 0,
        comment_count: 0,
      });
    } catch {
      // Non-fatal fallback
    }
  }

  return res.status(201).json({ id: postId, message: 'Post created successfully' });
});

// GET /api/posts/:id
app.get('/api/posts/:id', requireAuth, (req: Request, res: Response) => {
  const currentUserId = (req as any).user.id;
  const { id } = req.params;

  const post = db.prepare(`
    SELECT 
      p.*, pub.alias as author_alias, pub.avatar_seed as author_avatar_seed,
      r.name as room_name, r.slug as room_slug
    FROM posts p
    JOIN public_profiles pub ON pub.user_id = p.author_id
    LEFT JOIN rooms r ON r.id = p.room_id
    WHERE p.id = ?
  `).get(id) as any;

  if (!post) {
    return res.status(404).json({ error: 'Post not found' });
  }

  // Get comments
  const rawComments = db.prepare(`
    SELECT 
      c.*, pub.alias as author_alias, pub.avatar_seed as author_avatar_seed
    FROM comments c
    JOIN public_profiles pub ON pub.user_id = c.author_id
    WHERE c.post_id = ? AND c.status = 'published'
    ORDER BY c.created_at ASC
  `).all(id) as any[];

  let userVote = 0;
  let isBookmarked = false;

  if (currentUserId) {
    const voteRow = db.prepare(`
      SELECT vote_value FROM votes WHERE user_id = ? AND target_type = 'post' AND target_id = ?
    `).get(currentUserId, post.id) as any;
    if (voteRow) userVote = voteRow.vote_value;

    const bookmarkRow = db.prepare(`
      SELECT 1 FROM bookmarks WHERE user_id = ? AND post_id = ?
    `).get(currentUserId, post.id);
    if (bookmarkRow) isBookmarked = true;
  }

  let parsedPoll = null;
  if (post.poll_data) {
    try {
      parsedPoll = JSON.parse(post.poll_data);
      if (currentUserId) {
        const pollVoteRow = db.prepare(`
          SELECT option_id FROM poll_votes WHERE post_id = ? AND user_id = ?
        `).get(post.id, currentUserId) as any;
        if (pollVoteRow) {
          parsedPoll.userVotedOptionId = pollVoteRow.option_id;
        }
      }
    } catch {
      parsedPoll = null;
    }
  }

  const comments = rawComments.map((c) => ({
    id: c.id,
    post_id: c.post_id,
    parent_id: c.parent_id,
    body: c.body,
    upvotes: c.upvotes,
    created_at: c.created_at,
    author: {
      alias: c.author_alias,
      avatar_seed: c.author_avatar_seed,
    },
  }));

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
        alias: post.author_alias,
        avatar_seed: post.author_avatar_seed,
      },
      room: post.room_name
        ? {
            id: post.room_id,
            name: post.room_name,
            slug: post.room_slug,
          }
        : null,
      user_vote: userVote,
      is_bookmarked: isBookmarked,
      comments,
    },
  });
});

// POST /api/posts/:id/vote
app.post('/api/posts/:id/vote', requireAuth, (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const { id } = req.params;
  const { value } = req.body; // 1, -1, or 0 (to remove vote)

  const post = db.prepare('SELECT id FROM posts WHERE id = ?').get(id);
  if (!post) {
    return res.status(404).json({ error: 'Post not found' });
  }

  const existingVote = db.prepare(`
    SELECT vote_value FROM votes WHERE user_id = ? AND target_type = 'post' AND target_id = ?
  `).get(userId, id) as any;

  if (value === 0) {
    db.prepare(`
      DELETE FROM votes WHERE user_id = ? AND target_type = 'post' AND target_id = ?
    `).run(userId, id);
  } else {
    const val = value > 0 ? 1 : -1;
    if (existingVote) {
      db.prepare(`
        UPDATE votes SET vote_value = ? WHERE user_id = ? AND target_type = 'post' AND target_id = ?
      `).run(val, userId, id);
    } else {
      db.prepare(`
        INSERT INTO votes (id, user_id, target_type, target_id, vote_value)
        VALUES (?, ?, 'post', ?, ?)
      `).run('v_' + crypto.randomUUID().slice(0, 10), userId, id, val);
    }
  }

  // Recalculate upvotes and downvotes
  const counts = db.prepare(`
    SELECT 
      SUM(CASE WHEN vote_value = 1 THEN 1 ELSE 0 END) as up,
      SUM(CASE WHEN vote_value = -1 THEN 1 ELSE 0 END) as down
    FROM votes
    WHERE target_type = 'post' AND target_id = ?
  `).get(id) as any;

  const up = counts.up || 0;
  const down = counts.down || 0;

  db.prepare(`
    UPDATE posts SET upvotes = ?, downvotes = ? WHERE id = ?
  `).run(up, down, id);

  return res.json({ upvotes: up, downvotes: down, user_vote: value });
});

// POST /api/posts/:id/poll/vote
app.post('/api/posts/:id/poll/vote', requireAuth, (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const { id } = req.params;
  const { optionId } = req.body;

  if (!optionId || typeof optionId !== 'string') {
    return res.status(400).json({ error: 'Option ID is required to cast a vote' });
  }

  const post = db.prepare('SELECT id, poll_data FROM posts WHERE id = ?').get(id) as any;
  if (!post) {
    return res.status(404).json({ error: 'Post not found' });
  }

  if (!post.poll_data) {
    return res.status(400).json({ error: 'This discussion does not contain a poll' });
  }

  let poll: any;
  try {
    poll = JSON.parse(post.poll_data);
  } catch {
    return res.status(500).json({ error: 'Corrupted poll data' });
  }

  if (!poll.options || !Array.isArray(poll.options)) {
    return res.status(400).json({ error: 'Invalid poll structure' });
  }

  const targetOption = poll.options.find((opt: any) => String(opt.id) === String(optionId));
  if (!targetOption) {
    return res.status(400).json({ error: 'Selected option does not exist in this poll' });
  }

  // Check existing vote
  const existingVote = db.prepare(`
    SELECT option_id FROM poll_votes WHERE post_id = ? AND user_id = ?
  `).get(id, userId) as any;

  if (existingVote && String(existingVote.option_id) === String(optionId)) {
    // Already voted for this option, return current poll state
    return res.json({
      poll: { ...poll, userVotedOptionId: optionId },
      message: 'Vote already recorded',
    });
  }

  if (existingVote) {
    // Switch vote: decrement old option, increment new option
    db.prepare(`
      UPDATE poll_votes SET option_id = ?, created_at = datetime('now') WHERE post_id = ? AND user_id = ?
    `).run(optionId, id, userId);

    poll.options = poll.options.map((opt: any) => {
      if (String(opt.id) === String(existingVote.option_id)) {
        return { ...opt, votes: Math.max(0, (opt.votes || 0) - 1) };
      }
      if (String(opt.id) === String(optionId)) {
        return { ...opt, votes: (opt.votes || 0) + 1 };
      }
      return opt;
    });
  } else {
    // Initial vote
    const voteId = 'pv_' + crypto.randomUUID().replace(/-/g, '').slice(0, 10);
    db.prepare(`
      INSERT INTO poll_votes (id, post_id, user_id, option_id)
      VALUES (?, ?, ?, ?)
    `).run(voteId, id, userId, optionId);

    poll.options = poll.options.map((opt: any) => {
      if (String(opt.id) === String(optionId)) {
        return { ...opt, votes: (opt.votes || 0) + 1 };
      }
      return opt;
    });
  }

  // Persist updated poll data back into post
  db.prepare(`
    UPDATE posts SET poll_data = ? WHERE id = ?
  `).run(JSON.stringify(poll), id);

  return res.json({
    poll: { ...poll, userVotedOptionId: optionId },
    message: 'Anonymous vote cast successfully',
  });
});

// POST /api/posts/:id/comments
app.post('/api/posts/:id/comments', requireAuth, (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const { id } = req.params;
  const { body, parent_id } = req.body;

  if (!body || !body.trim()) {
    return res.status(400).json({ error: 'Comment text is required' });
  }

  const post = db.prepare('SELECT id, author_id, title FROM posts WHERE id = ?').get(id) as any;
  if (!post) {
    return res.status(404).json({ error: 'Post not found' });
  }

  const commentId = 'cmt_' + crypto.randomUUID().replace(/-/g, '').slice(0, 12);

  db.prepare(`
    INSERT INTO comments (id, post_id, author_id, parent_id, body)
    VALUES (?, ?, ?, ?, ?)
  `).run(commentId, id, userId, parent_id || null, body.trim());

  db.prepare(`
    UPDATE posts SET comment_count = comment_count + 1 WHERE id = ?
  `).run(id);

  // Send notification to post author if commenter is not author
  if (post.author_id !== userId) {
    const authorProfile = db.prepare('SELECT alias FROM public_profiles WHERE user_id = ?').get(userId) as any;
    db.prepare(`
      INSERT INTO notifications (id, recipient_id, actor_id, type, title, body, link)
      VALUES (?, ?, ?, 'comment', 'New Comment', ?, ?)
    `).run(
      'notif_' + crypto.randomUUID().slice(0, 10),
      post.author_id,
      userId,
      `${authorProfile?.alias || 'Someone'} commented on your post: "${post.title.slice(0, 35)}..."`,
      `/feed`
    );
  }

  return res.status(201).json({ id: commentId, message: 'Comment added' });
});

// POST /api/posts/:id/bookmark
app.post('/api/posts/:id/bookmark', requireAuth, (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const { id } = req.params;

  const existing = db.prepare('SELECT id FROM bookmarks WHERE user_id = ? AND post_id = ?').get(userId, id);
  if (existing) {
    db.prepare('DELETE FROM bookmarks WHERE user_id = ? AND post_id = ?').run(userId, id);
    return res.json({ bookmarked: false });
  } else {
    db.prepare('INSERT INTO bookmarks (id, user_id, post_id) VALUES (?, ?, ?)').run(
      'bm_' + crypto.randomUUID().slice(0, 10),
      userId,
      id
    );
    return res.json({ bookmarked: true });
  }
});

// DELETE /api/posts/:id
app.delete('/api/posts/:id', requireAuth, (req: Request, res: Response) => {
  const user = (req as any).user;
  const { id } = req.params;

  const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(id) as any;
  if (!post) {
    return res.status(404).json({ error: 'Post not found' });
  }

  const isAuthor = post.author_id === user.id;
  const isMod = user.role === 'admin' || user.role === 'moderator';

  if (!isAuthor && !isMod) {
    return res.status(403).json({ error: 'Unauthorized to delete this post' });
  }

  db.prepare('DELETE FROM posts WHERE id = ?').run(id);

  if (isMod && !isAuthor) {
    db.prepare(`
      INSERT INTO audit_logs (id, actor_id, action_type, target_type, target_id, details)
      VALUES (?, ?, 'post_delete', 'post', ?, ?)
    `).run('aud_' + crypto.randomUUID().slice(0, 10), user.id, id, JSON.stringify({ reason: 'Moderator removal' }));
  }

  return res.json({ message: 'Post removed successfully' });
});

// ==============================================================================
// ROOMS (STUDENT GROUPS) API
// ==============================================================================

// GET /api/rooms
app.get('/api/rooms', requireAuth, (req: Request, res: Response) => {
  const currentUserId = (req as any).user.id;
  const { tab = 'all', category, search } = req.query;

  let query = `
    SELECT 
      r.*, pub.alias as owner_alias,
      (SELECT count(*) FROM room_members rm WHERE rm.room_id = r.id AND rm.membership_status = 'active') as member_count,
      (SELECT count(*) FROM posts p WHERE p.room_id = r.id) as post_count
    FROM rooms r
    JOIN public_profiles pub ON pub.user_id = r.owner_id
    WHERE r.status = 'active'
  `;
  const params: any[] = [];

  if (category && category !== 'All') {
    query += ` AND r.category = ?`;
    params.push(category);
  }

  if (search && typeof search === 'string' && search.trim()) {
    query += ` AND (r.name LIKE ? OR r.description LIKE ?)`;
    const term = `%${search.trim()}%`;
    params.push(term, term);
  }

  if (tab === 'my-rooms' && currentUserId) {
    query += ` AND EXISTS (SELECT 1 FROM room_members rm WHERE rm.room_id = r.id AND rm.user_id = ? AND rm.membership_status = 'active')`;
    params.push(currentUserId);
  }

  query += ` ORDER BY member_count DESC, r.created_at DESC`;

  const rooms = db.prepare(query).all(...params) as any[];

  // Attach membership status for current user
  const enriched = rooms.map((room) => {
    let myMembership = null;
    let pendingRequest = false;

    if (currentUserId) {
      const member = db.prepare(`
        SELECT role, membership_status FROM room_members WHERE room_id = ? AND user_id = ?
      `).get(room.id, currentUserId) as any;

      if (member) {
        myMembership = member.role;
      } else {
        const reqRow = db.prepare(`
          SELECT status FROM room_join_requests WHERE room_id = ? AND user_id = ? AND status = 'pending'
        `).get(room.id, currentUserId);
        if (reqRow) pendingRequest = true;
      }
    }

    return {
      id: room.id,
      name: room.name,
      slug: room.slug,
      description: room.description,
      category: room.category,
      join_policy: room.join_policy,
      visibility: room.visibility,
      member_count: room.member_count,
      post_count: room.post_count,
      owner_alias: room.owner_alias,
      is_member: myMembership !== null,
      my_role: myMembership,
      pending_request: pendingRequest,
    };
  });

  return res.json({ rooms: enriched });
});

// POST /api/rooms
app.post('/api/rooms', requireAuth, (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const { name, description, category, join_policy = 'request' } = req.body;

  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Room name is required' });
  }

  if (!description || !description.trim()) {
    return res.status(400).json({ error: 'Room description is required' });
  }

  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '') + '-' + Math.floor(100 + Math.random() * 900);

  const roomId = 'room_' + crypto.randomUUID().replace(/-/g, '').slice(0, 12);

  db.prepare(`
    INSERT INTO rooms (id, owner_id, name, slug, description, category, join_policy)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(roomId, userId, name.trim(), slug, description.trim(), category || 'General', join_policy);

  db.prepare(`
    INSERT INTO room_members (room_id, user_id, role, membership_status)
    VALUES (?, ?, 'owner', 'active')
  `).run(roomId, userId);

  return res.status(201).json({ id: roomId, slug, message: 'Room created successfully' });
});

// GET /api/rooms/:id
app.get('/api/rooms/:id', requireAuth, (req: Request, res: Response) => {
  const currentUserId = (req as any).user.id;
  const { id } = req.params;

  const room = db.prepare(`
    SELECT r.*, pub.alias as owner_alias,
      (SELECT count(*) FROM room_members rm WHERE rm.room_id = r.id AND rm.membership_status = 'active') as member_count
    FROM rooms r
    JOIN public_profiles pub ON pub.user_id = r.owner_id
    WHERE r.id = ? OR r.slug = ?
  `).get(id, id) as any;

  if (!room) {
    return res.status(404).json({ error: 'Room not found' });
  }

  let myMemberRole = null;
  let isPending = false;

  if (currentUserId) {
    const mem = db.prepare('SELECT role FROM room_members WHERE room_id = ? AND user_id = ?').get(room.id, currentUserId) as any;
    if (mem) {
      myMemberRole = mem.role;
    } else {
      const joinReq = db.prepare("SELECT status FROM room_join_requests WHERE room_id = ? AND user_id = ? AND status = 'pending'").get(room.id, currentUserId);
      if (joinReq) isPending = true;
    }
  }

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
      member_count: room.member_count,
      owner_alias: room.owner_alias,
      is_owner: room.owner_id === currentUserId,
      is_member: myMemberRole !== null,
      my_role: myMemberRole,
      pending_request: isPending,
      access,
    },
  });
});

// POST /api/rooms/:id/join
app.post('/api/rooms/:id/join', requireAuth, (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const { id } = req.params;

  const room = db.prepare('SELECT * FROM rooms WHERE id = ? OR slug = ?').get(id, id) as any;
  if (!room) {
    return res.status(404).json({ error: 'Room not found' });
  }

  const existingMember = db.prepare('SELECT * FROM room_members WHERE room_id = ? AND user_id = ?').get(room.id, userId);
  if (existingMember) {
    return res.status(400).json({ error: 'You are already a member of this room' });
  }

  if (room.join_policy === 'open') {
    db.prepare("INSERT INTO room_members (room_id, user_id, role, membership_status) VALUES (?, ?, 'member', 'active')")
      .run(room.id, userId);
    return res.json({ status: 'joined', message: 'Joined room successfully' });
  } else if (room.join_policy === 'request') {
    const existingReq = db.prepare("SELECT * FROM room_join_requests WHERE room_id = ? AND user_id = ?").get(room.id, userId) as any;
    if (existingReq && existingReq.status === 'pending') {
      return res.status(400).json({ error: 'A join request is already pending for this room' });
    }

    const reqId = 'req_' + crypto.randomUUID().slice(0, 10);
    db.prepare(`
      INSERT INTO room_join_requests (id, room_id, user_id, status)
      VALUES (?, ?, ?, 'pending')
      ON CONFLICT(room_id, user_id) DO UPDATE SET status = 'pending', created_at = datetime('now')
    `).run(reqId, room.id, userId);

    // Notify room owner
    const userAlias = (db.prepare('SELECT alias FROM public_profiles WHERE user_id = ?').get(userId) as any)?.alias;
    db.prepare(`
      INSERT INTO notifications (id, recipient_id, actor_id, type, title, body, link)
      VALUES (?, ?, ?, 'room_request', 'New Room Join Request', ?, ?)
    `).run(
      'notif_' + crypto.randomUUID().slice(0, 10),
      room.owner_id,
      userId,
      `${userAlias || 'A student'} requested to join your room "${room.name}"`,
      `/rooms/${room.slug}`
    );

    return res.json({ status: 'requested', message: 'Join request submitted to room owner' });
  } else {
    return res.status(403).json({ error: 'This room is invite-only' });
  }
});

// GET /api/rooms/:id/requests
app.get('/api/rooms/:id/requests', requireAuth, (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const { id } = req.params;

  const room = db.prepare('SELECT * FROM rooms WHERE id = ? OR slug = ?').get(id, id) as any;
  if (!room) {
    return res.status(404).json({ error: 'Room not found' });
  }

  // Check owner or mod
  const mem = db.prepare('SELECT role FROM room_members WHERE room_id = ? AND user_id = ?').get(room.id, userId) as any;
  if (!mem || (mem.role !== 'owner' && mem.role !== 'moderator')) {
    return res.status(403).json({ error: 'Only room owners and moderators can review requests' });
  }

  const requests = db.prepare(`
    SELECT rjr.*, pub.alias as applicant_alias, pub.avatar_seed as applicant_avatar_seed
    FROM room_join_requests rjr
    JOIN public_profiles pub ON pub.user_id = rjr.user_id
    WHERE rjr.room_id = ? AND rjr.status = 'pending'
    ORDER BY rjr.created_at ASC
  `).all(room.id);

  return res.json({ requests: sanitizeZeroIdLeak(requests, userId) });
});

// POST /api/rooms/:id/requests/:requestId
app.post('/api/rooms/:id/requests/:requestId', requireAuth, (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const { id, requestId } = req.params;
  const { action } = req.body; // 'approve' or 'reject'

  const room = db.prepare('SELECT * FROM rooms WHERE id = ? OR slug = ?').get(id, id) as any;
  if (!room) {
    return res.status(404).json({ error: 'Room not found' });
  }

  const mem = db.prepare('SELECT role FROM room_members WHERE room_id = ? AND user_id = ?').get(room.id, userId) as any;
  if (!mem || (mem.role !== 'owner' && mem.role !== 'moderator')) {
    return res.status(403).json({ error: 'Unauthorized to review requests' });
  }

  const request = db.prepare('SELECT * FROM room_join_requests WHERE id = ? AND room_id = ?').get(requestId, room.id) as any;
  if (!request) {
    return res.status(404).json({ error: 'Join request not found' });
  }

  if (action === 'approve') {
    db.prepare("UPDATE room_join_requests SET status = 'approved', reviewed_at = datetime('now'), reviewed_by = ? WHERE id = ?")
      .run(userId, requestId);

    db.prepare(`
      INSERT INTO room_members (room_id, user_id, role, membership_status)
      VALUES (?, ?, 'member', 'active')
      ON CONFLICT(room_id, user_id) DO UPDATE SET membership_status = 'active'
    `).run(room.id, request.user_id);

    // Notify applicant
    db.prepare(`
      INSERT INTO notifications (id, recipient_id, actor_id, type, title, body, link)
      VALUES (?, ?, ?, 'room_approved', 'Room Request Approved', ?, ?)
    `).run(
      'notif_' + crypto.randomUUID().slice(0, 10),
      request.user_id,
      userId,
      `Your request to join "${room.name}" was approved!`,
      `/rooms/${room.slug}`
    );

    return res.json({ message: 'Request approved and member added' });
  } else {
    db.prepare("UPDATE room_join_requests SET status = 'rejected', reviewed_at = datetime('now'), reviewed_by = ? WHERE id = ?")
      .run(userId, requestId);
    return res.json({ message: 'Request rejected' });
  }
});

// ==============================================================================
// PERSONAL CHAT REQUESTS & DIRECT MESSAGING API
// ==============================================================================

// GET /api/messages/requests
app.get('/api/messages/requests', requireAuth, (req: Request, res: Response) => {
  const userId = (req as any).user.id;

  const incoming = db.prepare(`
    SELECT req.*, pub.alias as sender_alias, pub.avatar_seed as sender_avatar_seed, pub.created_at as sender_joined_at
    FROM dm_requests req
    JOIN public_profiles pub ON pub.user_id = req.sender_id
    WHERE req.recipient_id = ? AND req.status = 'pending'
    ORDER BY req.created_at DESC
  `).all(userId);

  const sent = db.prepare(`
    SELECT req.*, pub.alias as recipient_alias, pub.avatar_seed as recipient_avatar_seed
    FROM dm_requests req
    JOIN public_profiles pub ON pub.user_id = req.recipient_id
    WHERE req.sender_id = ?
    ORDER BY req.created_at DESC
  `).all(userId);

  return res.json({
    incoming: sanitizeZeroIdLeak(incoming, userId),
    sent: sanitizeZeroIdLeak(sent, userId),
  });
});

// POST /api/messages/requests
app.post('/api/messages/requests', requireAuth, (req: Request, res: Response) => {
  const senderId = (req as any).user.id;
  const { targetAlias, introNote } = req.body;

  if (!targetAlias || !targetAlias.trim()) {
    return res.status(400).json({ error: 'Target student alias is required' });
  }

  const targetProfile = db.prepare('SELECT user_id, alias FROM public_profiles WHERE alias = ?').get(targetAlias.trim()) as any;
  if (!targetProfile) {
    return res.status(404).json({ error: 'Student profile not found' });
  }

  const recipientId = targetProfile.user_id;

  if (recipientId === senderId) {
    return res.status(400).json({ error: 'You cannot send a chat request to yourself' });
  }

  // Check if blocked
  const isBlocked = db.prepare(`
    SELECT 1 FROM blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)
  `).get(senderId, recipientId, recipientId, senderId);

  if (isBlocked) {
    return res.status(403).json({ error: 'Unable to send request to this account' });
  }

  // Check if recipient allows DMs
  const recipientPriv = db.prepare('SELECT allow_dm_requests FROM private_profiles WHERE id = ?').get(recipientId) as any;
  if (recipientPriv && !recipientPriv.allow_dm_requests) {
    return res.status(403).json({ error: 'This student has disabled direct chat requests' });
  }

  // Check existing request
  const existing = db.prepare('SELECT * FROM dm_requests WHERE sender_id = ? AND recipient_id = ?').get(senderId, recipientId) as any;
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

  const requestId = 'dm_req_' + crypto.randomUUID().slice(0, 10);
  db.prepare(`
    INSERT INTO dm_requests (id, sender_id, recipient_id, intro_note, status)
    VALUES (?, ?, ?, ?, 'pending')
  `).run(requestId, senderId, recipientId, introNote ? introNote.trim() : null);

  const senderAlias = (db.prepare('SELECT alias FROM public_profiles WHERE user_id = ?').get(senderId) as any)?.alias;

  db.prepare(`
    INSERT INTO notifications (id, recipient_id, actor_id, type, title, body, link)
    VALUES (?, ?, ?, 'dm_request', 'New Chat Request', ?, '/messages/requests')
  `).run(
    'notif_' + crypto.randomUUID().slice(0, 10),
    recipientId,
    senderId,
    `${senderAlias || 'A student'} sent you a personal chat request`
  );

  return res.status(201).json({ id: requestId, message: 'Chat request sent successfully' });
});

// POST /api/messages/requests/:id
app.post('/api/messages/requests/:id', requireAuth, (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const { id } = req.params;
  const { action } = req.body; // 'accept' or 'reject'

  const request = db.prepare('SELECT * FROM dm_requests WHERE id = ? AND recipient_id = ?').get(id, userId) as any;
  if (!request) {
    return res.status(404).json({ error: 'Chat request not found or not addressed to you' });
  }

  if (action === 'accept') {
    db.prepare("UPDATE dm_requests SET status = 'accepted', reviewed_at = datetime('now') WHERE id = ?").run(id);

    // Create or find conversation
    // Order participants deterministically to avoid duplicates
    const [p1, p2] = [request.sender_id, request.recipient_id].sort();
    let conv = db.prepare('SELECT id FROM conversations WHERE participant_1 = ? AND participant_2 = ?').get(p1, p2) as any;

    if (!conv) {
      const convId = 'conv_' + crypto.randomUUID().slice(0, 12);
      db.prepare(`
        INSERT INTO conversations (id, participant_1, participant_2, created_from_request_id)
        VALUES (?, ?, ?, ?)
      `).run(convId, p1, p2, id);
      conv = { id: convId };
    }

    const myAlias = (db.prepare('SELECT alias FROM public_profiles WHERE user_id = ?').get(userId) as any)?.alias;

    // Notify sender that their request was accepted
    db.prepare(`
      INSERT INTO notifications (id, recipient_id, actor_id, type, title, body, link)
      VALUES (?, ?, ?, 'dm_accepted', 'Chat Request Accepted', ?, ?)
    `).run(
      'notif_' + crypto.randomUUID().slice(0, 10),
      request.sender_id,
      userId,
      `${myAlias || 'Student'} accepted your chat request! You can now exchange private messages.`,
      `/messages/${conv.id}`
    );

    return res.json({ message: 'Chat request accepted', conversationId: conv.id });
  } else {
    db.prepare("UPDATE dm_requests SET status = 'rejected', reviewed_at = datetime('now') WHERE id = ?").run(id);
    return res.json({ message: 'Chat request declined' });
  }
});

// GET /api/messages
app.get('/api/messages', requireAuth, (req: Request, res: Response) => {
  const userId = (req as any).user.id;

  const convs = db.prepare(`
    SELECT 
      c.*,
      CASE WHEN c.participant_1 = ? THEN c.participant_2 ELSE c.participant_1 END as partner_id,
      pub.alias as partner_alias, pub.avatar_seed as partner_avatar_seed,
      (SELECT body FROM direct_messages dm WHERE dm.conversation_id = c.id ORDER BY dm.created_at DESC LIMIT 1) as last_message_body,
      (SELECT created_at FROM direct_messages dm WHERE dm.conversation_id = c.id ORDER BY dm.created_at DESC LIMIT 1) as last_message_time
    FROM conversations c
    JOIN public_profiles pub ON pub.user_id = (CASE WHEN c.participant_1 = ? THEN c.participant_2 ELSE c.participant_1 END)
    WHERE c.participant_1 = ? OR c.participant_2 = ?
    ORDER BY c.last_message_at DESC
  `).all(userId, userId, userId, userId) as any[];

  return res.json({ conversations: sanitizeZeroIdLeak(convs, userId) });
});

// GET /api/messages/:conversationId
app.get('/api/messages/:conversationId', requireAuth, (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const { conversationId } = req.params;

  const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(conversationId) as any;
  if (!conv) {
    return res.status(404).json({ error: 'Conversation not found' });
  }

  if (conv.participant_1 !== userId && conv.participant_2 !== userId) {
    return res.status(403).json({ error: 'You do not have access to this conversation' });
  }

  const partnerId = conv.participant_1 === userId ? conv.participant_2 : conv.participant_1;
  const partnerProfile = db.prepare('SELECT alias, avatar_seed FROM public_profiles WHERE user_id = ?').get(partnerId) as any;

  const messages = db.prepare(`
    SELECT dm.*, pub.alias as sender_alias
    FROM direct_messages dm
    JOIN public_profiles pub ON pub.user_id = dm.sender_id
    WHERE dm.conversation_id = ?
    ORDER BY dm.created_at ASC
  `).all(conversationId);

  return res.json({
    conversation: {
      id: conv.id,
      partner: {
        id: partnerProfile?.alias || 'anonymous_peer',
        alias: partnerProfile?.alias,
        avatar_seed: partnerProfile?.avatar_seed,
      },
      messages: sanitizeZeroIdLeak(messages, userId),
    },
  });
});

// POST /api/messages/:conversationId
app.post('/api/messages/:conversationId', requireAuth, (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const { conversationId } = req.params;
  const { body } = req.body;

  if (!body || !body.trim()) {
    return res.status(400).json({ error: 'Message content cannot be empty' });
  }

  const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(conversationId) as any;
  if (!conv) {
    return res.status(404).json({ error: 'Conversation not found' });
  }

  if (conv.participant_1 !== userId && conv.participant_2 !== userId) {
    return res.status(403).json({ error: 'You do not have access to this conversation' });
  }

  const partnerId = conv.participant_1 === userId ? conv.participant_2 : conv.participant_1;

  // Check if blocked
  const isBlocked = db.prepare(`
    SELECT 1 FROM blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)
  `).get(userId, partnerId, partnerId, userId);

  if (isBlocked) {
    return res.status(403).json({ error: 'Cannot send message; communication is blocked' });
  }

  const messageId = 'dm_' + crypto.randomUUID().slice(0, 10);
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO direct_messages (id, conversation_id, sender_id, body, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(messageId, conversationId, userId, body.trim(), now);

  db.prepare('UPDATE conversations SET last_message_at = ? WHERE id = ?').run(now, conversationId);

  return res.status(201).json({
    message: sanitizeZeroIdLeak({
      id: messageId,
      conversation_id: conversationId,
      sender_id: userId,
      body: body.trim(),
      created_at: now,
    }, userId),
  });
});

// ==============================================================================
// PUBLIC PROFILES API
// ==============================================================================

// GET /api/profiles/:alias
app.get('/api/profiles/:alias', requireAuth, async (req: Request, res: Response) => {
  const currentUserId = (req as any).user.id;
  const { alias } = req.params;

  const profile = db.prepare(`
    SELECT pub.*, p.role, p.email, p.allow_dm_requests
    FROM public_profiles pub
    JOIN private_profiles p ON p.id = pub.user_id
    WHERE pub.alias = ?
  `).get(alias) as any;

  if (!profile) {
    return res.status(404).json({ error: 'Student profile not found' });
  }

  const isSelf = currentUserId === profile.user_id;

  // Check DM status between current user and this profile
  let dmStatus: 'none' | 'pending' | 'accepted' | 'rejected' | 'self' = 'none';
  let isBlocked = false;

  if (isSelf) {
    dmStatus = 'self';
  } else if (currentUserId) {
    const dmReq = db.prepare(`
      SELECT status FROM dm_requests
      WHERE (sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?)
    `).get(currentUserId, profile.user_id, profile.user_id, currentUserId) as any;

    if (dmReq) {
      dmStatus = dmReq.status;
    }

    const blockRow = db.prepare(`
      SELECT 1 FROM blocks WHERE blocker_id = ? AND blocked_id = ?
    `).get(currentUserId, profile.user_id);
    if (blockRow) isBlocked = true;
  }

  // Get student's public activity count
  const postCount = (db.prepare("SELECT count(*) as count FROM posts WHERE author_id = ? AND status = 'published'").get(profile.user_id) as any).count;

  return res.json({
    profile: {
      alias: profile.alias,
      avatar_seed: profile.avatar_seed,
      avatar_style: profile.avatar_style === 'pink' ? 'pink' : 'blue',
      // GENDER IS DISCLOSED ON THE DETAILED PROFILE PAGE ONLY
      gender: profile.gender,
      branch: profile.branch || '',
      academic_year: profile.academic_year || '',
      campus_status: profile.campus_status || '',
      skills_interests: parseJsonStringArray(profile.skills_interests),
      clubs: parseJsonStringArray(profile.clubs),
      bio: profile.bio || '',
      profile_completed: Boolean(profile.profile_completed),
      role: profile.role,
      created_at: profile.created_at,
      email: isSelf ? maskEmailForDisplay(profile.email) : undefined, // Masked even for self, NEVER exposed to peers
      post_count: postCount,
      allow_dm_requests: Boolean(profile.allow_dm_requests),
      dm_status: dmStatus,
      is_blocked: isBlocked,
      is_self: isSelf,
    },
  });
});

// ==============================================================================
// SAFETY, REPORTING & ADMIN MODERATION API
// ==============================================================================

// POST /api/reports
app.post('/api/reports', requireAuth, (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const { targetType, targetId, reason, description } = req.body;

  if (!targetType || !targetId || !reason) {
    return res.status(400).json({ error: 'Target type, target ID, and reason are required' });
  }

  const reportId = 'rep_' + crypto.randomUUID().slice(0, 10);
  db.prepare(`
    INSERT INTO reports (id, reporter_id, target_type, target_id, reason, description)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(reportId, userId, targetType, targetId, reason, description ? description.trim() : '');

  return res.status(201).json({ message: 'Thank you for helping keep Campus Circle safe. Report submitted for review.' });
});

// POST /api/blocks
app.post('/api/blocks', requireAuth, (req: Request, res: Response) => {
  const blockerId = (req as any).user.id;
  const { targetAlias } = req.body;

  const target = db.prepare('SELECT user_id FROM public_profiles WHERE alias = ?').get(targetAlias) as any;
  if (!target) {
    return res.status(404).json({ error: 'User not found' });
  }

  db.prepare(`
    INSERT INTO blocks (blocker_id, blocked_id)
    VALUES (?, ?)
    ON CONFLICT(blocker_id, blocked_id) DO NOTHING
  `).run(blockerId, target.user_id);

  return res.json({ message: 'User blocked' });
});

// GET /api/admin/reports
app.get('/api/admin/reports', requireAdmin, (req: Request, res: Response) => {
  const adminId = (req as any).user.id;
  const reports = db.prepare(`
    SELECT r.*, pub.alias as reporter_alias
    FROM reports r
    JOIN public_profiles pub ON pub.user_id = r.reporter_id
    ORDER BY r.created_at DESC
  `).all();

  return res.json({ reports: sanitizeZeroIdLeak(reports, adminId) });
});

// POST /api/admin/reports/:id/action
app.post('/api/admin/reports/:id/action', requireAdmin, (req: Request, res: Response) => {
  const adminId = (req as any).user.id;
  const { id } = req.params;
  const { action, reason } = req.body; // 'warning', 'content_removed', 'dismissed', 'suspend'

  const report = db.prepare('SELECT * FROM reports WHERE id = ?').get(id) as any;
  if (!report) {
    return res.status(404).json({ error: 'Report not found' });
  }

  db.prepare(`
    UPDATE reports 
    SET status = 'reviewed', review_action = ?, reviewed_by = ?, reviewed_at = datetime('now')
    WHERE id = ?
  `).run(action, adminId, id);

  if (action === 'content_removed' && report.target_type === 'post') {
    db.prepare("UPDATE posts SET status = 'removed' WHERE id = ?").run(report.target_id);
  }

  db.prepare(`
    INSERT INTO audit_logs (id, actor_id, action_type, target_type, target_id, details)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    'aud_' + crypto.randomUUID().slice(0, 10),
    adminId,
    `moderation_${action}`,
    report.target_type,
    report.target_id,
    JSON.stringify({ reason: reason || 'Enforcing community standards' })
  );

  return res.json({ message: `Report marked as ${action}` });
});

// GET /api/admin/audit
app.get('/api/admin/audit', requireAdmin, (req: Request, res: Response) => {
  const adminId = (req as any).user.id;
  const logs = db.prepare(`
    SELECT a.*, pub.alias as actor_alias
    FROM audit_logs a
    LEFT JOIN public_profiles pub ON pub.user_id = a.actor_id
    ORDER BY a.created_at DESC
    LIMIT 100
  `).all();
  return res.json({ logs: sanitizeZeroIdLeak(logs, adminId) });
});

// ==============================================================================
// NOTIFICATIONS API
// ==============================================================================

// GET /api/notifications
app.get('/api/notifications', requireAuth, (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const notifs = db.prepare(`
    SELECT * FROM notifications WHERE recipient_id = ? ORDER BY created_at DESC LIMIT 50
  `).all(userId);

  return res.json({ notifications: sanitizeZeroIdLeak(notifs, userId) });
});

// POST /api/notifications/read
app.post('/api/notifications/read', requireAuth, (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const { id } = req.body;

  if (id) {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND recipient_id = ?').run(id, userId);
  } else {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE recipient_id = ?').run(userId);
  }

  return res.json({ message: 'Notifications marked as read' });
});

// ==============================================================================
// SETTINGS API
// ==============================================================================

// POST /api/settings
app.post('/api/settings', requireAuth, async (req: Request, res: Response) => {
  const userId = (req as any).user.id;
  const supabaseUserId = (req as any).supabaseUserId;
  const { allow_dm_requests, bio, gender } = req.body;

  const remotePubUpdate: Record<string, any> = {};
  const remotePrivUpdate: Record<string, any> = {};

  if (gender !== undefined) {
    const genderCheck = validateMandatoryGender(gender);
    if (!genderCheck.valid || !genderCheck.normalizedGender) {
      return res.status(400).json({ error: genderCheck.error || 'Compulsory gender is required' });
    }
    db.prepare('UPDATE public_profiles SET gender = ? WHERE user_id = ?').run(genderCheck.normalizedGender, userId);
    remotePubUpdate.gender = genderCheck.normalizedGender;
  }

  if (typeof allow_dm_requests === 'boolean') {
    db.prepare('UPDATE private_profiles SET allow_dm_requests = ? WHERE id = ?').run(allow_dm_requests ? 1 : 0, userId);
    remotePrivUpdate.allow_dm_requests = allow_dm_requests;
  }

  if (typeof bio === 'string') {
    const cleanBio = bio.trim().slice(0, 200);
    db.prepare('UPDATE public_profiles SET bio = ? WHERE user_id = ?').run(cleanBio, userId);
    remotePubUpdate.bio = cleanBio;
  }

  if (supabaseAdmin && supabaseUserId) {
    try {
      if (Object.keys(remotePubUpdate).length > 0) {
        await supabaseAdmin
          .from('public_profiles')
          .update({ ...remotePubUpdate, updated_at: new Date().toISOString() })
          .eq('user_id', supabaseUserId);
      }
      if (Object.keys(remotePrivUpdate).length > 0) {
        await supabaseAdmin
          .from('private_profiles')
          .update({ ...remotePrivUpdate, updated_at: new Date().toISOString() })
          .eq('id', supabaseUserId);
      }
    } catch {
      // Non-fatal remote sync fallback
    }
  }

  return res.json({ message: 'Settings updated' });
});

// Return clean JSON 404 for any unknown API route instead of serving SPA HTML
app.all('/api/*', (_req: Request, res: Response) => {
  return res.status(404).json({ error: 'API endpoint not found' });
});

// ==============================================================================
// DEV SERVER / VITE INTEGRATION
// ==============================================================================
async function startServer() {
  const PORT = 3000;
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
    console.log(`Campus Circle full-stack server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
