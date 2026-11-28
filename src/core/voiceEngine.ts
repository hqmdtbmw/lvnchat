// ============================================================================
// LvnChat Studio - ElevenLabs & Multi-Engine Human Voice Note Studio
// Supports:
//  - ElevenLabs Multilingual v2 / Turbo v2.5 with emotional conditioning
//    (Shouting, Screaming, Sarcastic, Laughing, Crying/Panic, Angry Rant, etc.)
//  - Nigerian & Global Accents (Lagos, Pidgin, Alhaji, Igbo, Yoruba, British, US)
//  - Gemini 2.5 Flash Preview Native Audio TTS (WAV generator fallback)
//  - Persistent Per-Character Voice Registry (remembers each character's voice)
//  - Real 28-bar Acoustic Waveform & Duration Extraction
// ============================================================================

import type {
  CharacterVoiceProfile,
  Participant,
  VoiceAccent,
  VoiceEmotion,
} from "../types/chat";
import { getStoredGeminiApiKey, providerForKey } from "./aiProvider";
import { getAudioContext } from "./audioEngine";

const ELEVENLABS_KEY_STORAGE = "lvnchat_elevenlabs_api_key";
const VOICE_REGISTRY_STORAGE = "lvnchat_character_voice_registry_v1";

export function getStoredElevenLabsApiKey(): string {
  try {
    return localStorage.getItem(ELEVENLABS_KEY_STORAGE) || "";
  } catch {
    return "";
  }
}

export function setStoredElevenLabsApiKey(key: string): void {
  try {
    localStorage.setItem(ELEVENLABS_KEY_STORAGE, key.trim());
  } catch {
    // ignore
  }
}

export interface VoiceActorOption {
  id: string;
  name: string;
  category: string;
  accent: VoiceAccent;
  geminiVoice: string;
  description: string;
  defaultProfile: Partial<CharacterVoiceProfile>;
}

