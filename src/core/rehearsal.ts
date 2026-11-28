import type { ChatMessage } from "../types/chat";

export interface SceneRange {
  firstId: string;
  lastId: string;
}

export function resolveSceneRange(messages: ChatMessage[], range: SceneRange) {
  const start = messages.findIndex(message => message.id === range.firstId);
  const last = messages.findIndex(message => message.id === range.lastId);
  if (start < 0 || last < start) return null;
  return { start, end: last + 1 };
}

export function parseTimingOverride(value: string): number | undefined | null {
  if (!value.trim()) return undefined;
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds >= 0 && seconds <= 120 ? Math.round(seconds * 1000) : null;
}

export function canRepeatScene(elapsedMs: number, finalVoicePlaying: boolean): boolean {
  return elapsedMs >= 900 && (!finalVoicePlaying || elapsedMs >= 30000);
}
