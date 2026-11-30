import { createClient, SupabaseClient, User } from '@supabase/supabase-js';
import type { SupabaseTableHealth } from '../types/index.js';

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY || '';

export function isServerSupabaseConfigured(): boolean {
  if (!SUPABASE_URL || !SUPABASE_KEY) return false;
  if (
    SUPABASE_URL.includes('your-project-id') ||
    SUPABASE_KEY.includes('your-anon-public-key') ||
    SUPABASE_KEY.includes('your-service-role-secret-key')
  ) {
    return false;
  }
  try {
    const parsed = new URL(SUPABASE_URL);
    return Boolean(parsed.protocol && parsed.host);
  } catch {
    return false;
  }
}

export function hasServiceRoleKey(): boolean {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  return Boolean(key && !key.includes('your-service-role-secret-key'));
}

export const supabaseAdmin: SupabaseClient | null = isServerSupabaseConfigured()
  ? createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    })
  : null;

export const supabaseAuthVerifier: SupabaseClient | null =
  isServerSupabaseConfigured() && (SUPABASE_ANON_KEY || SUPABASE_KEY)
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY || SUPABASE_KEY, {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      })
    : null;

/**
 * Verifies a Supabase Auth JWT Bearer token on the server.
 */
export async function verifySupabaseBearerToken(token: string): Promise<User | null> {
  if (!token || !supabaseAuthVerifier) return null;
  // Quick structural check for JWT (header.payload.signature) to avoid unnecessary network calls on local tokens
  if (token.split('.').length !== 3) return null;
  try {
    const { data, error } = await supabaseAuthVerifier.auth.getUser(token);
    if (error || !data?.user) return null;
    return data.user;
  } catch {
    return null;
  }
}

const CORE_TABLES = [
  'private_profiles',
  'public_profiles',
  'posts',
  'poll_votes',
  'rooms',
  'direct_messages',
] as const;

/**
 * Probes core Supabase PostgreSQL tables to report live schema & RLS readiness.
 */
export async function checkServerSupabaseTables(): Promise<{
  tablesReady: boolean;
  tableHealth: SupabaseTableHealth[];
}> {
  if (!supabaseAdmin) {
    return {
      tablesReady: false,
      tableHealth: CORE_TABLES.map((table) => ({
        table,
        ready: false,
        rowCount: null,
        error: 'Supabase environment variables not configured',
      })),
    };
  }

  const results = await Promise.all(
    CORE_TABLES.map(async (table): Promise<SupabaseTableHealth> => {
      try {
        const queryPromise = supabaseAdmin
          .from(table)
          .select('*', { count: 'exact', head: true });
        const timeoutPromise = new Promise<{ count: null; error: { message: string } }>((resolve) =>
          setTimeout(() => resolve({ count: null, error: { message: 'Supabase host unreachable (timeout)' } }), 3000)
        );
        const { count, error } = (await Promise.race([queryPromise, timeoutPromise])) as any;
        if (error) {
          return {
            table,
            ready: false,
            rowCount: null,
            error: error.message,
          };
        }
        return {
          table,
          ready: true,
          rowCount: typeof count === 'number' ? count : 0,
        };
      } catch (err: any) {
        return {
          table,
          ready: false,
          rowCount: null,
          error: err?.message || 'Query failed',
        };
      }
    })
  );

  return {
    tablesReady: results.every((r) => r.ready),
    tableHealth: results,
  };
}