export const CURATED_VOICE_ACTORS: VoiceActorOption[] = [
  {
    id: "pNInz6obpgDQGcFmaJgB", // Adam / Deep Authoritative
    name: "Alhaji Musa (Deep Nigerian Authority)",
    category: "Nigerian & African",
    accent: "nigerian-alhaji",
    geminiVoice: "Charon",
    description: "Deep, commanding landlord & elder voice with heavy Nigerian cadence",
    defaultProfile: {
      accent: "nigerian-alhaji",
      defaultEmotion: "sarcastic",
      stability: 0.42,
      similarityBoost: 0.82,
      styleExaggeration: 0.78,
      speed: 0.96,
      pitchShift: -2,
    },
  },
  {
    id: "TxGEqnHWrfWFTfGW9XjX", // Josh / Energetic
    name: "Tunde / Chidi (Lagos Street & Campus Bro)",
    category: "Nigerian & African",
    accent: "nigerian-lagos",
    geminiVoice: "Puck",
    description: "Expressive, fast-talking Lagos youth voice—great for shouting & banter",
    defaultProfile: {
      accent: "nigerian-lagos",
      defaultEmotion: "shouting",
      stability: 0.3,
      similarityBoost: 0.8,
      styleExaggeration: 0.85,
      speed: 1.06,
      pitchShift: 0,
    },
  },
  {
    id: "EXAVITQu4vr4xnSDxMaL", // Bella / Sarah
    name: "Aunty Ngozi / Sarah (Sharp Lagos Madam)",
    category: "Nigerian & African",
    accent: "nigerian-igbo",
    geminiVoice: "Aoede",
    description: "Sassy, expressive Nigerian female voice—deadly sarcasm & dramatic gasps",
    defaultProfile: {
      accent: "nigerian-igbo",
      defaultEmotion: "sarcastic",
      stability: 0.35,
      similarityBoost: 0.82,
      styleExaggeration: 0.82,
      speed: 1.04,
      pitchShift: 1,
    },
  },
  {
    id: "VR6AewLTigWG4xSOukaG", // Arnold / Grit
    name: "Warri Pidgin Hustler (Unfiltered Energy)",
    category: "Nigerian & African",
    accent: "nigerian-pidgin",
    geminiVoice: "Fenrir",
    description: "Raw street Pidgin energy—perfect for rants, screaming & comedy",
    defaultProfile: {
      accent: "nigerian-pidgin",
      defaultEmotion: "angry-rant",
      stability: 0.25,
      similarityBoost: 0.78,
      styleExaggeration: 0.9,
      speed: 1.08,
      pitchShift: -1,
    },
  },
  {
    id: "ErXwobaYiN019PkySvjV", // Antoni
    name: "Ayo / FinTech Bro (Smooth Yoruba Cadence)",
    category: "Nigerian & African",
    accent: "nigerian-yoruba",
    geminiVoice: "Puck",
    description: "Confident Lagos tech & bank executive voice",
    defaultProfile: {
      accent: "nigerian-yoruba",
      defaultEmotion: "normal",
      stability: 0.45,
      similarityBoost: 0.8,
      styleExaggeration: 0.7,
      speed: 1.02,
      pitchShift: 0,
    },
  },
  {
    id: "onwK4e9ZLuTAKqWW03F9", // Daniel
    name: "Deadpan Senior Engineer (Dry & Sarcastic)",
    category: "Global & Tech",
    accent: "british",
    geminiVoice: "Charon",
    description: "Bone-dry, exhausted programmer voice for C, Rust & Python roasts",
    defaultProfile: {
      accent: "british",
      defaultEmotion: "deadpan",
      stability: 0.68,
      similarityBoost: 0.85,
      styleExaggeration: 0.55,
      speed: 0.98,
      pitchShift: -1,
    },
  },
  {
    id: "jBpfuIE2acCO8z3wKNLl", // Gigi
    name: "Dopamine Gremlin (2AM Hyperactive Chaos)",
    category: "Global & Tech",
    accent: "american",
    geminiVoice: "Kore",
    description: "Ultra-excited, erratic voice for ADHD Dopamine, JS & TikTok",
    defaultProfile: {
      accent: "american",
      defaultEmotion: "laughing",
      stability: 0.24,
      similarityBoost: 0.75,
      styleExaggeration: 0.92,
      speed: 1.15,
      pitchShift: 2,
    },
  },
  {
    id: "MF3mGyEYCl7XYWbV9V6O", // Elli
    name: "Panic & Overthinking (Trembling Voice)",
    category: "Global & Tech",
    accent: "american",
    geminiVoice: "Aoede",
    description: "Nervous, high-strung voice for Anxiety, Kuda Bank & desperate students",
    defaultProfile: {
      accent: "nigerian-lagos",
      defaultEmotion: "crying-panic",
      stability: 0.22,
      similarityBoost: 0.78,
      styleExaggeration: 0.88,
      speed: 1.1,
      pitchShift: 2,
    },
  },
  {
    id: "21m00Tcm4TlvDq8ikWAM", // Rachel
    name: "Corporate Customer Care (Polite Menace)",
    category: "Global & Tech",
    accent: "nigerian-lagos",
    geminiVoice: "Kore",
    description: "Sweet customer service voice delivering devastating bank/AI bad news",
    defaultProfile: {
      accent: "nigerian-lagos",
      defaultEmotion: "sarcastic",
      stability: 0.55,
      similarityBoost: 0.85,
      styleExaggeration: 0.65,
      speed: 1.0,
      pitchShift: 1,
    },
  },
];

export const VOICE_EMOTION_META: Record<
  VoiceEmotion,
  {
    label: string;
    emoji: string;
    stability: number;
    style: number;
    elevenContextCue: string;
    directorPrompt: string;
  }
