/**
 * Core pure business logic for Campus Circle
 * Decoupled from UI and database for testability and security
 */

export interface EmailValidationResult {
  valid: boolean;
  normalizedEmail?: string;
  error?: string;
}

/**
 * Validates and normalizes college email addresses.
 * Exclusively permits the authorized NIET college domain: @niet.co.in
 */
export function validateNietEmail(rawEmail: unknown): EmailValidationResult {
  if (typeof rawEmail !== 'string') {
    return { valid: false, error: 'Email must be a valid text string' };
  }

  const trimmed = rawEmail.trim().toLowerCase();

  if (!trimmed) {
    return { valid: false, error: 'Email address is required' };
  }

  // RFC compliant username check with exact @niet.co.in host
  const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@([a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/;
  if (!emailRegex.test(trimmed)) {
    return { valid: false, error: 'Invalid email address format' };
  }

  const parts = trimmed.split('@');
  if (parts.length !== 2) {
    return { valid: false, error: 'Malformed email address' };
  }

  const domain = parts[1];
  if (domain !== 'niet.co.in') {
    return {
      valid: false,
      error: 'Registration is restricted to authorized @niet.co.in college email addresses',
    };
  }

  return { valid: true, normalizedEmail: trimmed };
}

/**
 * Aesthetic prefixes for generating anonymous student aliases.
 * Preserves student privacy while giving a friendly, recognizable community persona.
 */
export const ALIAS_PREFIXES = [
  'Orbit',
  'Pixel',
  'Nova',
  'Zenith',
  'Pulse',
  'Echo',
  'Atlas',
  'Aero',
  'Vortex',
  'Cypher',
  'Krypton',
  'Solstice',
  'Prism',
  'Apex',
  'Quantum',
  'Cosmo',
  'Hyperion',
  'Spectra',
  'Nebula',
  'Vesper',
  'Lyra',
  'Orion',
  'Titan',
  'Helios',
] as const;

/**
 * Generates a unique, aesthetic anonymous student alias (e.g. Orbit-482, Nova-294).
 */
export function generateAnonymousAlias(existingAliases: string[] = []): string {
  const existingSet = new Set(existingAliases.map((a) => a.toLowerCase()));
  
  for (let attempt = 0; attempt < 50; attempt++) {
    const prefixIndex = Math.floor(Math.random() * ALIAS_PREFIXES.length);
    const prefix = ALIAS_PREFIXES[prefixIndex];
    // 3-digit randomized integer between 100 and 999
    const suffix = Math.floor(100 + Math.random() * 900);
    const candidate = `${prefix}-${suffix}`;

    if (!existingSet.has(candidate.toLowerCase())) {
      return candidate;
    }
  }

  // Fallback with timestamp suffix in the rare event of prefix saturation
  const prefix = ALIAS_PREFIXES[0];
  return `${prefix}-${Date.now().toString().slice(-4)}`;
}

/**
 * Access policy evaluator for student groups (rooms).
 */
export function canAccessRoomContent(params: {
  joinPolicy: 'open' | 'request' | 'invite';
  membershipStatus?: 'active' | 'pending' | 'rejected' | null;
  userRole?: 'owner' | 'moderator' | 'member' | null;
  isAdmin?: boolean;
}): { canViewContent: boolean; canPost: boolean; canRequestJoin: boolean } {
  const { joinPolicy, membershipStatus, userRole, isAdmin } = params;

  if (isAdmin || userRole === 'owner' || userRole === 'moderator' || membershipStatus === 'active') {
    return { canViewContent: true, canPost: true, canRequestJoin: false };
  }

  if (joinPolicy === 'open') {
    return { canViewContent: true, canPost: true, canRequestJoin: false };
  }

  if (joinPolicy === 'request') {
    const isPending = membershipStatus === 'pending';
    return { canViewContent: false, canPost: false, canRequestJoin: !isPending };
  }

  // Invite-only
  return { canViewContent: false, canPost: false, canRequestJoin: false };
}

/**
 * Personal chat messaging permission validator.
 * Enforces mutual consent: messages can ONLY be exchanged when a request has been accepted.
 */
export function canExchangeDirectMessages(params: {
  requestStatus: 'pending' | 'accepted' | 'rejected' | 'blocked' | null;
  isBlocked: boolean;
  recipientAllowsDms: boolean;
}): { allowed: boolean; reason?: string } {
  const { requestStatus, isBlocked, recipientAllowsDms } = params;

  if (isBlocked) {
    return { allowed: false, reason: 'Communication is blocked between these accounts' };
  }

  if (!recipientAllowsDms) {
    return { allowed: false, reason: 'This student has disabled direct messaging requests' };
  }

  if (requestStatus !== 'accepted') {
    if (requestStatus === 'pending') {
      return { allowed: false, reason: 'Chat request is awaiting acceptance by recipient' };
    }
    if (requestStatus === 'rejected') {
      return { allowed: false, reason: 'Chat request was declined' };
    }
    return { allowed: false, reason: 'A chat request must be accepted before messages can be sent' };
  }

  return { allowed: true };
}

/**
 * Content projection filter enforcing anonymous identity rules.
 * CRITICAL RULE: Gender is visible on detailed profile view ONLY.
 * Gender must NEVER appear on feed cards, comment items, room member lists,
 * or chat headers.
 * Real email must NEVER be revealed to other students.
 */
export function filterProfileForContext<T extends {
  id?: string;
  user_id?: string;
  alias: string;
  gender?: string | null;
  avatar_seed?: string;
  created_at?: string;
  email?: string;
}>(
  profile: T,
  context: 'feed_author' | 'comment_author' | 'chat_header' | 'profile_detail',
  isSelf: boolean = false
): Partial<T> {
  const base: any = {
    alias: profile.alias,
    avatar_seed: profile.avatar_seed || profile.alias,
    created_at: profile.created_at,
  };

  // Only expose gender in profile_detail view
  if (context === 'profile_detail') {
    base.gender = profile.gender || 'Not disclosed';
  }

  // Only expose private email if requesting user is viewing their own profile
  if (isSelf && profile.email) {
    base.email = profile.email;
  }

  return base;
}

/**
 * Computes time-decay trending score for feeds and rooms.
 * Uses logarithmic vote weighting with time decay to prioritize fresh, active discussions.
 */
export function calculateTrendingScore(params: {
  upvotes: number;
  downvotes?: number;
  commentCount: number;
  createdAt: string | number | Date;
}): number {
  const { upvotes, downvotes = 0, commentCount, createdAt } = params;
  const netScore = Math.max(0, upvotes - downvotes * 0.5) + commentCount * 1.5;
  
  const createdTime = new Date(createdAt).getTime();
  const now = Date.now();
  const hoursSince = Math.max(0.1, (now - createdTime) / (1000 * 60 * 60));

  // Gravity factor 1.5
  return (netScore + 1) / Math.pow(hoursSince + 2, 1.5);
}

/**
 * Validates poll input for PostComposer and backend API.
 * Enforces question length, between 2 and 6 valid options, and uniqueness.
 */
export interface PollValidationResult {
  valid: boolean;
  error?: string;
  cleanQuestion?: string;
  cleanOptions?: string[];
}

export function validatePollInput(rawQuestion: unknown, rawOptions: unknown): PollValidationResult {
  if (typeof rawQuestion !== 'string' || !rawQuestion.trim()) {
    return { valid: false, error: 'Poll question is required' };
  }

  const cleanQuestion = rawQuestion.trim();
  if (cleanQuestion.length < 3) {
    return { valid: false, error: 'Poll question must be at least 3 characters long' };
  }
  if (cleanQuestion.length > 200) {
    return { valid: false, error: 'Poll question cannot exceed 200 characters' };
  }

  if (!Array.isArray(rawOptions)) {
    return { valid: false, error: 'Poll options must be an array' };
  }

  const cleanOptions: string[] = [];
  const seen = new Set<string>();

  for (const opt of rawOptions) {
    if (typeof opt !== 'string') continue;
    const trimmed = opt.trim();
    if (!trimmed) continue;
    if (trimmed.length > 100) {
      return { valid: false, error: `Option "${trimmed.slice(0, 20)}..." exceeds 100 characters` };
    }
    const lower = trimmed.toLowerCase();
    if (seen.has(lower)) {
      return { valid: false, error: `Duplicate poll option: "${trimmed}"` };
    }
    seen.add(lower);
    cleanOptions.push(trimmed);
  }

  if (cleanOptions.length < 2) {
    return { valid: false, error: 'A poll must have at least 2 distinct non-empty options' };
  }

  if (cleanOptions.length > 6) {
    return { valid: false, error: 'A poll cannot have more than 6 options' };
  }

  return {
    valid: true,
    cleanQuestion,
    cleanOptions,
  };
}

/**
 * Calculates poll percentages with integer rounding and 0-vote safety.
 */
export interface CalculatedPollOption {
  id: string;
  text: string;
  votes: number;
  percentage: number;
}

export function calculatePollBreakdown(
  options: { id: string; text: string; votes: number }[]
): {
  options: CalculatedPollOption[];
  totalVotes: number;
} {
  const totalVotes = options.reduce((sum, opt) => sum + Math.max(0, opt.votes || 0), 0);

  const calculated = options.map((opt) => {
    const votes = Math.max(0, opt.votes || 0);
    const percentage = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
    return {
      id: opt.id,
      text: opt.text,
      votes,
      percentage,
    };
  });

  return {
    options: calculated,
    totalVotes,
  };
}

/**
 * Pure state updater for applying or switching a user's poll vote.
 */
export function applyPollVote(
  options: { id: string; text: string; votes: number }[],
  newOptionId: string,
  previousOptionId?: string | null
): { options: { id: string; text: string; votes: number }[]; userVotedOptionId: string } {
  const updatedOptions = options.map((opt) => {
    let votes = opt.votes;
    if (previousOptionId && opt.id === previousOptionId) {
      votes = Math.max(0, votes - 1);
    }
    if (opt.id === newOptionId) {
      votes = votes + 1;
    }
    return { ...opt, votes };
  });

  return {
    options: updatedOptions,
    userVotedOptionId: newOptionId,
  };
}

/**
 * Compulsory gender options required during student onboarding and profile setup.
 * 'Prefer not to say' or empty values are strictly rejected.
 */
export const COMPULSORY_GENDERS = ['Male', 'Female', 'Non-binary'] as const;
export type CompulsoryGender = (typeof COMPULSORY_GENDERS)[number];

export interface GenderValidationResult {
  valid: boolean;
  gender?: CompulsoryGender;
  normalizedGender?: CompulsoryGender;
  error?: string;
}

export function validateMandatoryGender(rawGender: unknown): GenderValidationResult {
  if (typeof rawGender !== 'string' || !rawGender.trim()) {
    return {
      valid: false,
      error: 'Selecting your gender is compulsory to complete campus verification.',
    };
  }

  const trimmed = rawGender.trim() as CompulsoryGender;
  if (!COMPULSORY_GENDERS.includes(trimmed)) {
    return {
      valid: false,
      error: 'Selecting your gender (Male, Female, or Non-binary) is compulsory to complete campus verification.',
    };
  }

  return { valid: true, gender: trimmed, normalizedGender: trimmed };
}

/**
 * Masks a student's @niet.co.in email for privacy-hardened display.
 */
export function maskEmailForDisplay(email: unknown): string {
  if (typeof email !== 'string' || !email.includes('@')) return '••••••@niet.co.in';
  const [local, domain] = email.trim().split('@');
  if (local.length <= 2) {
    return `${local[0] || '•'}••••@${domain}`;
  }
  const head = local.slice(0, 2);
  const tail = local.slice(-1);
  return `${head}•••••${tail}@${domain}`;
}

/**
 * Forbidden internal database foreign keys that must NEVER be leaked in public/peer API responses.
 */
const FORBIDDEN_INTERNAL_ID_KEYS = new Set([
  'password_hash',
  'verification_token',
  'user_id',
  'author_id',
  'owner_id',
  'recipient_id',
  'actor_id',
  'reporter_id',
  'reviewed_by',
  'participant_1',
  'participant_2',
  'partner_id',
  'blocker_id',
  'blocked_id',
]);

/**
 * Recursively strips all internal user IDs, foreign keys, and peer email addresses
 * from API payloads so no student's database ID or identity can ever be leaked.
 */
export function sanitizeZeroIdLeak<T>(payload: T, currentUserId?: string | null): T {
  if (payload === null || payload === undefined || typeof payload !== 'object') {
    return payload;
  }

  if (Array.isArray(payload)) {
    return payload.map((item) => sanitizeZeroIdLeak(item, currentUserId)) as unknown as T;
  }

  const record = payload as Record<string, any>;
  const cleaned: Record<string, any> = {};

  for (const [key, value] of Object.entries(record)) {
    if (FORBIDDEN_INTERNAL_ID_KEYS.has(key)) {
      continue;
    }

    if (key === 'sender_id') {
      const isSelf = Boolean(currentUserId && value === currentUserId);
      cleaned.is_self = isSelf;
      cleaned.sender_id = isSelf ? 'self' : 'anonymous_peer';
      continue;
    }

    // Never allow a peer's raw usr_ ID to leak inside a nested `partner` or `author` object
    if (key === 'id' && typeof value === 'string' && value.startsWith('usr_')) {
      if (currentUserId && value === currentUserId) {
        cleaned[key] = value;
      } else {
        continue;
      }
    } else if (typeof value === 'object' && value !== null) {
      cleaned[key] = sanitizeZeroIdLeak(value, currentUserId);
    } else {
      cleaned[key] = value;
    }
  }

  return cleaned as T;
}

/**
 * NIET Student Profile Builder domain constants & validators
 */
export const AVATAR_STYLES = ['blue', 'pink'] as const;
export type ValidAvatarStyle = (typeof AVATAR_STYLES)[number];

export const NIET_BRANCHES = [
  'CSE',
  'CSE-AIML',
  'CSE-DS',
  'IT',
  'ECE',
  'ME',
  'Civil',
  'Biotech',
  'MBA / MCA',
] as const;

export const ACADEMIC_YEARS = [
  '1st Year',
  '2nd Year',
  '3rd Year',
  '4th Year',
  'PG / Alumni',
] as const;

export const CAMPUS_STATUSES = [
  'Campus Hostel',
  'Greater Noida PG / Flat',
  'Day Scholar',
] as const;

export const CURATED_SKILLS = [
  'DSA',
  'Web Dev',
  'AI / ML',
  'Robotics',
  'UI / UX',
  'SIH Hackathons',
  'Cloud & DevOps',
  'Cybersecurity',
  'GATE Prep',
  'Competitive Coding',
  'Gaming',
  'Photography',
  'Music & Arts',
] as const;

export const CURATED_CLUBS = [
  'NIET Coding Club',
  'E-Cell NIET',
  'IEEE Student Branch',
  'Robotics Society',
  'GDG / Tech Guild',
  'Photography & Media',
  'Music & Cultural Club',
  'Sports Committee',
] as const;

export interface OtpValidationResult {
  valid: boolean;
  cleanCode?: string;
  error?: string;
}

/**
 * Strictly validates a 6-digit numeric OTP verification code.
 */
export function validateOtpCode(rawCode: unknown): OtpValidationResult {
  if (typeof rawCode !== 'string') {
    return { valid: false, error: 'Please enter the 6-digit verification code' };
  }
  const digits = rawCode.trim();
  if (!/^\d{6}$/.test(digits)) {
    return { valid: false, error: 'Verification code must be exactly 6 numeric digits' };
  }
  return { valid: true, cleanCode: digits };
}

export interface ProfileBuilderValidationResult {
  valid: boolean;
  error?: string;
  cleaned?: {
    alias: string;
    gender: CompulsoryGender;
    avatar_seed: string;
    avatar_style: ValidAvatarStyle;
    branch: string;
    academic_year: string;
    campus_status: string;
    skills_interests: string[];
    clubs: string[];
    bio: string;
  };
}

function sanitizeTagArray(raw: unknown, maxCount: number, maxLen: number): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().replace(/\s+/g, ' ').slice(0, maxLen);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
    if (result.length >= maxCount) break;
  }
  return result;
}

