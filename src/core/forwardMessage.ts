import type { ChatMessage, Participant } from "../types/chat";

export function canPlayAttachment(value: string | undefined, type: "image" | "audio") {
  return Boolean(value && (value.startsWith(`data:${type}/`) || value.startsWith("https://")));
}

export function forwardingProblem(source: ChatMessage) {
  if (source.type !== "chat") return "Choose a chat message to forward.";
  if (source.mediaType === "image" && !canPlayAttachment(source.mediaUrl, "image")) return "Replace the missing photo before forwarding.";
  if (source.mediaType === "voice-note" && !canPlayAttachment(source.voiceAudioUrl, "audio")) return "Synthesize the original voice note before forwarding so it keeps its speaker.";
  return "";
}

export function nextMessageTime(previous: string | undefined) {
  const match = previous?.trim().match(/^(\d{1,2}):([0-5]\d)\s*(am|pm)?$/i);
  if (!match) return "12:00";
  const hours = Number(match[1]);
  const period = match[3]?.toLowerCase();
  if (period ? hours < 1 || hours > 12 : hours > 23) return "12:00";
  const minutes = ((period ? hours % 12 + (period === "pm" ? 12 : 0) : hours) * 60 + Number(match[2]) + 1) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

export function forwardedMessage(source: ChatMessage, sender: Participant, time: string, povId: string, id = crypto.randomUUID()): ChatMessage {
  const problem = forwardingProblem(source);
  if (problem) throw new Error(problem);
  return {
    id, type: "chat", senderId: sender.id, senderName: sender.name, time, isMe: sender.id === povId,
    color: sender.color, badge: sender.badge, text: source.text, mediaType: source.mediaType, mediaUrl: source.mediaUrl,
    voiceEmotion: source.voiceEmotion, voiceTranscript: source.voiceTranscript, voiceAudioUrl: source.voiceAudioUrl,
    voiceDurationSec: source.voiceDurationSec, voiceWaveform: source.voiceWaveform?.slice(),
    forwarded: true, forwardedFromId: source.id,
  };
}
