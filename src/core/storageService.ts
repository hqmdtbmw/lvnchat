import type { Season } from "./season";
// ============================================================================
// LvnChat Studio - Persistent Local-First Storage Service (IndexedDB v2 Blobs)
// ============================================================================

import type { Episode } from "./episode";
import type { ChatSession, Participant } from "../types/chat";

const DB_NAME = "LvnChatStudioDB";
const DB_VERSION = 2;
const STORE_NAME = "chat_sessions";
const META_STORE = "app_metadata";
const MEDIA_STORE = "media_blobs";
const CHARACTER_STORE = "saved_characters";
const LS_FALLBACK_KEY = "lvnchat_sessions_backup";
const BLOB_REF_PREFIX = "idb-blob://";
const BLOB_OFFLOAD_MIN_BYTES = 16 * 1024; // Offload data URLs > 16 KB into media_blobs

let dbInstance: IDBDatabase | null = null;

async function getDB(): Promise<IDBDatabase> {
  if (dbInstance) return dbInstance;
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !window.indexedDB) {
      reject(new Error("IndexedDB not supported in this environment."));
      return;
    }
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("updatedAt", "updatedAt", { unique: false });
        store.createIndex("parentChatId", "parentChatId", { unique: false });
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains(MEDIA_STORE)) {
        db.createObjectStore(MEDIA_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(CHARACTER_STORE)) {
        const charStore = db.createObjectStore(CHARACTER_STORE, {
          keyPath: "id",
        });
        charStore.createIndex("savedAt", "savedAt", { unique: false });
      }
    };

    request.onsuccess = () => {
      dbInstance = request.result;
      resolve(dbInstance);
    };

    request.onerror = () => {
      reject(request.error);
    };
  });
}

// ---- BLOB OFFLOAD / HYDRATION HELPERS ----

