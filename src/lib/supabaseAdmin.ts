import { createClient, SupabaseClient, User } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';

export function isServerSupabaseConfigured(): boolean {
  if (!supabaseUrl || !serviceRoleKey) return false;
  if (
    supabaseUrl.includes('your-project-id') ||
    serviceRoleKey.includes('your-service-role')
  ) {
    return false;
  }
  try {
    const parsed = new URL(supabaseUrl);
    return Boolean(parsed.protocol && parsed.host);
  } catch {
    return false;
  }
}

export const supabaseAdmin: SupabaseClient | null = isServerSupabaseConfigured()
  ? createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    })
  : null;

/**
 * Ephemeral anon client used strictly for password credential verification on login/password-change.
 */
export function createAnonAuthClient(): SupabaseClient | null {
  if (!supabaseUrl || !anonKey) return null;
  return createClient(supabaseUrl, anonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

/**
 * Verifies a Supabase Auth JWT access token sent from the browser.
 */
export async function verifySupabaseBearerToken(token: string): Promise<User | null> {
  if (!supabaseAdmin || !token) return null;
  try {
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data?.user) return null;
    return data.user;
  } catch {
    return null;
  }
}

const REQUIRED_TABLES = [
  'private_profiles',
  'public_profiles',
  'rooms',
  'room_members',
  'room_join_requests',
  'posts',
  'comments',
  'votes',
  'poll_votes',
  'dm_requests',
  'conversations',
  'direct_messages',
  'blocks',
  'reports',
  'moderation_actions',
  'audit_logs',
  'notifications',
  'bookmarks',
] as const;

export async function checkServerSupabaseTables(): Promise<{
  tablesReady: boolean;
  tableHealth: Record<string, boolean>;
}> {
  const tableHealth: Record<string, boolean> = {};
  if (!supabaseAdmin) {
    for (const t of REQUIRED_TABLES) tableHealth[t] = false;
    return { tablesReady: false, tableHealth };
  }

  await Promise.all(
    REQUIRED_TABLES.map(async (table) => {
      const { error } = await supabaseAdmin
        .from(table)
        .select('*', { head: true, count: 'exact' });
      tableHealth[table] = !error;
    })
  );

  const tablesReady = Object.values(tableHealth).every(Boolean);
  return { tablesReady, tableHealth };
}
