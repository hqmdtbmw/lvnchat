import type { ChatSession } from "../types/chat";

export type PartOptions = { format: "continue" | "group" | "inbox"; note: string; count: number; generate: boolean; contactId?: string; label?: string };
export const partTitle = (title: string) => title.replace(/\s*\(Part\s*\d+\)$/i, "").trim();

export function storyParts(chats: ChatSession[], active: ChatSession) {
  const byId = new Map(chats.map(chat => [chat.id, chat]));
  const selected = (active.inboxPartId && byId.get(active.inboxPartId)) || active;
  let root = selected;
  const ancestry = new Set([root.id]);
  while (root.parentChatId && !ancestry.has(root.parentChatId)) {
    const parent = byId.get(root.parentChatId);
    if (!parent) break;
    root = parent;
    ancestry.add(root.id);
  }
  const included = new Set<string>([root.id]);
  const ordered = [root];
  for (let i = 0; i < ordered.length; i++) {
    const children = chats.filter(chat => !chat.inboxPartId && chat.parentChatId === ordered[i].id && !included.has(chat.id))
      .sort((a, b) => a.partNumber - b.partNumber || a.createdAt - b.createdAt);
    children.forEach(chat => { included.add(chat.id); ordered.push(chat); });
  }
  return ordered.sort((a, b) => a.partNumber - b.partNumber || a.createdAt - b.createdAt);
}

export function reorderStoryParts(order: ChatSession[], chats: ChatSession[]) {
  if (new Set(order.map(chat => chat.id)).size !== order.length) throw new Error("Part order contains duplicates.");
  const changes: ChatSession[] = [];
  const plannedParts = Math.max(order.length, ...order.map(chat => chat.plannedParts ?? 1));
  order.forEach((part, index) => {
    const previous = order[index - 1]?.id;
    const common = { partNumber: index + 1, parentChatId: previous, plannedParts };
    const attachments = chats.filter(chat => chat.inboxPartId === part.id);
    for (const chat of [part, ...attachments]) {
      const title = chat.title.replace(/\(Part\s*\d+\)$/i, `(Part ${index + 1})`);
      changes.push({ ...chat, ...common, ...(chat.inboxCue && { parentChatId: part.id }), title, continuityMemory: undefined, updatedAt: Date.now() });
    }
  });
  return changes;
}

export function privateThreads(chats: ChatSession[], active: ChatSession) {
  const anchorId = active.inboxPartId || active.id;
  const siblings = chats.filter(chat => chat.inboxPartId === anchorId);
  if (!siblings.length && !active.inboxPartId && !active.inboxFolder) return [];
  return [chats.find(chat => chat.id === anchorId && !chat.isGroup), ...siblings].filter((chat): chat is ChatSession => !!chat);
}
export function futureReferences(chats: ChatSession[], active: ChatSession) {
  const parts = storyParts(chats, active);
  const ordered = parts.flatMap((part, i) => [part, ...chats.filter(chat => chat.inboxPartId === part.id)].map(chat => ({ chat, part: i })));
  const origins = new Map(ordered.flatMap(({ chat, part }) => chat.messages.map((line, index) => [line.id, { chat, part, index }] as const)));
  return ordered.flatMap(({chat, part}) => chat.messages.flatMap((line, index) => {
    const ref = line.forwardedFromId || line.replyTo?.targetId;
    const source = ref && origins.get(ref);
    if (!source || source.part <= part) return [];
    return [{chat, index, source, line}];
  }));
}
