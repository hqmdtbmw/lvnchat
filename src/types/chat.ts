// ============================================================================
// LvnChat Studio - Core Types & Interfaces
// ============================================================================

export type PlatformSkinType =
  | "whatsapp"
  | "imessage"
  | "messenger"
  | "instagram"
  | "discord";

export type EndingType =
  | "none"
  | "left-group"
  | "blocked"
  | "ghosted"
  | "low-battery"
  | "incoming-call"
  | "to-be-continued";

export type AvatarType =
  | "preset-svg"
  | "procedural-logo"
  | "custom-image"
  | "web-svg";

export type VoiceEmotion =
  | "normal"
  | "shouting"
  | "screaming"
  | "sarcastic"
  | "laughing"
  | "crying-panic"
  | "angry-rant"
  | "whispering"
  | "deadpan";

export type VoiceAccent =
  | "nigerian-lagos"
  | "nigerian-pidgin"
  | "nigerian-alhaji"
  | "nigerian-igbo"
  | "nigerian-yoruba"
  | "british"
  | "american"
  | "indian-tech"
  | "neutral";

export type VoiceProvider = "elevenlabs" | "gemini-tts" | "browser-speech";

export type SoundEffectType =
  | "none"
  | "incoming"
  | "outgoing"
  | "system"
  | "imessage-send"
  | "imessage-receive"
  | "instagram-pop"
  | "discord-ping"
  | "vine-boom"
  | "dramatic-heartbeat"
  | "record-scratch"
  | "cash-alert"
  | "low-battery-tone"
  | "ringtone-pulse";

export interface CharacterVoiceProfile {
  provider?: VoiceProvider;
  elevenLabsVoiceId?: string;
  elevenLabsVoiceName?: string;
  geminiVoiceName?: string; // e.g. 'Puck', 'Charon', 'Kore', 'Fenrir', 'Aoede'
  accent: VoiceAccent;
  defaultEmotion: VoiceEmotion;
  stability: number; // 0.0 to 1.0 (lower = more expressive/shouting/screaming)
  similarityBoost: number; // 0.0 to 1.0
  styleExaggeration: number; // 0.0 to 1.0 (higher = stronger sarcasm/Nigerian drama)
  speed: number; // 0.7 to 1.35
  pitchShift: number; // -6 to +6 semitones
}

export interface Participant {
  id: string;
  name: string;
  handle?: string;
  badge?: string;
  color: string;
  avatarType: AvatarType;
  avatarKey?: string; // e.g. 'gtbank', 'zenith', 'tiktok', 'python', 'javascript', 'logos:netflix-icon'
  avatarDataUrl?: string; // base64 or data:image/svg+xml for custom/web-fetched logos
  brandDomain?: string; // e.g. 'gtbank.com', 'paystack.com'
  personality?: string; // Character persona / texting quirk for AI continuity
  voiceProfile?: CharacterVoiceProfile;
  isUserPersona?: boolean; // true if this represents the app user themselves
}

export interface QuotedReply {
  targetId?: string;
  sender?: string;
  senderName: string;
  text: string;
  color?: string;
}

export interface ChatMessage {
  id: string;
  type: "chat" | "system" | "call-alert" | "battery-alert";
  senderId: string;
  senderName: string;
  text: string;
  time: string;
  isMe: boolean; // Computed or explicit based on POV
  color?: string;
  badge?: string;
  mediaType?: "snake-selfie" | "image" | "voice-note";
  mediaUrl?: string;
  privateIdea?: { senderId: string; text: string };
  imageIdea?: string;
  voiceDurationSec?: number;
  voiceAudioUrl?: string; // Base64 audio data URL from ElevenLabs / Gemini TTS
  voiceEmotion?: VoiceEmotion;
  voiceTranscript?: string; // Spoken transcript for voice note
  voiceWaveform?: number[]; // 28 normalized amplitude bars (0.15 - 1.0)
  delayBefore?: number; // Silent thinking pause before starting to type (ms)
  typingDuration?: number; // Explicit override for typing time (ms)
  replyTo?: QuotedReply;
  forwarded?: boolean;
  forwardedFromId?: string;
  reactions?: string[];
  sfx?: SoundEffectType; // Optional viral sound effect triggered when message drops
}

export interface ContinuityMemory {
  sourceFingerprint?: string; // Invalidate inferred state when the transcript or cast is edited.
  sourceMessageCount?: number;
  seriesId?: string;
  storyArcSummary: string;
  canonFacts: string[]; // Key facts, debts, numbers, inside jokes that must never be forgotten
  unresolvedConflicts: string[];
  characterNotes: Record<string, string>; // participantName -> personality & status notes
  previousPartsCount?: number;
}

export interface ChatSession {
  episodeFactUses?: { messageId: string; factId: string; revealed: boolean; sourceText?: string }[];

  generation?: { provider: string; model: string; inputTokens: number; outputTokens: number; repaired: boolean };
  originalPrompt?: string;
  scenarioBrief?: string;
  id: string;
  title: string;
  subtitle?: string;
  wallpaperStyle?: "light" | "dark" | "solid";
  wallpaperStrength?: number;
  wallpaperScale?: number;
  wallpaperColor?: string;
  wallpaperImage?: string;
  wallpaperBrightness?: number;
  platform: PlatformSkinType;
  isGroup: boolean;
  povParticipantId: string; // The person holding the device (messages are 'isMe' = true)
  participants: Participant[];
  messages: ChatMessage[];
  endingType: EndingType;
  endingCallerName?: string;
  partNumber: number;
  parentChatId?: string; // Links sequels (Part 2 -> Part 1)
  inboxCue?: { messageId: string; opened: boolean };
  inboxFolder?: boolean;
  inboxPartId?: string; // Additional private thread inside an inbox part
  branchOrigin?: { chatId: string; count: number };
  partLabel?: string;
  plannedParts?: number;
  continuityMemory?: ContinuityMemory;
  tags?: string[]; // e.g. ['comedy', 'banks', 'adhd', 'tech']
  createdAt: number;
  updatedAt: number;
}

export interface ExportRangeOptions {
  resolution?: 1080 | 2160;
  startIndex: number;
  endIndex: number;
  partLabel?: string; // e.g. "PART 1" or "PART 2"
  hookText?: string; // Optional 3-second scroll-stopping hook banner
  voiceCaptions?: boolean; // Live karaoke captions when voice notes play
  framing?: "full-bleed" | "phone-glass"; // Full screen or floating glass phone bezel
  watermark?: boolean; // Optional subtle "Made with LvnChat" ending tag
  signal?: AbortSignal; // Cancel in-flight video render cleanly
  fps: 30 | 60;
  aspectRatio: "9:16" | "1:1" | "16:9";
  includeAudio: boolean;
  viewMode: "mobile" | "desktop";
  darkMode: boolean;
}

export interface TimingSchedule {
  readPauseMs: number;
  typingPart1Ms: number;
  hesitatePauseMs: number;
  typingPart2Ms: number;
  isMeComposeMs: number;
  voicePlayMs?: number;
}
