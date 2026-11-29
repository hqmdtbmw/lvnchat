import { forwardedMessage, forwardingProblem } from "./forwardMessage";
import type { ChatMessage, ChatSession, ContinuityMemory, EndingType, Participant, VoiceEmotion } from "../types/chat";

export class OutputError extends Error {}
export class ClarificationError extends Error {}
export const EMOTIONS: VoiceEmotion[] = ["normal", "shouting", "screaming", "sarcastic", "laughing", "crying-panic", "angry-rant", "whispering", "deadpan"];
export const ENDINGS: EndingType[] = ["none", "blocked", "ghosted", "left-group", "low-battery", "incoming-call", "to-be-continued"];
export function object(value: unknown): Record<string, any> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new OutputError("Expected an object.");
  return value as Record<string, any>;
}
export function text(value: unknown, field: string, max = 1200): string {
  if (typeof value !== "string" || !value.trim() || value.length > max) throw new OutputError(`Invalid ${field}.`);
  return value.trim();
}
const list = (value: unknown, field: string, max: number): string[] => {
  if (!Array.isArray(value) || value.length > max) throw new OutputError(`Invalid ${field}.`);
  return [...new Set(value.map(v => text(v, field, 400)))];
};
export const normalizedText = (value: string) => value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
export function fingerprint(session: Pick<ChatSession, "messages" | "participants" | "povParticipantId">): string {
  let hash = 2166136261;
  const value = JSON.stringify([session.povParticipantId, session.participants.map(p => [p.id, p.name, p.personality]), session.messages.map(m => [m.id, m.senderId, m.text, m.replyTo?.targetId, ...(m.forwardedFromId ? [m.forwardedFromId] : [])])]);
  for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(16);
}
export function buildContinuityMemoryFromChain(session: ChatSession, allSessions: ChatSession[] = []): ContinuityMemory {
  const chain = [session], visited = new Set([session.id]);
  let cursor = session;
  while (cursor.parentChatId) {
    const parent = allSessions.find(s => s.id === cursor.parentChatId);
    if (!parent || visited.has(parent.id)) break;
    chain.unshift(parent); visited.add(parent.id); cursor = parent;
  }
  // State is a replacement snapshot. Never union resolved conflicts from older episodes.
  const memory = session.continuityMemory;
  const prefixCount = memory?.sourceMessageCount;
  const valid = memory?.sourceFingerprint === fingerprint(session) ||
    (typeof prefixCount === "number" && prefixCount > 0 && prefixCount < session.messages.length &&
      memory?.sourceFingerprint === fingerprint({ ...session, messages: session.messages.slice(0, prefixCount) }));
  return {
    sourceFingerprint: fingerprint(session),
    sourceMessageCount: session.messages.length,
    seriesId: chain[0].id,
    storyArcSummary: valid ? memory.storyArcSummary : "Use the transcript as canon; this episode has no current verified summary.",
    canonFacts: valid ? memory.canonFacts : [],
    unresolvedConflicts: valid ? memory.unresolvedConflicts : [],
    characterNotes: Object.fromEntries(session.participants.map(p => [p.name, p.personality || ""])),
    previousPartsCount: chain.length,
  };
}
export function compactContext(session: ChatSession, all: ChatSession[], query = "", budget = 14000, audience?: string[], sharedOnly = false) {
  const chain: ChatSession[] = [session];
  const seen = new Set([session.id]);
  let cursor = session;
  while (cursor.parentChatId) {
    const parent = all.find(s => s.id === cursor.parentChatId);
    if (!parent || seen.has(parent.id)) break;
    const cutoff = cursor.inboxCue && parent.id === cursor.inboxPartId
      ? parent.messages.findIndex(line => line.id === cursor.inboxCue?.messageId) + 1 : parent.messages.length;
    chain.unshift(cutoff < parent.messages.length ? { ...parent, messages: parent.messages.slice(0, cutoff) } : parent);
    seen.add(parent.id); cursor = parent;
  }
  const rows = chain.flatMap(chat => {
    const siblings = (chat.inboxFolder || chat.isGroup) && session.inboxPartId !== chat.id
      ? all.filter(thread => thread.inboxPartId === chat.id && (!thread.inboxCue || thread.inboxCue.opened)) : [];
    return [chat, ...siblings].filter(thread => !audience || (sharedOnly
      ? audience.every(id => thread.participants.some(person => person.id === id))
      : thread.participants.some(person => audience.includes(person.id)))).flatMap(thread => thread.messages.map(message => ({
      part: thread.partNumber, id: message.id, speaker: message.senderId, text: message.text,
      ...((!thread.isGroup || audience && audience.some(id => !thread.participants.some(p => p.id === id))) && { knownTo: thread.participants.map(person => person.id) }),
      ...(message.forwardedFromId && { forwardedFrom: message.forwardedFromId }),
      ...(message.mediaType && { attachment: message.mediaType }),
      ...(message.replyTo && { replyTo: message.replyTo.targetId }),
    })));
  });
  const terms = query.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || [];
  const selected = new Set<number>();
  let size = 0;
  const add = (i: number) => {
    if (i < 0 || i >= rows.length || selected.has(i)) return;
    const length = JSON.stringify(rows[i]).length;
    if (size + length <= budget) { selected.add(i); size += length; }
  };
  // Recent dialogue first; then exact quote targets and query-relevant earlier evidence.
  for (let i = rows.length - 1; i >= Math.max(0, rows.length - 20) && size < budget * 0.6; i--) add(i);
  for (const i of [...selected]) {
    const target = rows[i].replyTo;
    if (target) add(rows.findIndex(r => r.id === target));
  }
  const ranked = rows.map((r, i) => ({ i, score: terms.filter(t => r.text.toLowerCase().includes(t)).length })).sort((a, b) => b.score - a.score || b.i - a.i);
  for (const {i, score} of ranked) if (score) { add(i); add(i - 1); add(i + 1); }
  for (let i = rows.length - 1; i >= 0; i--) add(i);
  const memory = buildContinuityMemoryFromChain(session, all);
  if (audience?.some(id => !session.participants.some(person => person.id === id))) {
    memory.canonFacts = []; memory.unresolvedConflicts = []; memory.storyArcSummary = "Use witnessed transcript entries.";
  }
  return { memory, transcript: [...selected].sort((a,b) => a-b).map(i => rows[i]), omittedMessages: rows.length - selected.size };
}
export interface OutputRules { mode: "story" | "sequel" | "live"; chatType?: "auto" | "direct" | "group"; platform?: ChatSession["platform"]; min: number; max: number; voice: boolean; imageIdea?: boolean; parent?: ChatSession; requiredCast?: Participant[]; eligibleSpeakers?: string[]; history?: { line: ChatMessage; knownTo?: string[] }[]; userMessage?: ChatMessage; }
export interface ValidatedOutput { platform: ChatSession["platform"]; title: string; isGroup: boolean; pov: string; participants: Participant[]; messages: ChatMessage[]; ending: EndingType; memory: ContinuityMemory; brief: string; }
export function validateOutput(raw: unknown, rules: OutputRules): ValidatedOutput {
  const data = object(raw);
  if (data.status === "clarify") throw new ClarificationError(text(data.question, "clarification question", 500));
  if (data.status !== "ok") throw new OutputError("Expected status ok or clarify.");
  if (rules.platform && data.platform !== rules.platform) throw new OutputError(`Use the selected chat platform: ${rules.platform}.`);
  const platform = rules.parent?.platform ?? data.platform ?? "whatsapp";
  if (!["whatsapp", "imessage", "instagram", "messenger", "discord"].includes(platform)) throw new OutputError("Choose a supported chat platform.");
  let participants: Participant[], isGroup: boolean, pov: string;
  if (rules.mode === "live") {
    if (!rules.parent) throw new OutputError("Missing conversation.");
    participants = rules.parent.participants; isGroup = rules.parent.isGroup; pov = rules.parent.povParticipantId;
  } else {
    if (typeof data.isGroup !== "boolean") throw new OutputError("isGroup must be boolean.");
    isGroup = data.isGroup;
    if ((rules.chatType === "direct" && isGroup) || (rules.chatType === "group" && !isGroup)) throw new OutputError("Wrong requested chat format.");
    if (!Array.isArray(data.characters) || data.characters.length < (isGroup ? 3 : 2) || data.characters.length > (isGroup ? 8 : 2)) throw new OutputError("Direct chats need 2 characters; groups need 3–8.");
    participants = data.characters.map((item: unknown, i: number) => {
      const p = object(item), id = text(p.id, "character id", 80), name = text(p.name, "character name", 80);
      const existing = (rules.requiredCast || rules.parent?.participants)?.find(p => p.id === id);
      if (existing && existing.name !== name) throw new OutputError("Do not rename existing character IDs.");
      return { ...existing, id, name, color: existing?.color || ["#008069", "#2563EB", "#DC2626", "#7C3AED", "#D97706", "#0891B2"][i % 6], avatarType: existing?.avatarType || "procedural-logo",
        avatarKey: existing?.avatarKey || name.toLowerCase().replace(/[^a-z0-9]/g, ""), badge: existing?.badge || name.slice(0, 2).toUpperCase(),
        personality: text(p.voice, "character voice", 400) } as Participant;
    });
    pov = text(data.pov, "POV character id", 80);
    const required = rules.requiredCast || rules.parent?.participants;
    if (rules.parent && (pov !== rules.parent.povParticipantId || (!rules.requiredCast && isGroup !== rules.parent.isGroup)
      || required?.some(p => !participants.some(c => c.id === p.id)))) throw new OutputError("Preserve the selected cast, POV and chat format.");
  }
  if (new Set(participants.map(p => p.id)).size !== participants.length || new Set(participants.map(p => p.name.toLowerCase())).size !== participants.length) throw new OutputError("Duplicate character IDs or names.");
  if (!participants.some(p => p.id === pov)) throw new OutputError("Unknown POV character.");
  if (!Array.isArray(data.messages) || data.messages.length < rules.min || data.messages.length > rules.max) throw new OutputError(`Expected ${rules.min}–${rules.max} chat messages.`);
  const idPrefix = crypto.randomUUID();
  const previous = rules.parent?.messages || [];
  const messages: ChatMessage[] = [];
  const existingLines = new Set(previous.filter(m => m.type === "chat").map(m => normalizedText(m.text)));
  const usedLines = new Set<string>();
  const lineCounts = new Map<string, number>();
  let imageIdeaUsed = false, privateIdeaUsed = false;
  for (const [i, value] of data.messages.entries()) {
    const m = object(value), sender = participants.find(p => p.id === m.speaker);
    if (!sender || rules.eligibleSpeakers && !rules.eligibleSpeakers.includes(sender.id) || (rules.mode === "live" && sender.id === rules.userMessage?.senderId)) throw new OutputError("Unknown or ineligible speaker.");
    const historical = (ref: string) => {
      if (!rules.history) return previous.find(line => line.id === ref);
      return rules.history.find(entry => entry.line.id === ref && (!entry.knownTo || entry.knownTo.includes(sender.id)))?.line;
    };
    if (m.forwardFrom !== undefined && m.forwardFrom !== null) {
      const original = Number.isInteger(m.forwardFrom) ? messages[m.forwardFrom]
        : typeof m.forwardFrom === "string" ? historical(m.forwardFrom) : undefined;
      if (!original || forwardingProblem(original) || original.senderId === sender.id || (original.mediaType === "voice-note" && !rules.voice)) {
        throw new OutputError("Forward only a real earlier message written by a different speaker.");
      }
      const time = typeof m.time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(m.time) ? m.time : original.time;
      messages.push(forwardedMessage(original, sender, time, pov, `${idPrefix}-${i}`));
      continue;
    }
    const line = text(m.text, "message text"), norm = normalizedText(line);
    const repeats = (lineCounts.get(norm) || 0) + 1;
    if ((norm.length >= 12 && usedLines.has(norm)) || repeats > 2 || (rules.mode === "live" && norm.length >= 12 && existingLines.has(norm))) throw new OutputError("Repeated dialogue. Respond to the latest message with new information.");
    lineCounts.set(norm, repeats);
    usedLines.add(norm);
    if (m.emotion !== undefined && !EMOTIONS.includes(m.emotion)) throw new OutputError("Invalid emotion.");
    if (m.voiceNote !== undefined && typeof m.voiceNote !== "boolean") throw new OutputError("voiceNote must be boolean.");
    if (m.voiceNote && !rules.voice) throw new OutputError("Voice notes are disabled.");
    const imageIdea = rules.imageIdea && !imageIdeaUsed && !m.voiceNote && typeof m.imageIdea === "string" && m.imageIdea.trim().length <= 600
      ? m.imageIdea.trim() : "";
    if (imageIdea) imageIdeaUsed = true;
    const dm = m.privateIdea;
    const privateIdea = !privateIdeaUsed && isGroup && dm && participants.some(person => person.id === dm.senderId && person.id !== pov)
      && typeof dm.text === "string" && dm.text.trim() && dm.text.length <= 400 ? { senderId: dm.senderId, text: dm.text.trim() } : undefined;
    if (privateIdea) privateIdeaUsed = true;
    let quoted: ChatMessage | undefined;
    if (m.replyTo !== undefined && m.replyTo !== null) {
      if (Number.isInteger(m.replyTo)) quoted = messages[m.replyTo];
      else if (typeof m.replyTo === "string") quoted = historical(m.replyTo);
      if (!quoted || quoted.type !== "chat") throw new OutputError("Quote must reference an existing earlier chat message.");
    }
    messages.push({ id: `${idPrefix}-${i}`, type: "chat", senderId: sender.id, senderName: sender.name, color: sender.color, badge: sender.badge,
      text: line, time: typeof m.time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(m.time) ? m.time : `12:${String(Math.floor(i / 4)).padStart(2,"0")}`, isMe: sender.id === pov,
      voiceEmotion: m.emotion || "normal", ...(imageIdea ? { imageIdea } : {}), ...(privateIdea && { privateIdea }), ...(m.voiceNote ? { mediaType: "voice-note" as const, voiceTranscript: line, voiceDurationSec: Math.max(2, Math.min(30, line.split(/\s+/).length * 0.4)) } : {}),
      ...(quoted ? { replyTo: { targetId: quoted.id, senderName: quoted.senderName, text: quoted.text, color: quoted.color } } : {}) });
  }
  if (rules.mode !== "live" && participants.some(p => !messages.some(m => m.senderId === p.id))) throw new OutputError("Every cast member must participate.");
  const ending = rules.mode === "live" ? "none" : data.ending;
  if (!ENDINGS.includes(ending) || (!isGroup && ending === "left-group")) throw new OutputError("Invalid ending for this chat.");
  const state = object(data.state);
  const memory: ContinuityMemory = { storyArcSummary: text(state.summary, "story summary", 1000), canonFacts: list(state.facts, "facts", 20), unresolvedConflicts: list(state.open, "open conflicts", 10), characterNotes: Object.fromEntries(participants.map(p => [p.name, p.personality || ""])) };
  return { platform, title: rules.mode === "live" ? rules.parent!.title : text(data.title, "title", 140), isGroup, pov, participants, messages, ending, memory, brief: rules.mode === "live" ? "" : text(data.brief, "scenario interpretation", 800) };
}