> = {
  normal: {
    label: "Natural Human",
    emoji: "🗣️",
    stability: 0.45,
    style: 0.6,
    elevenContextCue: "[speaking naturally in a casual, expressive WhatsApp voice note]",
    directorPrompt: "Speak naturally like a real person recording a casual WhatsApp voice note",
  },
  shouting: {
    label: "Shouting",
    emoji: "📢",
    stability: 0.24,
    style: 0.9,
    elevenContextCue: "[shouting loudly with intense disbelief, raised voice, and raw emotion!]",
    directorPrompt: "SHOUT loudly with high volume, intense disbelief, and dramatic energy",
  },
  screaming: {
    label: "Screaming",
    emoji: "😱",
    stability: 0.18,
    style: 0.96,
    elevenContextCue: "[screaming in total panic and shock at the top of their lungs!!]",
    directorPrompt: "SCREAM in absolute panic, shock, and chaotic desperation",
  },
  sarcastic: {
    label: "Sarcastic",
    emoji: "🙄",
    stability: 0.36,
    style: 0.82,
    elevenContextCue: "[speaking with dripping, slow, mocking sarcasm and side-eye attitude]",
    directorPrompt: "Speak with heavy, mocking sarcasm, dry irony, and dramatic emphasis",
  },
  laughing: {
    label: "Laughing / Cracking Up",
    emoji: "😂",
    stability: 0.25,
    style: 0.88,
    elevenContextCue: "[laughing hard, barely able to finish the sentence without chuckling]",
    directorPrompt: "Speak while laughing and chuckling uncontrollably through the words",
  },
  "crying-panic": {
    label: "Crying / Panic",
    emoji: "😭",
    stability: 0.2,
    style: 0.9,
    elevenContextCue: "[voice cracking on the verge of tears, begging in desperate panic]",
    directorPrompt: "Speak with a trembling, cracking voice in desperate panic and near-tears",
  },
  "angry-rant": {
    label: "Angry Rant",
    emoji: "🤬",
    stability: 0.22,
    style: 0.92,
    elevenContextCue: "[ranting furiously, fast-paced, fed up and aggressively emphasizing every point!]",
    directorPrompt: "Deliver a fast, furious, fed-up angry rant with aggressive emphasis",
  },
  whispering: {
    label: "Whispering / Gossip",
    emoji: "🤫",
    stability: 0.38,
    style: 0.75,
    elevenContextCue: "[whispering quietly and conspiratorially close to the phone microphone]",
    directorPrompt: "Whisper quietly and conspiratorially right into the microphone",
  },
  deadpan: {
    label: "Deadpan / Unbothered",
    emoji: "😐",
    stability: 0.74,
    style: 0.45,
    elevenContextCue: "[speaking in a completely flat, deadpan, unimpressed monotone]",
    directorPrompt: "Speak in a bone-dry, deadpan, completely unbothered monotone",
  },
};

export const VOICE_ACCENT_META: Record<
  VoiceAccent,
  { label: string; flag: string; promptCue: string }
> = {
  "nigerian-lagos": {
    label: "Nigerian (Lagos)",
    flag: "🇳🇬",
    promptCue: "authentic Nigerian Lagos English accent and expressive cadence",
  },
  "nigerian-pidgin": {
    label: "Nigerian Pidgin",
    flag: "🇳🇬",
    promptCue: "thick, rhythmic Nigerian Pidgin street accent and inflection",
  },
  "nigerian-alhaji": {
    label: "Nigerian (Alhaji / Elder)",
    flag: "🇳🇬",
    promptCue: "deep, authoritative Nigerian Alhaji elder accent with deliberate pacing",
  },
  "nigerian-igbo": {
    label: "Nigerian (Eastern / Igbo)",
    flag: "🇳🇬",
    promptCue: "expressive Nigerian Igbo-inflected English accent",
  },
  "nigerian-yoruba": {
    label: "Nigerian (Yoruba Cadence)",
    flag: "🇳🇬",
    promptCue: "rich Nigerian Yoruba-inflected English tonal cadence",
  },
  british: {
    label: "British English",
    flag: "🇬🇧",
    promptCue: "crisp British English accent",
  },
  american: {
    label: "American English",
    flag: "🇺🇸",
    promptCue: "expressive American English accent",
  },
  "indian-tech": {
    label: "Indian Tech English",
    flag: "🇮🇳",
    promptCue: "fast, articulate Indian tech engineer English accent",
  },
  neutral: {
    label: "Global Neutral",
    flag: "🌍",
    promptCue: "clear, natural international English accent",
  },
};

