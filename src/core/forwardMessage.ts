import type { ChatMessage, Participant } from "../types/chat";

export function forwardedMessage(source: ChatMessage, sender: Participant, time: string, povId: string, id = crypto.randomUUID()): ChatMessage {
  if (source.type !== "chat") throw new Error("Choose a chat message to forward.");
  return {
    id, type: "chat", senderId: sender.id, senderName: sender.name, time, isMe: sender.id === povId,
    color: sender.color, badge: sender.badge, text: source.text, mediaType: source.mediaType, mediaUrl: source.mediaUrl,
    voiceEmotion: source.voiceEmotion, voiceTranscript: source.voiceTranscript, voiceAudioUrl: source.voiceAudioUrl,
    voiceDurationSec: source.voiceDurationSec, voiceWaveform: source.voiceWaveform,
    forwarded: true,
  };
}
