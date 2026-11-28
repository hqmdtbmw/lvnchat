import type { ChatSession, Participant, PlatformSkinType } from "../types/chat";
import { guaranteedKnowledge, inspectEpisodeRoutes, type EpisodeChoice } from "./episodeRoutes";
import { createMessageTimeline, sampleMessageTimeline } from "./timingEngine";

export const EPISODE_PLATFORMS: PlatformSkinType[] = ["whatsapp", "imessage", "messenger", "instagram", "discord"];
export const EPISODE_SCENE_LIMIT = 12;

export interface EpisodeFact {
  id: string;
  text: string;
  knownBy: string[];
}
export interface ViewerReplyRules {
  prompt: string;
  speaker: string;
  fallback: string;
  rules: { id: string; keyword: string; response: string; choiceId?: string }[];
}

export interface EpisodeScene {
  id: string;
  title: string;
  beat: string;
  platform: PlatformSkinType;
  castIds: string[];
  povId: string;
  reveals: string[];
  choices?: EpisodeChoice[];
  endRoute?: boolean;
  viewerReply?: ViewerReplyRules;
  sourceId?: string;
  generatedContext?: string;
  castMap?: Record<string, string>;
  start?: number;
  end?: number;
}
export interface Episode {
  id: string;
  title: string;
  premise: string;
  seasonId?: string;
  cast: Participant[];
  facts: EpisodeFact[];
  scenes: EpisodeScene[];
  updatedAt: number;
}
export interface EpisodeClip {
  id: string;
  title: string;
  session: ChatSession;
  start: number;
  end: number;
}

export function newEpisode(): Episode {
  return { id: crypto.randomUUID(), title: "Untitled episode", premise: "", cast: [], facts: [], scenes: [], updatedAt: Date.now() };
}

export function addEpisodeChat(episode: Episode, chat: ChatSession): Episode {
  if (episode.scenes.length >= EPISODE_SCENE_LIMIT || !chat.participants.length) return episode;
  const cast = [...episode.cast];
  const castMap: Record<string, string> = Object.create(null);
  for (const person of chat.participants) {
    const exact = cast.find(member => member.id === person.id);
    const sameName = cast.filter(member => member.name.trim().toLowerCase() === person.name.trim().toLowerCase());
    const matched = exact || (sameName.length === 1 && !Object.values(castMap).includes(sameName[0].id) ? sameName[0] : undefined);
    if (!matched) cast.push(person);
    castMap[person.id] = matched?.id ?? person.id;
  }
  return { ...episode, cast, scenes: [...episode.scenes, {
    id: crypto.randomUUID(), title: chat.title, beat: "", platform: chat.platform, sourceId: chat.id, castMap,
    castIds: [...new Set(Object.values(castMap))], povId: castMap[chat.povParticipantId] ?? castMap[chat.participants[0].id],
    reveals: [],
  }] };
}

export function knowledgeBefore(episode: Episode, sceneIndex: number): Map<string, Set<string>> {
  if (episode.scenes.some(scene => scene.choices?.length || scene.endRoute)) {
    return guaranteedKnowledge(episode, episode.scenes[sceneIndex]?.id);
  }
  const knowledge = new Map(episode.facts.map(fact => [fact.id, new Set(fact.knownBy)]));
  for (const scene of episode.scenes.slice(0, sceneIndex)) {
    for (const factId of scene.reveals) {
      const readers = knowledge.get(factId);
      for (const id of scene.castIds) readers?.add(id);
    }
  }
  return knowledge;
}