function fastHash(str: string): string {
  let h1 = 0xdeadbeef ^ str.length;
  let h2 = 0x41c6ce57 ^ str.length;
  const step = Math.max(1, Math.floor(str.length / 512));
  for (let i = 0; i < str.length; i += step) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16)}${(h1 >>> 0).toString(16)}-${str.length}`;
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const comma = dataUrl.indexOf(",");
    if (comma < 0) return null;
    const header = dataUrl.slice(0, comma);
    const mimeMatch = header.match(/data:([^;]+)/);
    const mimeType = mimeMatch ? mimeMatch[1] : "application/octet-stream";
    const isBase64 = header.includes(";base64");
    const raw = dataUrl.slice(comma + 1);
    if (!isBase64) {
      return new Blob([decodeURIComponent(raw)], { type: mimeType });
    }
    const binary = atob(raw);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: mimeType });
  } catch {
    return null;
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error || new Error("Blob read failed"));
    reader.readAsDataURL(blob);
  });
}

interface StoredMediaRecord {
  id: string;
  blob: Blob;
  updatedAt: number;
}

function extractMediaFromSession(session: ChatSession): {
  dehydrated: ChatSession;
  blobs: StoredMediaRecord[];
} {
  const blobs: StoredMediaRecord[] = [];
  const seen = new Set<string>();
  const now = Date.now();

  const maybeOffload = (val?: string): string | undefined => {
    if (!val || !val.startsWith("data:") || val.length < BLOB_OFFLOAD_MIN_BYTES) {
      return val;
    }
    const id = fastHash(val);
    if (!seen.has(id)) {
      const blob = dataUrlToBlob(val);
      if (!blob) return val;
      seen.add(id);
      blobs.push({ id, blob, updatedAt: now });
    }
    return `${BLOB_REF_PREFIX}${id}`;
  };

  const dehydrated: ChatSession = {
    ...session,
    wallpaperImage: maybeOffload(session.wallpaperImage),
    participants: session.participants.map((p) => ({
      ...p,
      avatarDataUrl: maybeOffload(p.avatarDataUrl),
    })),
    messages: session.messages.map((m) => ({
      ...m,
      mediaUrl: maybeOffload(m.mediaUrl),
      voiceAudioUrl: maybeOffload(m.voiceAudioUrl),
    })),
  };

  return { dehydrated, blobs };
}

async function hydrateSessionMedia(
  db: IDBDatabase,
  session: ChatSession,
): Promise<ChatSession> {
  const refIds = new Set<string>();
  const collect = (val?: string) => {
    if (val && val.startsWith(BLOB_REF_PREFIX)) {
      refIds.add(val.slice(BLOB_REF_PREFIX.length));
    }
  };

  collect(session.wallpaperImage);
  for (const p of session.participants) collect(p.avatarDataUrl);
  for (const m of session.messages) {
    collect(m.mediaUrl);
    collect(m.voiceAudioUrl);
  }

  if (refIds.size === 0) return session;

  const resolved = new Map<string, string>();
  const records = await new Promise<Array<StoredMediaRecord | undefined>>(
    (resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, "readonly");
      const store = tx.objectStore(MEDIA_STORE);
      const ids = Array.from(refIds);
      const out: Array<StoredMediaRecord | undefined> = new Array(ids.length);
      let remaining = ids.length;
      ids.forEach((id, idx) => {
        const req = store.get(id);
        req.onsuccess = () => {
          out[idx] = req.result as StoredMediaRecord | undefined;
          remaining--;
          if (remaining === 0) resolve(out);
        };
        req.onerror = () => reject(req.error);
      });
      tx.onabort = () => reject(tx.error || new Error("Media read aborted"));
    },
  );

  for (const rec of records) {
    if (rec?.blob) {
      try {
        resolved.set(rec.id, await blobToDataUrl(rec.blob));
      } catch {
        // leave unresolved if corrupted
      }
    }
  }

  const restore = (val?: string): string | undefined => {
    if (!val || !val.startsWith(BLOB_REF_PREFIX)) return val;
    const id = val.slice(BLOB_REF_PREFIX.length);
    return resolved.get(id) ?? undefined;
  };

  return {
    ...session,
    wallpaperImage: restore(session.wallpaperImage),
    participants: session.participants.map((p) => ({
      ...p,
      avatarDataUrl: restore(p.avatarDataUrl),
    })),
    messages: session.messages.map((m) => ({
      ...m,
      mediaUrl: restore(m.mediaUrl),
      voiceAudioUrl: restore(m.voiceAudioUrl),
    })),
  };
}

// ---- FALLBACK LOCALSTORAGE METHODS (only used when IndexedDB is unavailable) ----

function getFallbackSessions(): ChatSession[] {
  try {
    const raw = localStorage.getItem(LS_FALLBACK_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveFallbackSessions(sessions: ChatSession[]): void {
  try {
    localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(sessions));
  } catch (err) {
    throw new Error(
      "Could not save this chat: browser storage is unavailable or full.",
      { cause: err },
    );
  }
}

// ---- PUBLIC PERSISTENT API ----

export async function getSeasons(): Promise<Season[]> {
  const db = await getDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(META_STORE, "readonly");
    const request = tx.objectStore(META_STORE).getAll(IDBKeyRange.bound("season:", "season:\uffff"));
    request.onsuccess = () => resolve((request.result as { value: Season }[]).map(row => row.value).sort((a, b) => b.updatedAt - a.updatedAt));
    request.onerror = () => reject(request.error);
  });
}

export async function saveSeason(season: Season): Promise<void> {
  const db = await getDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(META_STORE, "readwrite");
    tx.objectStore(META_STORE).put({ key: `season:${season.id}`, value: season });
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error("Season save cancelled."));
    tx.onerror = () => reject(tx.error ?? new Error("Season save failed."));
  });
}

export async function getEpisodes(): Promise<Episode[]> {
  const db = await getDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(META_STORE, "readonly");
    const request = tx.objectStore(META_STORE).getAll(IDBKeyRange.bound("episode:", "episode:\uffff"));
    request.onsuccess = () => resolve((request.result as { value: Episode }[]).map(row => row.value).sort((a, b) => b.updatedAt - a.updatedAt));
    request.onerror = () => reject(request.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function saveEpisode(episode: Episode, chats: ChatSession[] = []): Promise<void> {
  const db = await getDB();
  const records = chats.map(extractMediaFromSession);
  return new Promise((resolve, reject) => {
    const tx = db.transaction([META_STORE, STORE_NAME, MEDIA_STORE], "readwrite");
    tx.objectStore(META_STORE).put({ key: `episode:${episode.id}`, value: episode });
    for (const { dehydrated, blobs } of records) {
      tx.objectStore(STORE_NAME).add(dehydrated);
      for (const record of blobs) tx.objectStore(MEDIA_STORE).put(record);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Episode save failed."));
    tx.onabort = () => reject(tx.error ?? new Error("Episode save was cancelled."));
  });
}

export async function saveChatSession(session: ChatSession): Promise<void> {
  return saveChatSessions([session]);
}

export async function saveChatSessions(sessions: ChatSession[]): Promise<void> {
  const updated = sessions.map(session => ({ ...session, updatedAt: Date.now() }));
  let db: IDBDatabase;
  try {
    db = await getDB();
  } catch {
    const list = getFallbackSessions();
    const changes = new Map(updated.map(chat => [chat.id, chat]));
    saveFallbackSessions([...changes.values(), ...list.filter(chat => !changes.has(chat.id))]);
    return;
  }
  const records = updated.map(extractMediaFromSession);
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_NAME, MEDIA_STORE], "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const mediaStore = tx.objectStore(MEDIA_STORE);
    for (const { dehydrated, blobs } of records) {
      for (const record of blobs) mediaStore.put(record);
      store.put(dehydrated);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error("Storage write failed."));
    tx.onabort = () => reject(tx.error || new Error("Storage transaction aborted."));
  });
}

export async function getAllChatSessions(): Promise<ChatSession[]> {
  try {
    const db = await getDB();
    const rawList = await new Promise<ChatSession[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const results: ChatSession[] = req.result || [];
        results.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        resolve(results);
      };
      req.onerror = () => reject(req.error);
      tx.onabort = () =>
        reject(tx.error || new Error("Storage transaction aborted."));
    });
    return await Promise.all(rawList.map((s) => hydrateSessionMedia(db, s)));
  } catch {
    const fallback = getFallbackSessions();
    fallback.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    return fallback;
  }
}

export async function getChatSession(
  id: string,
): Promise<ChatSession | undefined> {
  try {
    const db = await getDB();
    const raw = await new Promise<ChatSession | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result || undefined);
      req.onerror = () => reject(req.error);
      tx.onabort = () =>
        reject(tx.error || new Error("Storage transaction aborted."));
    });
    return raw ? await hydrateSessionMedia(db, raw) : undefined;
  } catch {
    const list = getFallbackSessions();
    return list.find((s) => s.id === id);
  }
}

export async function deleteChatSession(id: string): Promise<void> {
  try {
    const db = await getDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(id);
      tx.oncomplete = () => resolve();
      req.onerror = () => reject(req.error);
      tx.onabort = () =>
        reject(tx.error || new Error("Storage transaction aborted."));
    });
  } catch {
    const list = getFallbackSessions().filter((s) => s.id !== id);
    saveFallbackSessions(list);
  }
}

// ---- CHARACTER VAULT (Reusable Cast Across Stories) ----

export interface SavedCharacterEntry {
  id: string;
  participant: Participant;
  savedAt: number;
}

const LS_CHAR_VAULT_KEY = "lvnchat_character_vault_v1";

export async function getSavedCharacters(): Promise<SavedCharacterEntry[]> {
  try {
    const db = await getDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(CHARACTER_STORE, "readonly");
      const store = tx.objectStore(CHARACTER_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = (req.result || []) as SavedCharacterEntry[];
        list.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
      tx.onabort = () => reject(tx.error || new Error("Vault read aborted."));
    });
  } catch {
    try {
      const raw = localStorage.getItem(LS_CHAR_VAULT_KEY);
      return raw ? (JSON.parse(raw) as SavedCharacterEntry[]) : [];
    } catch {
      return [];
    }
  }
}

export async function saveCharacterToVault(
  participant: Participant,
): Promise<SavedCharacterEntry> {
  const entry: SavedCharacterEntry = {
    id: `vault-${participant.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now()}`,
    participant: { ...participant },
    savedAt: Date.now(),
  };
  try {
    const db = await getDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(CHARACTER_STORE, "readwrite");
      tx.objectStore(CHARACTER_STORE).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error("Vault save aborted."));
    });
    return entry;
  } catch {
    try {
      const existing = await getSavedCharacters();
      localStorage.setItem(
        LS_CHAR_VAULT_KEY,
        JSON.stringify([entry, ...existing].slice(0, 40)),
      );
    } catch {
      // ignore fallback quota
    }
    return entry;
  }
}

export async function deleteCharacterFromVault(id: string): Promise<void> {
  try {
    const db = await getDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(CHARACTER_STORE, "readwrite");
      tx.objectStore(CHARACTER_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error("Vault delete aborted."));
    });
  } catch {
    try {
      const existing = await getSavedCharacters();
      localStorage.setItem(
        LS_CHAR_VAULT_KEY,
        JSON.stringify(existing.filter((c) => c.id !== id)),
      );
    } catch {
      // ignore
    }
  }
}

// ---- JSON EXPORT & IMPORT (Cross-device portability) ----

export function exportChatToJson(session: ChatSession): void {
  const json = JSON.stringify(session, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const slug = session.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  a.download = `${slug || "lvnchat"}-part${session.partNumber || 1}.lvnchat.json`;
  a.href = url;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function importChatFromJsonFile(file: File): Promise<ChatSession> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const content = e.target?.result as string;
        const parsed: ChatSession = JSON.parse(content);
        if (
          !parsed.id ||
          typeof parsed.title !== "string" ||
          !Array.isArray(parsed.messages) ||
          !Array.isArray(parsed.participants) ||
          !parsed.participants.length ||
          !parsed.participants.every(
            (p) =>
              typeof p.id === "string" &&
              typeof p.name === "string" &&
              typeof p.color === "string",
          ) ||
          !parsed.participants.some((p) => p.id === parsed.povParticipantId) ||
          !parsed.messages.every(
            (m) =>
              typeof m.id === "string" &&
              typeof m.text === "string" &&
              typeof m.time === "string" &&
              ["chat", "system", "call-alert", "battery-alert"].includes(
                m.type,
              ) &&
              (m.type === "system" ||
                parsed.participants.some((p) => p.id === m.senderId)),
          )
        ) {
          throw new Error("Invalid LvnChat project file format.");
        }
        // Give it a fresh ID so it doesn't overwrite accidentally unless intentional
        parsed.id = `imported-${Date.now()}`;
        parsed.updatedAt = Date.now();
        await saveChatSession(parsed);
        resolve(parsed);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(new Error("Failed to read file."));
    reader.readAsText(file);
  });
}
