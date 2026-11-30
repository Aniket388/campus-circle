import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { validateNietEmail, validateOtpCode, validatePasswordStrength } from './logic';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = (): boolean => {
  if (!supabaseUrl || !supabaseAnonKey) return false;
  if (supabaseUrl.includes('your-project-id') || supabaseAnonKey.includes('your-anon-public-key')) {
    return false;
  }
  try {
    const url = new URL(supabaseUrl);
    return Boolean(url.protocol && url.host);
  } catch {
    return false;
  }
};

export const supabase: SupabaseClient | null = isSupabaseConfigured()
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export interface SupabaseHealthCheck {
  isConfigured: boolean;
  connected: boolean;
  authActive: boolean;
  url?: string;
  message: string;
  error?: string;
}

async function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Checks connectivity to the configured Supabase instance (PostgreSQL + Auth).
 */
export async function checkSupabaseConnection(): Promise<SupabaseHealthCheck> {
  if (!isSupabaseConfigured() || !supabase) {
    return {
      isConfigured: false,
      connected: false,
      authActive: false,
      message:
        'Supabase project credentials are not set yet. Running on schema-matched local preview engine until VITE_SUPABASE_URL & keys are configured.',
    };
  }

  try {
    const [{ error }, sessionRes] = await withTimeout(
      Promise.all([
        supabase.from('public_profiles').select('alias', { count: 'exact', head: true }),
        supabase.auth.getSession(),
      ]),
      5000,
      'Supabase connection check timed out'
    );
    const authActive = Boolean(sessionRes.data?.session?.access_token);

    if (error && error.code !== 'PGRST116') {
      if (error.message?.includes('does not exist') || error.code === '42P01') {
        return {
          isConfigured: true,
          connected: true,
          authActive,
          url: supabaseUrl,
          message:
            'Connected to Supabase project. Run the V2 SQL migration in Supabase SQL Editor to create & update all tables.',
        };
      }
      return {
        isConfigured: true,
        connected: false,
        authActive,
        url: supabaseUrl,
        message: 'Supabase responded with an error: ' + error.message,
        error: error.message,
      };
    }

    return {
      isConfigured: true,
      connected: true,
      authActive,
      url: supabaseUrl,
      message: 'Connected to live Supabase PostgreSQL database & Supabase Auth Email OTP.',
    };
  } catch (err: any) {
    return {
      isConfigured: true,
      connected: false,
      authActive: false,
      url: supabaseUrl,
      message: 'Supabase connection check failed: ' + (err.message || 'Network error'),
      error: err.message,
    };
  }
}

/**
 * Returns the live Supabase Auth JWT access token if a student is signed in via Supabase.
 */
export async function getSupabaseSessionToken(): Promise<string | null> {
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token || null;
  } catch {
    return null;
  }
}

/**
 * Signs out of Supabase Auth if configured.
 */
export async function signOutSupabase(): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.auth.signOut();
  } catch {
    // ignore signout error
  }
}

/**
 * Sends a 6-digit Email OTP code via Supabase Auth strictly for verified @niet.co.in addresses.
 */
export async function sendSupabaseOtp(email: string) {
  const validation = validateNietEmail(email);
  if (!validation.valid || !validation.normalizedEmail) {
    throw new Error(validation.error || 'Must be a valid @niet.co.in college email');
  }

  if (!supabase) {
    throw new Error('Supabase Auth client is not configured.');
  }

  const { data, error } = await withTimeout(
    supabase.auth.signInWithOtp({
      email: validation.normalizedEmail,
      options: {
        shouldCreateUser: true,
      },
    }),
    5000,
    'Supabase Auth OTP request timed out'
  );

  if (error) {
    throw error;
  }

  return data;
}

/**
 * Verifies a 6-digit Email OTP code with Supabase Auth and returns the active session.
 */
export async function verifySupabaseOtp(email: string, token: string) {
  const emailCheck = validateNietEmail(email);
  if (!emailCheck.valid || !emailCheck.normalizedEmail) {
    throw new Error(emailCheck.error || 'Invalid @niet.co.in email');
  }

  const otpCheck = validateOtpCode(token);
  if (!otpCheck.valid || !otpCheck.cleanCode) {
    throw new Error(otpCheck.error || 'Invalid 6-digit code');
  }

  if (!supabase) {
    throw new Error('Supabase Auth client is not configured.');
  }

  const { data, error } = await withTimeout(
    supabase.auth.verifyOtp({
      email: emailCheck.normalizedEmail,
      token: otpCheck.cleanCode,
      type: 'email',
    }),
    5000,
    'Supabase Auth OTP verification timed out'
  );

  if (error) {
    throw error;
  }

  return data;
}

/**
 * Sets or updates the password on the currently authenticated Supabase Auth user
 * so the student can sign in with email + password in future sessions without needing OTP each time.
 */
export async function setSupabasePassword(password: string) {
  const pwCheck = validatePasswordStrength(password);
  if (!pwCheck.valid) {
    throw new Error(pwCheck.error || 'Password does not meet security requirements.');
  }

  if (!supabase) {
    throw new Error('Supabase Auth client is not configured.');
  }

  const { data, error } = await withTimeout(
    supabase.auth.updateUser({ password }),
    5000,
    'Supabase password update timed out'
  );

  if (error) {
    throw error;
  }

  return data;
}

/**
 * Signs in an existing verified @niet.co.in student using their email and password via Supabase Auth.
 */
export async function signInSupabaseWithPassword(email: string, password: string) {
  const emailCheck = validateNietEmail(email);
  if (!emailCheck.valid || !emailCheck.normalizedEmail) {
    throw new Error(emailCheck.error || 'Must be a valid @niet.co.in college email');
  }

  if (!password) {
    throw new Error('Password is required.');
  }

  if (!supabase) {
    throw new Error('Supabase Auth client is not configured.');
  }

  const { data, error } = await withTimeout(
    supabase.auth.signInWithPassword({
      email: emailCheck.normalizedEmail,
      password,
    }),
    5000,
    'Supabase password sign-in timed out'
  );

  if (error) {
    throw error;
  }

  return data;
}