// ============================================================================
// PERSISTENT CHARACTER VOICE REGISTRY
// ============================================================================

function normalizeCharacterKey(nameOrKey: string): string {
  return nameOrKey.toLowerCase().trim().replace(/[^a-z0-9]/g, "");
}

export function getVoiceRegistry(): Record<string, CharacterVoiceProfile> {
  try {
    const raw = localStorage.getItem(VOICE_REGISTRY_STORAGE);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function registerCharacterVoiceProfile(
  characterNameOrKey: string,
  profile: CharacterVoiceProfile,
): void {
  try {
    const registry = getVoiceRegistry();
    const key = normalizeCharacterKey(characterNameOrKey);
    if (!key) return;
    registry[key] = profile;
    localStorage.setItem(VOICE_REGISTRY_STORAGE, JSON.stringify(registry));
  } catch {
    // ignore
  }
}

/**
 * Infers an intelligent default voice profile for any character based on their
 * name, avatarKey, or story context, checking the persistent Voice Registry first.
 */
export function resolveCharacterVoiceProfile(
  participant: Pick<Participant, "name" | "avatarKey" | "voiceProfile" | "personality">,
  _storyContextHint = "",
): CharacterVoiceProfile {
  if (participant.voiceProfile) {
    return participant.voiceProfile;
  }

  const registry = getVoiceRegistry();
  const normName = normalizeCharacterKey(participant.name);
  const normKey = normalizeCharacterKey(participant.avatarKey || "");

  if (normName && registry[normName]) return registry[normName];
  if (normKey && registry[normKey]) return registry[normKey];

  // Use explicit character direction for delivery. Keep the actor stable across episodes.
  const direction = (participant.personality || "").toLowerCase();
  const accent = (Object.keys(VOICE_ACCENT_META) as VoiceAccent[]).find(value =>
    direction.includes(value.replace(/-/g, " "))) || "neutral";
  const eligible = CURATED_VOICE_ACTORS.filter(actor => actor.accent === accent);
  const actors = eligible.length ? eligible : CURATED_VOICE_ACTORS;
  let hash = 0;
  for (const char of participant.name) hash = (Math.imul(hash, 31) + char.codePointAt(0)!) >>> 0;
  const actor = actors[hash % actors.length];
  const emotion = (Object.keys(VOICE_EMOTION_META) as VoiceEmotion[]).find(value =>
    direction.includes(value.replace(/-/g, " "))) || "normal";
  return {
    provider: getStoredElevenLabsApiKey() ? "elevenlabs" : "gemini-tts",
    elevenLabsVoiceId: actor.id,
    elevenLabsVoiceName: actor.name,
    geminiVoiceName: actor.geminiVoice,
    accent,
    defaultEmotion: emotion,
    stability: 0.55,
    similarityBoost: 0.8,
    styleExaggeration: 0.35,
    speed: 1,
    pitchShift: 0,
  };
}

// ============================================================================
// FETCH USER'S CUSTOM ELEVENLABS VOICES
// ============================================================================

export interface ElevenLabsRemoteVoice {
  voice_id: string;
  name: string;
  category?: string;
  labels?: Record<string, string>;
  preview_url?: string;
}

export async function fetchElevenLabsUserVoices(apiKey = getStoredElevenLabsApiKey()): Promise<ElevenLabsRemoteVoice[]> {
  if (!apiKey) return [];
  try {
    const res = await fetch("https://api.elevenlabs.io/v1/voices", {
      headers: { "xi-api-key": apiKey },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { voices?: ElevenLabsRemoteVoice[] };
    return data.voices || [];
  } catch {
    return [];
  }
}

// ============================================================================
// EXPRESSIVE HUMAN SCRIPT SHAPER (Shouting, Screaming, Sarcasm, Nigerian Slang)
// ============================================================================

export function shapeExpressiveSpokenText(
  rawText: string,
  emotion: VoiceEmotion,
  _accent: VoiceAccent,
): string {
  let text = rawText
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, "") // strip raw emojis so TTS doesn't read "loudly crying face"
    .replace(/₦(\d[\d,]*)/g, "$1 Naira")
    .trim();

  if (!text) throw new Error("A voice note needs spoken text.");

  // Format punctuation & casing to trigger ElevenLabs v2 emotional prosody
  if (emotion === "shouting" || emotion === "screaming") {
    text = text.toUpperCase();
    if (!text.endsWith("!")) text += "!!";
  } else if (emotion === "sarcastic") {
    // Ellipses trigger slower, deliberate ironic delivery in ElevenLabs
    text = text.replace(/,\s*/g, "... ");
  } else if (emotion === "crying-panic") {
    text = text.replace(/\.\s+/g, "... ");
    if (!text.endsWith("?!")) text += "?!";
  }

  return text;
}

// ============================================================================
// WAV ENCODER & ACOUSTIC WAVEFORM ANALYZER
// ============================================================================

function encodePcm16ToWavBase64(pcmBytes: Uint8Array, sampleRate = 24000): string {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcmBytes.byteLength;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  new Uint8Array(buffer, 44).set(pcmBytes);

  let binary = "";
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

function arrayBufferToBase64DataUrl(buffer: ArrayBuffer, mimeType: string): string {
  let binary = "";
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `data:${mimeType};base64,${btoa(binary)}`;
}

/**
 * Generates a realistic 28-bar waveform signature matching the emotion & text,
 * or extracts it directly from a decoded AudioBuffer.
 */
export function computeEmotionWaveform(
  text: string,
  emotion: VoiceEmotion = "normal",
  barsCount = 28,
): number[] {
  const energyBoost =
    emotion === "screaming"
      ? 0.95
      : emotion === "shouting" || emotion === "angry-rant"
        ? 0.85
        : emotion === "whispering"
          ? 0.35
          : 0.65;

  const bars: number[] = [];
  for (let i = 0; i < barsCount; i++) {
    const charCode = text.charCodeAt(i % Math.max(1, text.length)) || 70;
    const envelope = Math.sin((i / Math.max(1, barsCount - 1)) * Math.PI);
    const wave =
      0.18 +
      envelope * energyBoost * (0.45 + ((charCode * (i + 3) * 17) % 55) / 100);
    bars.push(Math.min(1, Math.max(0.14, Number(wave.toFixed(2)))));
  }
  return bars;
}

export async function analyzeAudioDataUrl(
  audioDataUrl: string,
  fallbackText: string,
  emotion: VoiceEmotion = "normal",
): Promise<{ durationSec: number; waveform: number[] }> {
  try {
    const ctx = getAudioContext() || new AudioContext();
    const res = await fetch(audioDataUrl);
    const arrayBuf = await res.arrayBuffer();
    const audioBuf = await ctx.decodeAudioData(arrayBuf);
    const channel = audioBuf.getChannelData(0);
    const barsCount = 28;
    const blockSize = Math.max(1, Math.floor(channel.length / barsCount));
    const rawPeaks: number[] = [];

    for (let i = 0; i < barsCount; i++) {
      let sum = 0;
      const start = i * blockSize;
      for (let j = 0; j < blockSize; j++) {
        sum += Math.abs(channel[start + j] || 0);
      }
      rawPeaks.push(sum / blockSize);
    }

    const maxPeak = Math.max(...rawPeaks, 0.01);
    const waveform = rawPeaks.map((p) =>
      Math.min(1, Math.max(0.16, Number((p / maxPeak).toFixed(2)))),
    );

    return {
      durationSec: Math.max(1, Math.round(audioBuf.duration)),
      waveform,
    };
  } catch {
    const words = fallbackText.trim().split(/\s+/).filter(Boolean).length;
    return {
      durationSec: Math.max(2, Math.min(45, Math.round(words * 0.45))),
      waveform: computeEmotionWaveform(fallbackText, emotion),
    };
  }
}

// ============================================================================
// SYNTHESIZE VOICE NOTE (ElevenLabs -> Gemini 2.5 Audio TTS -> Procedural WAV)
// ============================================================================

export interface SynthesizeVoiceNoteParams {
  text: string;
  participant: Participant;
  emotion?: VoiceEmotion;
  storyContextHint?: string;
}

export interface SynthesizedVoiceNoteResult {
  audioDataUrl: string;
  durationSec: number;
  waveform: number[];
  emotion: VoiceEmotion;
  transcript: string;
  engineUsed: "elevenlabs" | "gemini-tts" | "procedural-synth";
}

export async function synthesizeCharacterVoiceNote(
  params: SynthesizeVoiceNoteParams,
): Promise<SynthesizedVoiceNoteResult> {
  const profile = resolveCharacterVoiceProfile(
    params.participant,
    params.storyContextHint,
  );
  const emotion = params.emotion || profile.defaultEmotion || "normal";
  const emotionMeta = VOICE_EMOTION_META[emotion] || VOICE_EMOTION_META.normal;
  const accentMeta =
    VOICE_ACCENT_META[profile.accent] || VOICE_ACCENT_META["nigerian-lagos"];

  const spokenTranscript = shapeExpressiveSpokenText(
    params.text,
    emotion,
    profile.accent,
  );

  // --------------------------------------------------------------------------
  // 1. ELEVENLABS MULTILINGUAL V2 / TURBO V2.5 ENGINE
  // --------------------------------------------------------------------------
  const failures: string[] = [];
  const elevenKey = getStoredElevenLabsApiKey();
  if (elevenKey) {
    const voiceId =
      profile.elevenLabsVoiceId || CURATED_VOICE_ACTORS[0].id;
    const stability = Math.min(
      1,
      Math.max(0.15, (profile.stability + emotionMeta.stability) / 2),
    );
    const style = Math.min(
      1,
      Math.max(0.2, (profile.styleExaggeration + emotionMeta.style) / 2),
    );

    try {
      const response = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`,
        {
          method: "POST",
          signal: AbortSignal.timeout(45000),
          headers: {
            "xi-api-key": elevenKey,
            "Content-Type": "application/json",
            Accept: "audio/mpeg",
          },
          body: JSON.stringify({
            text: spokenTranscript,
            model_id: "eleven_multilingual_v2",
            previous_text: `${emotionMeta.elevenContextCue} [speaking with ${accentMeta.promptCue}]`,
            voice_settings: {
              stability,
              similarity_boost: profile.similarityBoost ?? 0.8,
              style,
              use_speaker_boost: true,
            },
          }),
        },
      );

      if (response.ok) {
        const arrayBuf = await response.arrayBuffer();
        const audioDataUrl = arrayBufferToBase64DataUrl(arrayBuf, "audio/mpeg");
        const analysis = await analyzeAudioDataUrl(
          audioDataUrl,
          spokenTranscript,
          emotion,
        );
        return {
          audioDataUrl,
          durationSec: analysis.durationSec,
          waveform: analysis.waveform,
          emotion,
          transcript: spokenTranscript,
          engineUsed: "elevenlabs",
        };
      }
      failures.push(`ElevenLabs returned HTTP ${response.status}. Check voice access, permissions and credits.`);
    } catch {
      failures.push("ElevenLabs connection failed or timed out.");
    }
  }

  // --------------------------------------------------------------------------
  // 2. GEMINI 2.5 FLASH NATIVE AUDIO TTS ENGINE
  // --------------------------------------------------------------------------
  const geminiKey = getStoredGeminiApiKey();
  if (geminiKey && providerForKey(geminiKey) === "gemini") {
    try {
      const geminiVoice = profile.geminiVoiceName || "Puck";
      const ttsUrl = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent";
      const directorInstruction = `${emotionMeta.directorPrompt} with an ${accentMeta.promptCue}. Say exactly: "${spokenTranscript}"`;

      const res = await fetch(ttsUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKey },
        signal: AbortSignal.timeout(45000),
        body: JSON.stringify({
          contents: [{ parts: [{ text: directorInstruction }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: geminiVoice,
                },
              },
            },
          },
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const inlineData = data?.candidates?.[0]?.content?.parts?.find((part: { inlineData?: { data?: string } }) => part.inlineData?.data)?.inlineData;
        if (inlineData?.data) {
          const binaryStr = atob(inlineData.data);
          const pcmBytes = new Uint8Array(binaryStr.length);
          for (let i = 0; i < binaryStr.length; i++) {
            pcmBytes[i] = binaryStr.charCodeAt(i);
          }
          const wavDataUrl = encodePcm16ToWavBase64(pcmBytes, 24000);
          const analysis = await analyzeAudioDataUrl(
            wavDataUrl,
            spokenTranscript,
            emotion,
          );
          return {
            audioDataUrl: wavDataUrl,
            durationSec: analysis.durationSec,
            waveform: analysis.waveform,
            emotion,
            transcript: spokenTranscript,
            engineUsed: "gemini-tts",
          };
        }
        failures.push("Gemini returned no speech audio.");
      } else {
        failures.push(`Gemini speech returned HTTP ${res.status}. Check model access and quota.`);
      }
    } catch {
      failures.push("Gemini speech could not finish. Check the connection and retry.");
    }
  }

  if (failures.length) throw new Error(failures.join(" "));
  throw new Error("Voice synthesis is unavailable. Connect a working ElevenLabs or Gemini voice provider; no synthetic placeholder audio was generated.");
}

/**
 * Plays a Voice Note with WebSpeech augmentation if the audio was procedurally generated
 * offline, or plays the high-definition ElevenLabs / Gemini TTS audio stream directly.
 */
export function speakWithBrowserFallbackIfNeeded(
  text: string,
  profile: CharacterVoiceProfile,
  emotion: VoiceEmotion,
  rateMultiplier = 1,
): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const clean = text.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, "");
    const utter = new SpeechSynthesisUtterance(clean);
    const voices = window.speechSynthesis.getVoices();

    const preferredLang =
      profile.accent.startsWith("nigerian")
        ? "en-NG"
        : profile.accent === "british"
          ? "en-GB"
          : profile.accent === "indian-tech"
            ? "en-IN"
            : "en-US";

    const match =
      voices.find((v) => v.lang.toLowerCase().includes(preferredLang.toLowerCase())) ||
      voices.find((v) => v.lang.toLowerCase().startsWith("en"));
    if (match) utter.voice = match;

    utter.rate = Math.min(
      2,
      Math.max(
        0.7,
        (profile.speed || 1) *
          rateMultiplier *
          (emotion === "shouting" || emotion === "angry-rant" ? 1.12 : 1),
      ),
    );
    utter.pitch = Math.min(
      2,
      Math.max(
        0.5,
        1 +
          (profile.pitchShift || 0) * 0.08 +
          (emotion === "screaming"
            ? 0.45
            : emotion === "shouting"
              ? 0.25
              : emotion === "deadpan"
                ? -0.2
                : 0),
      ),
    );
    utter.volume = emotion === "whispering" ? 0.45 : 1.0;
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore
  }
}
