// ============================================================================
// LvnChat Studio - Web Audio Synthesizer & Soundboard
// ============================================================================

import type { PlatformSkinType, SoundEffectType } from "../types/chat";

export type { SoundEffectType };

let sharedAudioCtx: AudioContext | null = null;

export function getAudioContext(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx) sharedAudioCtx = new AudioCtx();
    if (sharedAudioCtx.state === "suspended") {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export const SOUND_EFFECT_META: Record<
  SoundEffectType,
  { label: string; emoji: string }
> = {
  none: { label: "No SFX", emoji: "🔇" },
  incoming: { label: "WhatsApp Incoming", emoji: "💬" },
  outgoing: { label: "WhatsApp Outgoing", emoji: "📤" },
  system: { label: "System Tick", emoji: "⚙️" },
  "imessage-send": { label: "iMessage Swoosh", emoji: "🍎" },
  "imessage-receive": { label: "iMessage Note Chime", emoji: "🔔" },
  "instagram-pop": { label: "Instagram DM Pop", emoji: "📸" },
  "discord-ping": { label: "Discord Ping", emoji: "🎮" },
  "vine-boom": { label: "Vine Boom Impact", emoji: "💥" },
  "dramatic-heartbeat": { label: "Dramatic Heartbeat", emoji: "💓" },
  "record-scratch": { label: "Record Scratch", emoji: "💿" },
  "cash-alert": { label: "Bank Credit/Debit Alert", emoji: "💳" },
  "low-battery-tone": { label: "Low Battery Warning", emoji: "🪫" },
  "ringtone-pulse": { label: "Incoming Call Ring", emoji: "📞" },
};

export function platformMessageSound(
  platform: PlatformSkinType,
  kind: "incoming" | "outgoing" | "system",
): SoundEffectType {
  if (kind === "system") return kind;
  if (platform === "imessage") {
    return kind === "outgoing" ? "imessage-send" : "imessage-receive";
  }
  if (platform === "instagram") return "instagram-pop";
  if (platform === "discord") return "discord-ping";
  return kind;
}

export function playPlatformMessageSound(
  platform: PlatformSkinType,
  kind: "incoming" | "outgoing" | "system",
  volume = 1.0,
): void {
  playSoundEffect(platformMessageSound(platform, kind), volume);
}

export function playSoundEffect(
  kind: SoundEffectType = "incoming",
  volume = 1.0,
): void {
  if (kind === "none") return;
  const ctx = getAudioContext();
  if (ctx) scheduleSoundEffect(ctx, kind, ctx.currentTime, volume);
}

export function scheduleSoundEffect(
  ctx: BaseAudioContext,
  kind: SoundEffectType,
  now: number,
  volume = 1.0,
): void {
  if (kind === "none") return;
  if (kind === "outgoing") {
    // WhatsApp Outgoing Pop
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(580, now);
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.045);
    gain.gain.setValueAtTime(0.045 * volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  } else if (kind === "system") {
    // System Click / Soft Tone
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(510, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.055);
    gain.gain.setValueAtTime(0.03 * volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  } else if (kind === "imessage-send") {
    // Apple iMessage Swoosh
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(310, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.09);
    gain.gain.setValueAtTime(0.055 * volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  } else if (kind === "imessage-receive") {
    // Apple iMessage Tri-tone / Note Chime
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc1.type = "sine";
    osc2.type = "sine";
    osc1.frequency.setValueAtTime(1046.5, now); // C6
    osc2.frequency.setValueAtTime(1318.5, now + 0.055); // E6
    gain.gain.setValueAtTime(0.065 * volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.12);
    osc2.start(now + 0.055);
    osc2.stop(now + 0.25);
  } else if (kind === "instagram-pop") {
    // Crisp Modern Instagram DM Pop
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.04);
    gain.gain.setValueAtTime(0.05 * volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  } else if (kind === "discord-ping") {
    // Authentic Discord Two-Tone Ping
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc1.type = "sine";
    osc2.type = "sine";
    osc1.frequency.setValueAtTime(880, now); // A5
    osc2.frequency.setValueAtTime(1174.66, now + 0.065); // D6
    gain.gain.setValueAtTime(0.065 * volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.075);
    osc2.start(now + 0.065);
    osc2.stop(now + 0.23);
  } else if (kind === "vine-boom") {
    // Iconic Sub-bass Vine Boom Impact
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.45);
    gain.gain.setValueAtTime(0.42 * volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.54);
  } else if (kind === "dramatic-heartbeat") {
    // Low Double Heartbeat Thump (Lub-Dub)
    [0, 0.16].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(idx === 0 ? 78 : 68, now + offset);
      osc.frequency.exponentialRampToValueAtTime(38, now + offset + 0.13);
      gain.gain.setValueAtTime(0.26 * volume, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.15);
    });
  } else if (kind === "record-scratch") {
    // Sawtooth pitch-bend scratch
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.linearRampToValueAtTime(140, now + 0.08);
    osc.frequency.linearRampToValueAtTime(880, now + 0.16);
    osc.frequency.linearRampToValueAtTime(110, now + 0.25);
    gain.gain.setValueAtTime(0.11 * volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.27);
  } else if (kind === "cash-alert") {
    // Crisp Bank Alert Double Chime
    [0, 0.08].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(idx === 0 ? 1318.5 : 1760, now + offset);
      gain.gain.setValueAtTime(0.09 * volume, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.25);
    });
  } else if (kind === "low-battery-tone") {
    // iOS 3-Note Descending Low Battery Chime
    [987.77, 880, 783.99].forEach((freq, idx) => {
      const offset = idx * 0.09;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + offset);
      gain.gain.setValueAtTime(0.08 * volume, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.15);
    });
  } else if (kind === "ringtone-pulse") {
    // Classic WhatsApp Incoming Call Marimba Chord Pulse
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      const offset = idx * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + offset);
      gain.gain.setValueAtTime(0.08 * volume, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.23);
    });
  } else {
    // WhatsApp Incoming Pop (Default)
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(690, now);
    osc.frequency.exponentialRampToValueAtTime(990, now + 0.055);
    gain.gain.setValueAtTime(0.055 * volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }
}
