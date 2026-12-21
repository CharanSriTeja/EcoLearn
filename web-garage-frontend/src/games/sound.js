/**
 * Zero-dependency Web Audio API celebration sound effects.
 * Lazily opens/resumes AudioContext only inside post-gesture playback calls,
 * keeps volume subtle, never autoplays on page load, and safely no-ops if unsupported.
 */

export const SOUND_MUTE_STORAGE_KEY = 'ecolearn_sound_muted';

let sharedAudioContext = null;

export function getSoundMuted() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return window.localStorage.getItem(SOUND_MUTE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setSoundMuted(muted) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return Boolean(muted);
    window.localStorage.setItem(SOUND_MUTE_STORAGE_KEY, muted ? 'true' : 'false');
    return Boolean(muted);
  } catch {
    return Boolean(muted);
  }
}

function getAudioContext() {
  try {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (typeof AudioCtx !== 'function') return null;
    if (!sharedAudioContext) {
      sharedAudioContext = new AudioCtx();
    }
    if (sharedAudioContext.state === 'suspended' && typeof sharedAudioContext.resume === 'function') {
      sharedAudioContext.resume().catch(() => {});
    }
    return sharedAudioContext;
  } catch {
    return null;
  }
}

function playTone({ frequency = 523.25, durationMs = 180, delayMs = 0, type = 'sine', peakGain = 0.06 } = {}) {
  if (getSoundMuted()) return false;
  const ctx = getAudioContext();
  if (!ctx) return false;
  try {
    const startAt = ctx.currentTime + delayMs / 1000;
    const stopAt = startAt + durationMs / 1000;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, startAt);

    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(peakGain, startAt + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, stopAt);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startAt);
    osc.stop(stopAt + 0.01);
    return true;
  } catch {
    return false;
  }
}

const STAR_FREQUENCIES = [523.25, 659.25, 783.99]; // C5, E5, G5

export function playStarChime(starIndex = 0) {
  const safeIdx = Math.max(0, Math.min(STAR_FREQUENCIES.length - 1, starIndex));
  return playTone({
    frequency: STAR_FREQUENCIES[safeIdx],
    durationMs: 210,
    delayMs: safeIdx * 170,
    type: 'triangle',
    peakGain: 0.06,
  });
}

export function playLevelUpFanfare(delayOffsetMs = 460) {
  const notes = [659.25, 783.99, 1046.5]; // E5, G5, C6
  let played = false;
  notes.forEach((freq, idx) => {
    const ok = playTone({
      frequency: freq,
      durationMs: 220,
      delayMs: delayOffsetMs + idx * 120,
      type: 'sine',
      peakGain: 0.055,
    });
    if (ok) played = true;
  });
  return played;
}

export function playWinJingle(stars = 1, { unlockedNext = false } = {}) {
  if (getSoundMuted()) return false;
  const count = Math.max(1, Math.min(3, stars));
  let played = false;
  for (let i = 0; i < count; i += 1) {
    if (playStarChime(i)) played = true;
  }
  if (unlockedNext) {
    if (playLevelUpFanfare(count * 170 + 80)) played = true;
  }
  return played;
}

export function playSoftRetryTone() {
  if (getSoundMuted()) return false;
  const first = playTone({ frequency: 392.0, durationMs: 190, delayMs: 0, type: 'sine', peakGain: 0.04 });
  const second = playTone({ frequency: 329.63, durationMs: 240, delayMs: 140, type: 'sine', peakGain: 0.035 });
  return first || second;
}

export function triggerStarHaptic(stars = 0) {
  try {
    if (getSoundMuted() || stars <= 0) return false;
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
    const pulse = Array.from({ length: Math.min(3, stars) }, () => 25);
    return navigator.vibrate(pulse);
  } catch {
    return false;
  }
}