export function episodeSceneContext(episode: Episode, index: number): string {
  const scene = episode.scenes[index];
  const known = knowledgeBefore(episode, index);
  const facts = episode.facts.flatMap(fact => {
    const readers = scene.castIds.filter(id => known.get(fact.id)?.has(id));
    return readers.length || scene.reveals.includes(fact.id) ? [[fact.id, fact.text, readers]] : [];
  });
  const branching = episode.scenes.some(item => item.choices?.length || item.endRoute);
  const priorScenes = branching ? inspectEpisodeRoutes(episode).ordered.map(item => [item.id, item.choices, item.endRoute]) : episode.scenes.slice(0, index).map(item => item.id);
  return JSON.stringify([episode.premise, priorScenes,
    scene.title, scene.beat, scene.platform, scene.povId, scene.castIds, scene.reveals, facts,
    episode.cast.filter(person => scene.castIds.includes(person.id)).map(person => [person.id, person.name, person.personality])]);
}

export function resolveEpisodeClip(episode: Episode, scene: EpisodeScene, chats: ChatSession[]): EpisodeClip | null {
  const source = chats.find(chat => chat.id === scene.sourceId);
  if (!source) return null;
  const cast = new Map(episode.cast.map(person => [person.id, person]));
  const sharedId = (id: string) => scene.castMap && Object.hasOwn(scene.castMap, id) ? scene.castMap[id] : id;
  const participants = source.participants.map(person => {
    const id = sharedId(person.id);
    return { ...person, ...cast.get(id), id };
  });
  const povParticipantId = participants.some(person => person.id === scene.povId)
    ? scene.povId : sharedId(source.povParticipantId);
  const start = (scene.start ?? 1) - 1;
  const end = scene.end ?? source.messages.length;
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > source.messages.length || start >= end) return null;
  const people = new Map(participants.map(person => [person.id, person]));
  const messages = source.messages.map(message => {
    const senderId = sharedId(message.senderId);
    const sender = people.get(senderId);
    return { ...message, senderId, senderName: sender?.name ?? message.senderName, isMe: senderId === povParticipantId,
      color: sender?.color ?? message.color, badge: sender?.badge ?? message.badge };
  });
  const lines = new Map(messages.map(line => [line.id, line]));
  const withQuotes = messages.map(message => {
    const target = message.replyTo?.targetId ? lines.get(message.replyTo.targetId) : undefined;
    return target && message.replyTo ? { ...message, replyTo: { ...message.replyTo, senderName: target.senderName, color: target.color } } : message;
  });
  const contact = participants.find(person => person.id !== povParticipantId);
  return { id: scene.id, title: scene.title, start, end,
    session: { ...source, title: !source.isGroup && contact ? contact.name : source.title, participants, messages: withQuotes, povParticipantId } };
}

export function episodePlayback(clips: EpisodeClip[]) {
  let total = 0;
  const scenes = clips.map(clip => {
    const messages = clip.session.messages.slice(clip.start, clip.end);
    let cursor = 0;
    let voiceEnd = 0;
    const cues = messages.map((message, index) => {
      const timeline = createMessageTimeline(messages[index - 1] || null, message, index);
      const begin = cursor;
      const deliver = begin + timeline.totalMs;
      cursor = deliver + 1000 / 30 * 4;
      if (message.mediaType === "voice-note") voiceEnd = Math.max(voiceEnd, deliver + (message.voiceDurationSec || 5) * 1000);
      return { begin, deliver, timeline };
    });
    const start = total;
    const ending = Math.max(cursor, voiceEnd);
    total += ending + 1800;
    return { clip, messages, cues, start, end: total, ending };
  });
  return { scenes, total };
}

export function sampleEpisodePlayback(sequence: ReturnType<typeof episodePlayback>, time: number) {
  const sceneIndex = sequence.scenes.findIndex(scene => scene.end > time);
  const index = sceneIndex < 0 ? sequence.scenes.length - 1 : sceneIndex;
  const scene = sequence.scenes[index];
  if (!scene) return null;
  const elapsed = time - scene.start;
  const upcoming = scene.cues.findIndex(cue => cue.deliver > elapsed);
  const shown = upcoming < 0 ? scene.messages.length : upcoming;
  const cue = scene.cues[upcoming];
  const typing = cue && cue.begin <= elapsed ? sampleMessageTimeline(cue.timeline, elapsed - cue.begin) : null;
  return { scene, index, shown, typing, elapsed };
}