/** Apply replies only to the exact transcript that produced them; preserve unrelated metadata edits. */
export function applyLiveResult(current: ChatSession, requested: ChatSession, replies: ChatMessage[], memory: ContinuityMemory): ChatSession | null {
  if (current.id !== requested.id || fingerprint(current) !== fingerprint(requested)) return null;
  const result = { ...current, messages: [...current.messages, ...replies], endingType: "none" as const, updatedAt: Date.now() };
  return { ...result, continuityMemory: { ...memory, sourceFingerprint: fingerprint(result), sourceMessageCount: result.messages.length, seriesId: current.continuityMemory?.seriesId || current.id, previousPartsCount: current.partNumber } };
}

export function branchAtMessage(source: ChatSession, messageId: string | null): ChatSession {
  const index = source.messages.findIndex(message => message.id === messageId);
  if (index < 0 && messageId !== null) throw new Error("This message is no longer in the script.");
  const now = Date.now();
  return {
    ...structuredClone(source),
    id: crypto.randomUUID(),
    inboxCue: undefined,
    branchOrigin: { chatId: source.id, count: index + 1 },
    parentChatId: undefined, inboxPartId: undefined, inboxFolder: false, plannedParts: 1, partNumber: 1,
    title: `${source.title} · Branch at ${index + 1}`,
    messages: structuredClone(source.messages.slice(0, index + 1)),
    endingType: "none",
    endingCallerName: undefined,
    continuityMemory: undefined,
    originalPrompt: undefined,
    scenarioBrief: undefined,
    generation: undefined,
    createdAt: now,
    updatedAt: now,
  };
}

export function appendUserTurn(session: ChatSession, message: ChatMessage): ChatSession {
  if (!session.participants.some(p => p.id === message.senderId)) throw new Error("This character is no longer in the conversation.");
  return { ...session, messages: [...session.messages, message], endingType: "none", updatedAt: Date.now() };
}
