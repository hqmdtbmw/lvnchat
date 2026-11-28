import type { ChatMessage } from "../types/chat";

// Quotes with a target follow the source. Deleting a target keeps the quoted snapshot.
export function reviseScript(previous: ChatMessage[], next: ChatMessage[]): ChatMessage[] {
  const originals = new Map(previous.map(message => [message.id, message]));
  const targets = new Map(next.map(message => [message.id, message]));
  return next.map(message => {
    const old = originals.get(message.id);
    let revised = message;
    if (old && message.mediaType === "voice-note" &&
        (message.text !== old.text || message.senderId !== old.senderId || message.voiceEmotion !== old.voiceEmotion)) {
      revised = { ...message, voiceTranscript: message.text, voiceAudioUrl: undefined,
        voiceDurationSec: undefined, voiceWaveform: undefined };
    }
    const quote = revised.replyTo;
    if (!quote?.targetId) return revised;
    const target = targets.get(quote.targetId);
    if (!target) return { ...revised, replyTo: { ...quote, targetId: undefined } };
    if (quote.senderName === target.senderName && quote.text === target.text && quote.color === target.color) return revised;
    return { ...revised, replyTo: { ...quote, senderName: target.senderName, text: target.text, color: target.color } };
  });
}
