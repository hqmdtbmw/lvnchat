import type { ChatMessage, ChatSession } from "../types/chat";
import { getStoredGeminiApiKey, providerForKey } from "./aiProvider";

export const imageStyles = [
  { value: "photo", label: "Natural photo", prompt: "Unposed phone photograph, realistic materials, natural light and everyday composition." },
  { value: "cinematic", label: "Cinematic still", prompt: "Cinematic still, believable production design, controlled lighting, deliberate framing." },
  { value: "illustration", label: "Illustration", prompt: "Hand-drawn editorial illustration, expressive lines, textured color." },
  { value: "comic", label: "Comic art", prompt: "One comic panel with clear silhouettes, expressive action and bold inking. No speech balloons unless requested." },
  { value: "custom", label: "Custom style", prompt: "" },
] as const;

export type ImageStyle = typeof imageStyles[number]["value"];
export type ImageProvider = "pollinations" | "gemini";
export type ImageRatio = "1:1" | "3:4" | "4:3";
export type ChatImageTarget = { sessionId: string; message?: ChatMessage; caption?: string };
export type ChatImageDraft = { dataUrl: string; caption: string; senderId: string; askForReply?: boolean };
export type ImageRequest = { provider: ImageProvider; key: string; prompt: string; style: ImageStyle; ratio: ImageRatio; context?: string };

export const imageProviders = [
  { value: "pollinations", label: "Pollinations · FLUX Schnell" },
  { value: "gemini", label: "Gemini · Nano Banana 2 Lite" },
] as const;
const allowedMime = new Set(["image/jpeg", "image/png", "image/webp"]);
const maxUploadBytes = 12 * 1024 * 1024;

export function requestsImageBeat(value: string) {
  return value.split(/[.!?;]+/).some(line =>
    /\b(?:photo|image|picture|screenshot|selfie|meme|visual proof)\b/i.test(line) &&
    !/\b(?:no|never|without|don['’]t|do not|avoid)\b[^,]*\b(?:photo|image|picture|screenshot|selfie|meme|visual proof)\b/i.test(line) &&
    /\b(?:send\w*|shar\w*|attach\w*|post\w*|show\w*|includ\w*|generat\w*|add\w*|demand\w*|request\w*|need\w*)\b/i.test(line));
}

export function storedImageKey(provider: ImageProvider) {
  const saved = localStorage.getItem(`lvnchat_image_key:${provider}`)?.trim();
  if (saved) return saved;
  const existing = provider === "gemini" ? getStoredGeminiApiKey() : "";
  return existing && providerForKey(existing) === "gemini" ? existing : "";
}

export function saveImageKey(provider: ImageProvider, key: string) {
  if (key.trim()) localStorage.setItem(`lvnchat_image_key:${provider}`, key.trim());
  else localStorage.removeItem(`lvnchat_image_key:${provider}`);
}

export function composeImagePrompt(request: Pick<ImageRequest, "prompt" | "style" | "context">) {
  const description = request.prompt.trim();
  if (!description || description.length > 850) throw new Error("Describe the image in 1–850 characters.");
  const style = imageStyles.find(item => item.value === request.style)?.prompt;
  return [description, style, request.context?.trim() && `Optional fictional scene context: ${request.context.trim().slice(0, 260)}`,
    "Create one image as an attachment. No chat interface, borders, captions, or watermarks unless explicitly requested."].filter(Boolean).join("\n");
}

export function imageSceneContext(session: ChatSession, message?: ChatMessage) {
  const index = message ? session.messages.findIndex(line => line.id === message.id) : session.messages.length;
  if (index < 0) return "";
  return session.messages.slice(Math.max(0, index - 2), index + 1).filter(line => line.type === "chat" && line.text.trim())
    .map(line => `${line.senderName}: ${line.text.trim().slice(0, 90)}`).join("\n").slice(0, 260);
}

export async function prepareChatImage(blob: Blob): Promise<string> {
  if (!allowedMime.has(blob.type) || !blob.size || blob.size > maxUploadBytes) {
    throw new Error("Choose a JPEG, PNG, or WebP image under 12 MB.");
  }
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => { throw new Error("This image could not be opened."); });
    const factor = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * factor));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * factor));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("The browser could not prepare this photo.");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    let output = canvas.toDataURL("image/jpeg", .84);
    if (output.length > 540_000) output = canvas.toDataURL("image/jpeg", .66);
    if (output.length > 540_000) {
      const small = document.createElement("canvas");
      small.width = Math.max(1, Math.round(canvas.width * .75));
      small.height = Math.max(1, Math.round(canvas.height * .75));
      const resize = small.getContext("2d");
      if (resize) { resize.drawImage(canvas, 0, 0, small.width, small.height); output = small.toDataURL("image/jpeg", .65); }
    }
    return output;
  } finally { URL.revokeObjectURL(url); }
}

