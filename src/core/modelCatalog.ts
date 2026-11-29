import { DEFAULT_MODELS, providerForKey } from "./aiProvider";

export type ChatModel = { value: string; label: string };
type AdvertisedModel = {
  id?: string; name?: string; displayName?: string; active?: boolean;
  supportedGenerationMethods?: string[]; supported_parameters?: string[];
  architecture?: { output_modalities?: string[] };
};

const endpoints = {
  gemini: "https://generativelanguage.googleapis.com/v1beta/models",
  openai: "https://api.openai.com/v1/models",
  groq: "https://api.groq.com/openai/v1/models",
  openrouter: "https://openrouter.ai/api/v1/models/user",
};
const unavailable = /(?:^|[\W_])(?:whisper|tts|audio|image|vision-preview|video|realtime|embed\w*|moderation|transcribe|rerank|dall-e|computer-use|guard|robotics|native)(?:[\W_]|$)/i;
let cache: { key: string; until: number; models: ChatModel[] } | undefined;

export async function getChatModels(rawKey: string, signal?: AbortSignal, refresh = false): Promise<ChatModel[]> {
  const key = rawKey.trim();
  if (!key) return [];
  if (!refresh && cache?.key === key && cache.until > Date.now()) return cache.models;
  const provider = providerForKey(key);
  const deadline = AbortSignal.timeout(12000);
  const cancel = signal ? AbortSignal.any([signal, deadline]) : deadline;
  const models = new Map<string, ChatModel>();
  let pageToken = "";
  for (let page = 0; page < 5; page++) {
    const url = new URL(endpoints[provider]);
    if (provider === "gemini") {
      url.searchParams.set("pageSize", "100");
      if (pageToken) url.searchParams.set("pageToken", pageToken);
    }
    let response: Response;
    try {
      response = await fetch(url, { headers: provider === "gemini" ? { "x-goog-api-key": key } : { Authorization: `Bearer ${key}` }, signal: cancel });
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new Error("Could not load models. Check your connection and try again.");
    }
    if ([401, 403].includes(response.status)) throw new Error("The provider could not authorize this key. Check the key and its permissions.");
    if (!response.ok) throw new Error(`The provider couldn’t list models (HTTP ${response.status}). Try again.`);
    const body = await response.json() as { models?: AdvertisedModel[]; data?: AdvertisedModel[]; nextPageToken?: string };
    for (const item of (provider === "gemini" ? body.models : body.data) ?? []) {
      const id = provider === "gemini" ? item.name?.replace(/^models\//, "") : item.id;
      const textCapable = item.architecture?.output_modalities?.includes("text") ?? true;
      if (!id || item.active === false || !textCapable || unavailable.test(id)) continue;
      if (provider === "gemini" && (!/^gemini-|^gemma-/i.test(id) || !item.supportedGenerationMethods?.includes("generateContent"))) continue;
      if (provider === "openai" && !/^(?:gpt-|o[1-9]|ft:gpt-)/i.test(id)) continue;
      if (provider === "openrouter" && item.supported_parameters && !item.supported_parameters.includes("response_format") && id !== "openrouter/free") continue;
      const fallback = id.split("/").at(-1)!.split("-").map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
      models.set(id, { value: id, label: (provider === "gemini" ? item.displayName : item.name) || fallback });
    }
    pageToken = provider === "gemini" ? body.nextPageToken || "" : "";
    if (!pageToken) break;
  }
  if (!models.size) throw new Error("This key did not list any compatible chat models.");
  const ordered = [...models.values()].sort((a, b) =>
    Number(b.value === DEFAULT_MODELS[provider]) - Number(a.value === DEFAULT_MODELS[provider]) || a.label.localeCompare(b.label, undefined, { numeric: true }));
  if (!cancel.aborted) cache = { key, until: Date.now() + 3 * 60_000, models: ordered };
  return ordered;
}