/**
 * Validates and normalizes all NIET Student Profile Builder fields.
 */
export function validateProfileBuilderInput(input: {
  alias?: unknown;
  gender?: unknown;
  avatar_seed?: unknown;
  avatar_style?: unknown;
  branch?: unknown;
  academic_year?: unknown;
  campus_status?: unknown;
  skills_interests?: unknown;
  clubs?: unknown;
  bio?: unknown;
}): ProfileBuilderValidationResult {
  const genderCheck = validateMandatoryGender(input.gender);
  if (!genderCheck.valid || !genderCheck.normalizedGender) {
    return {
      valid: false,
      error: genderCheck.error || 'Selecting your gender is compulsory.',
    };
  }

  const rawAlias = typeof input.alias === 'string' ? input.alias.trim() : '';
  if (!rawAlias || rawAlias.length < 3 || rawAlias.length > 28) {
    return { valid: false, error: 'Anonymous alias must be between 3 and 28 characters.' };
  }
  if (!/^[a-zA-Z0-9_-]+$/.test(rawAlias)) {
    return {
      valid: false,
      error: 'Alias may only contain letters, numbers, hyphens, or underscores.',
    };
  }

  const rawStyle = typeof input.avatar_style === 'string' ? input.avatar_style.trim().toLowerCase() : 'blue';
  const avatar_style: ValidAvatarStyle = rawStyle === 'pink' ? 'pink' : 'blue';

  const rawSeed =
    typeof input.avatar_seed === 'string' && input.avatar_seed.trim()
      ? input.avatar_seed.trim().slice(0, 32)
      : rawAlias;

  const branch = typeof input.branch === 'string' ? input.branch.trim() : '';
  if (branch && !(NIET_BRANCHES as readonly string[]).includes(branch)) {
    return { valid: false, error: 'Please select a valid NIET academic branch.' };
  }

  const academic_year = typeof input.academic_year === 'string' ? input.academic_year.trim() : '';
  if (academic_year && !(ACADEMIC_YEARS as readonly string[]).includes(academic_year)) {
    return { valid: false, error: 'Please select a valid academic year.' };
  }

  const campus_status = typeof input.campus_status === 'string' ? input.campus_status.trim() : '';
  if (campus_status && !(CAMPUS_STATUSES as readonly string[]).includes(campus_status)) {
    return { valid: false, error: 'Please select a valid campus living status.' };
  }

  if (Array.isArray(input.skills_interests) && input.skills_interests.length > 8) {
    return { valid: false, error: 'You can select up to 8 skills or interests.' };
  }
  if (Array.isArray(input.clubs) && input.clubs.length > 5) {
    return { valid: false, error: 'You can select up to 5 campus clubs.' };
  }

  const skills_interests = sanitizeTagArray(input.skills_interests, 8, 32);
  const clubs = sanitizeTagArray(input.clubs, 5, 40);

  const rawBio = typeof input.bio === 'string' ? input.bio.trim() : '';
  if (rawBio.length > 200) {
    return { valid: false, error: 'Bio cannot exceed 200 characters.' };
  }

  return {
    valid: true,
    cleaned: {
      alias: rawAlias,
      gender: genderCheck.normalizedGender,
      avatar_seed: rawSeed,
      avatar_style,
      branch,
      academic_year,
      campus_status,
      skills_interests,
      clubs,
      bio: rawBio,
    },
  };
}

export interface PasswordValidationResult {
  valid: boolean;
  error?: string;
}

/**
 * Validates account password strength for post-OTP password setup and password updates.
 * Enforces 8–128 characters containing at least one letter and one number.
 */
export function validatePasswordStrength(
  rawPassword: unknown,
  confirmPassword?: unknown
): PasswordValidationResult {
  if (typeof rawPassword !== 'string' || !rawPassword) {
    return { valid: false, error: 'Password is required.' };
  }
  if (rawPassword.length < 8) {
    return { valid: false, error: 'Password must be at least 8 characters long.' };
  }
  if (rawPassword.length > 128) {
    return { valid: false, error: 'Password cannot exceed 128 characters.' };
  }
  if (!/[A-Za-z]/.test(rawPassword)) {
    return { valid: false, error: 'Password must include at least one letter.' };
  }
  if (!/[0-9]/.test(rawPassword)) {
    return { valid: false, error: 'Password must include at least one number.' };
  }
  if (confirmPassword !== undefined && rawPassword !== confirmPassword) {
    return { valid: false, error: 'Passwords do not match.' };
  }
  return { valid: true };
}