export async function requestChatImage(request: ImageRequest, signal?: AbortSignal, fetcher = fetch): Promise<Blob> {
  if (!request.key.trim()) throw new Error("Enter an image provider key first.");
  const prompt = composeImagePrompt(request);
  const deadline = AbortSignal.timeout(75000);
  const cancel = signal ? AbortSignal.any([signal, deadline]) : deadline;
  let response: Response;
  try {
    if (request.provider === "gemini") {
      response = await fetcher("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite-image:generateContent", {
        method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": request.key.trim() },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: {
          responseModalities: ["IMAGE"], imageConfig: { aspectRatio: request.ratio },
        } }), signal: cancel, referrerPolicy: "no-referrer",
      });
    } else {
      const [width, height] = request.ratio === "3:4" ? [576, 768] : request.ratio === "4:3" ? [768, 576] : [768, 768];
      const seed = crypto.getRandomValues(new Uint32Array(1))[0] & 0x7fffffff;
      const query = new URLSearchParams({ model: "black-forest-labs/flux.1-schnell", width: String(width), height: String(height), seed: String(seed) });
      response = await fetcher(`https://gen.pollinations.ai/image/${encodeURIComponent(prompt)}?${query}`, {
        headers: { Authorization: `Bearer ${request.key.trim()}` }, signal: cancel, referrerPolicy: "no-referrer", cache: "no-store",
      });
    }
    if (!response.ok) {
      if (response.status === 401) throw new Error("The image provider rejected the key.");
      if ([402, 403, 429].includes(response.status)) throw new Error("The provider denied access or reached a quota. Check the key, available credits, and billing settings.");
      throw new Error(`The image provider returned an error (${response.status}).`);
    }
    if (request.provider === "pollinations") {
      if (!allowedMime.has(response.headers.get("content-type")?.split(";")[0] || "")) throw new Error("The provider returned no usable image.");
      const blob = await response.blob();
      if (blob.size > maxUploadBytes || !blob.size) throw new Error("The provider returned an unsupported image size.");
      return blob;
    }
    type ImagePart = { thought?: boolean; inlineData?: { mimeType?: string; data?: string } };
    const payload = await response.json() as { candidates?: { content?: { parts?: ImagePart[] } }[] };
    const part = payload.candidates?.flatMap(candidate => candidate.content?.parts || [])
      .find(candidate => !candidate.thought && candidate.inlineData?.data && allowedMime.has(candidate.inlineData.mimeType || ""))?.inlineData;
    if (!part?.data || part.data.length > maxUploadBytes * 4 / 3 + 4) throw new Error("Gemini returned no usable image. Adjust the prompt or check the project’s image access.");
    return new Blob([Uint8Array.from(atob(part.data), digit => digit.charCodeAt(0))], { type: part.mimeType });
  } catch (error) {
    if (signal?.aborted) throw signal.reason;
    if (deadline.aborted) throw new Error("Image generation timed out. Try again when the provider is available.");
    if (error instanceof TypeError || error instanceof SyntaxError || (error instanceof DOMException && error.name === "InvalidCharacterError")) {
      throw new Error("Could not read a response from the image provider.");
    }
    throw error;
  }
}
