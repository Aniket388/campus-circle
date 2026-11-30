export type SoundProfile = 'tap' | 'primary' | 'upvote' | 'downvote' | 'toggle' | 'swipe';

const SOUND_STORAGE_KEY = 'campus_circle_sound_enabled';

let audioCtx: AudioContext | null = null;
let cachedEnabled: boolean | null = null;

export interface ButtonSoundContext {
  dataSound?: string | null;
  className?: string;
  role?: string | null;
  ariaPressed?: string | null;
  type?: string | null;
}

/**
 * Pure helper that picks the most appropriate tactile sound profile for a control.
 */
export function resolveButtonSoundProfile(ctx: ButtonSoundContext): SoundProfile {
  const explicit = ctx.dataSound?.toLowerCase();
  if (
    explicit === 'tap' ||
    explicit === 'primary' ||
    explicit === 'upvote' ||
    explicit === 'downvote' ||
    explicit === 'toggle' ||
    explicit === 'swipe'
  ) {
    return explicit;
  }

  const cls = ctx.className || '';
  if (cls.includes('button--primary') || cls.includes('neu-btn-accent') || ctx.type === 'submit') {
    return 'primary';
  }
  if (ctx.role === 'tab' || ctx.role === 'switch' || ctx.ariaPressed === 'true' || ctx.ariaPressed === 'false') {
    return 'toggle';
  }
  return 'tap';
}

export function isSoundEnabled(): boolean {
  if (cachedEnabled !== null) return cachedEnabled;
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(SOUND_STORAGE_KEY);
    cachedEnabled = raw === null ? true : raw !== 'false';
    return cachedEnabled;
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  cachedEnabled = enabled;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SOUND_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage write failures in restricted environments
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/**
 * Synthesizes subtle, tactile Neumorphic soft-UI sound effects via Web Audio API.
 * Uses short envelopes (< 90ms) and gentle volumes so feedback feels refined, never jarring.
 */
export function playSoundEffect(profile: SoundProfile = 'tap', force = false): void {
  if (!force && !isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;

    if (profile === 'tap') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.032);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.036);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.04);
      return;
    }

    if (profile === 'primary') {
      // Soft tactile double-harmonic thock
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc1.type = 'triangle';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(420, now);
      osc1.frequency.exponentialRampToValueAtTime(540, now + 0.045);
      osc2.frequency.setValueAtTime(630, now);
      osc2.frequency.exponentialRampToValueAtTime(760, now + 0.05);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.065, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.068);
      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);
      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.072);
      osc2.stop(now + 0.072);
      return;
    }

    if (profile === 'upvote') {
      // Gentle rising two-note pop
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(500, now);
      osc.frequency.exponentialRampToValueAtTime(780, now + 0.062);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.065, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.078);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.082);
      return;
    }

    if (profile === 'downvote') {
      // Gentle muted descending soft thud
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(360, now);
      osc.frequency.exponentialRampToValueAtTime(210, now + 0.05);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.06);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.065);
      return;
    }

    if (profile === 'toggle') {
      // Crisp micro-switch click
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.028);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.032);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.036);
      return;
    }

    if (profile === 'swipe') {
      // Subtle airy whoosh-pop for swipe actions
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.065);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.05, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.075);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.08);
    }
  } catch {
    // Gracefully ignore audio synthesis errors in restricted environments
  }
}

/**
 * Installs a lightweight delegated listener on document so every button / tab / switch
 * press across the entire interface gets immediate tactile audio feedback.
 */
export function attachGlobalButtonSoundEffects(): () => void {
  if (typeof document === 'undefined') return () => {};

  const triggerForTarget = (target: EventTarget | null) => {
    if (!(target instanceof Element)) return;
    const interactive = target.closest('button, [role="button"], [role="tab"], [role="switch"]');
    if (!interactive) return;
    if (interactive.hasAttribute('disabled') || interactive.getAttribute('aria-disabled') === 'true') {
      return;
    }
    if (interactive.getAttribute('data-sound') === 'none') return;

    const profile = resolveButtonSoundProfile({
      dataSound: interactive.getAttribute('data-sound'),
      className: typeof interactive.className === 'string' ? interactive.className : '',
      role: interactive.getAttribute('role'),
      ariaPressed: interactive.getAttribute('aria-pressed'),
      type: interactive.getAttribute('type'),
    });
    playSoundEffect(profile);
  };

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    triggerForTarget(e.target);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat) return;
    if (e.key === 'Enter' || e.key === ' ') {
      triggerForTarget(e.target);
    }
  };

  document.addEventListener('pointerdown', onPointerDown, { passive: true, capture: true });
  document.addEventListener('keydown', onKeyDown, { passive: true, capture: true });

  return () => {
    document.removeEventListener('pointerdown', onPointerDown, { capture: true });
    document.removeEventListener('keydown', onKeyDown, { capture: true });
  };
}
