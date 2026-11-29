/** Shared transport for stories, sequels and live conversation. No template fallback. */
export type AiProvider = "gemini" | "openai" | "groq" | "openrouter";
export class AiError extends Error {
  code: string; status: number;
  constructor(message: string, code = "request", status = 0) { super(message); this.code = code; this.status = status; }
}
export const DEFAULT_MODELS = { gemini: "gemini-3.1-flash-lite", openai: "gpt-4o-mini", groq: "llama-3.3-70b-versatile", openrouter: "openrouter/free" };
export function providerForKey(key: string): AiProvider {
  if (key.trim().startsWith("sk-or-")) return "openrouter";
  return key.startsWith("gsk_") ? "groq" : key.startsWith("sk-") ? "openai" : "gemini";
}
export function getStoredGeminiApiKey(): string {
  try {
    return localStorage.getItem("lvnchat_gemini_api_key")?.trim() || "";
  } catch {
    return "";
  }
}
export function setStoredGeminiApiKey(key: string): void {
  if (key.trim()) localStorage.setItem("lvnchat_gemini_api_key", key.trim());
  else localStorage.removeItem("lvnchat_gemini_api_key");
}
export function getModel(provider: AiProvider): string {
  try {
    const m = localStorage.getItem(`lvnchat_model_${provider}`)?.trim();
    return m || DEFAULT_MODELS[provider];
  }
  catch { return DEFAULT_MODELS[provider]; }
}
export function setModel(provider: AiProvider, model: string): void {
  if (model.trim()) localStorage.setItem(`lvnchat_model_${provider}`, model.trim());
  else localStorage.removeItem(`lvnchat_model_${provider}`);
}
export interface AiRequest { system: string; input: unknown; maxTokens: number; signal?: AbortSignal; temperature?: number; model?: string; }
export interface AiResult { value: unknown; provider: AiProvider; model: string; inputTokens: number; outputTokens: number; }
const pause = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  const abort = () => { clearTimeout(timer); reject(new AiError("Generation cancelled.", "cancelled")); };
  const timer = setTimeout(() => { signal?.removeEventListener("abort", abort); resolve(); }, ms);
  if (signal?.aborted) abort(); else signal?.addEventListener("abort", abort, { once: true });
});
async function requestSingleModel(request: AiRequest, key = getStoredGeminiApiKey()): Promise<AiResult> {
  key = key.trim();
  if (!key) throw new AiError("Connect an AI provider in Settings to generate stories or replies. Saved stories and manual editing work offline.", "configuration");
  const provider = providerForKey(key), model = request.model?.trim() || getModel(provider);
  const isGemini = provider === "gemini";
  const url = isGemini
    ? `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`
    : provider === "openrouter" ? "https://openrouter.ai/api/v1/chat/completions"
    : provider === "groq" ? "https://api.groq.com/openai/v1/chat/completions" : "https://api.openai.com/v1/chat/completions";
  const system = request.system + "\nReturn only a JSON object.";
  const body = isGemini ? {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts: [{ text: JSON.stringify(request.input) }] }],
    generationConfig: { temperature: request.temperature ?? 0.7, responseMimeType: "application/json", maxOutputTokens: request.maxTokens,
      ...(model === "gemini-2.5-flash" ? { thinkingConfig: { thinkingBudget: 512 } } : {}) },
  } : {
    model, ...(!(provider === "openai" && /^(?:gpt-5|o[1-9])/.test(model)) ? { temperature: request.temperature ?? 0.7 } : {}),
    ...(provider === "openrouter" ? { max_tokens: request.maxTokens, provider: { require_parameters: true } } : { max_completion_tokens: request.maxTokens }),
    response_format: { type: "json_object" },
    messages: [{ role: "system", content: system }, { role: "user", content: JSON.stringify(request.input) }],
  };
  for (let attempt = 0; attempt < 3; attempt++) {
    if (request.signal?.aborted) throw new AiError("Generation cancelled.", "cancelled");
    const timeout = new AbortController();
    const timer = setTimeout(() => timeout.abort(), 45000);
    const signal = request.signal ? AbortSignal.any([request.signal, timeout.signal]) : timeout.signal;
    let response: Response;
    let data: any;
    try {
      response = await fetch(url, { method: "POST", signal,
        headers: { "Content-Type": "application/json", ...(isGemini ? { "x-goog-api-key": key } : { Authorization: `Bearer ${key}` }) },
        body: JSON.stringify(body) });
      data = await response.json().catch(() => null);
    } catch {
      if (request.signal?.aborted) throw new AiError("Generation cancelled.", "cancelled");
      // Do not automatically duplicate a request after an ambiguous network failure.
      throw new AiError(timeout.signal.aborted ? "The AI request timed out. Please retry." : "Could not reach the AI provider. Check your connection and retry.", "network");
    } finally { clearTimeout(timer); }
    if (!response.ok) {
      const quotaDetails = Array.isArray(data?.error?.details) ? data.error.details : [];
      const dailyQuota = quotaDetails.some((d: any) => Array.isArray(d.violations) && d.violations.some((v: any) => /perday|daily/i.test(`${v.quotaId || ""} ${v.description || ""}`)));
      if (response.status === 429 && dailyQuota) throw new AiError(`${provider}: the daily quota for ${model} is exhausted. Choose an available model in Settings or wait for the provider's quota reset.`, "quota", 429);
      if ((response.status === 429 || response.status >= 500) && attempt < 2) {
        const retryHeader = response.headers.get("retry-after");
        const retrySeconds = retryHeader && Number.isNaN(Number(retryHeader))
          ? Math.max(0, (Date.parse(retryHeader) - Date.now()) / 1000) : Number(retryHeader);
        if (retrySeconds > 5) throw new AiError(`${provider} asked to wait ${Math.ceil(retrySeconds)} seconds before retrying. Your request is preserved.`, "retry-later", response.status);
        await pause(retrySeconds > 0 ? retrySeconds * 1000 : 500 * 2 ** attempt, request.signal);
        continue;
      }
      const detail = response.status === 401 || response.status === 403 ? "Check your API key and permissions."
        : response.status === 429 || response.status === 402 ? "Check your quota or credits, then retry."
        : response.status === 404 ? "This model is unavailable for your account. Select a supported model in Settings."
        : response.status === 503 ? "The model is experiencing high demand. Try again later or choose another available model."
        : "The provider rejected the request. Check your model settings or retry later.";
      // Never echo provider bodies: they can contain keys, prompts, or other private data.
      throw new AiError(`${provider} returned HTTP ${response.status}. ${detail}`, "provider", response.status);
    }
    const candidate = data?.candidates?.[0], choice = data?.choices?.[0];
    const finish = isGemini ? candidate?.finishReason : choice?.finish_reason;
    if (finish === "MAX_TOKENS" || finish === "length") throw new AiError("The response exceeded its output budget. Try a shorter story.", "truncated");
    if (data?.promptFeedback?.blockReason || choice?.message?.refusal || (finish && !["STOP", "stop"].includes(finish)))
      throw new AiError("The provider could not complete this request. Try rephrasing it.", "refusal");
    const raw = isGemini ? candidate?.content?.parts?.filter((p: any) => !p.thought && typeof p.text === "string").map((p: any) => p.text).join("") : choice?.message?.content;
    if (typeof raw !== "string" || !raw.trim()) throw new AiError("The provider returned no text. Please retry.", "empty");
    let value: unknown;
    try { value = JSON.parse(raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")); }
    catch { throw new AiError("The provider returned invalid JSON. Please retry.", "invalid-json"); }
    return { value, provider, model: provider === "openrouter" && typeof data.model === "string" ? data.model : model,
      inputTokens: data?.usageMetadata?.promptTokenCount ?? data?.usage?.prompt_tokens ?? 0,
      outputTokens: (data?.usageMetadata?.candidatesTokenCount ?? data?.usage?.completion_tokens ?? 0) + (data?.usageMetadata?.thoughtsTokenCount ?? 0) };
  }
  throw new AiError("AI provider unavailable.");
}
/** Discover only provider-advertised text Flash models; never guess model names or switch providers. */
export async function discoverGeminiModels(key: string, signal?: AbortSignal): Promise<string[]> {
  const timeout = AbortSignal.timeout(8000);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const models: string[] = [];
  let pageToken = "";
  for (let page = 0; page < 3; page++) {
    const url = new URL("https://generativelanguage.googleapis.com/v1beta/models");
    url.searchParams.set("pageSize", "100");
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    const response = await fetch(url.toString(), { headers: { "x-goog-api-key": key }, signal: combined });
    if (!response.ok) return [];
    const body = await response.json();
    if (!Array.isArray(body.models)) return [];
    for (const item of body.models) {
      if (typeof item.name !== "string" || !Array.isArray(item.supportedGenerationMethods) || !item.supportedGenerationMethods.includes("generateContent")) continue;
      const name = item.name.replace(/^models\//, "");
      if (/^gemini-[a-z0-9.-]*flash[a-z0-9.-]*$/.test(name) && !/preview|image|tts|audio|robot|omni/.test(name)) models.push(name);
    }
    pageToken = typeof body.nextPageToken === "string" ? body.nextPageToken : "";
    if (!pageToken) break;
  }
  const preferred = ["gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-flash-lite-latest"];
  return [...new Set(models)].sort((a,b) => {
    // Keep preferred stable models first
    const aPref = preferred.indexOf(a), bPref = preferred.indexOf(b);
    if (aPref !== -1 && bPref !== -1) return aPref - bPref;
    if (aPref !== -1) return -1;
    if (bPref !== -1) return 1;
    const lite = Number(a.includes("lite")) - Number(b.includes("lite"));
    return lite || b.localeCompare(a, undefined, { numeric: true });
  });
}

export async function requestJson(request: AiRequest, key = getStoredGeminiApiKey()): Promise<AiResult> {
  key = key.trim();
  try { return await requestSingleModel(request, key); }
  catch (original) {
    // Auth, quota, refusal, invalid output and ambiguous network failures do not trigger model switching.
    if (providerForKey(key) !== "gemini" || !(original instanceof AiError) || original.code !== "provider" || ![404, 503].includes(original.status)) throw original;
    let candidates: string[];
    try { candidates = await discoverGeminiModels(key, request.signal); }
    catch { if (request.signal?.aborted) throw new AiError("Generation cancelled.", "cancelled"); throw original; }
    const selected = request.model?.trim() || getModel("gemini");
    for (const model of candidates.filter(m => m !== selected).slice(0, 2)) {
      try { return await requestSingleModel({ ...request, model }, key); }
      catch (error) {
        if (!(error instanceof AiError) || ![404, 503].includes(error.status)) throw error;
      }
    }
    throw new AiError(`${original.message} Automatic recovery found no responding compatible model. Your request was not replaced with template output.`, original.code, original.status);
  }
}

export async function verifyGeminiApiKey(key: string, model?: string): Promise<{ valid: boolean; status: number; message: string }> {
  try {
    const result = await requestSingleModel({ system: 'Return {"ok":true}.', input: "Connection check", maxTokens: 1024, temperature: 0, model }, key);
    if (!(result.value as {ok?: boolean})?.ok) throw new AiError("Unexpected connection-check response.");
    return { valid: true, status: 200, message: `Connected to ${result.provider} (${result.model}).` };
  } catch (error) { return { valid: false, status: error instanceof AiError ? error.status : 0, message: error instanceof Error ? error.message : "Connection failed." }; }
}
