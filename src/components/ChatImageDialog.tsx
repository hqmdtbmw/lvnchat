import { useEffect, useRef, useState } from "react";
import { ImagePlus, Sparkles, Upload, X } from "lucide-react";
import type { ChatSession } from "../types/chat";
import { imageProviders, imageSceneContext, imageStyles, prepareChatImage, requestChatImage, saveImageKey, storedImageKey,
  type ChatImageDraft, type ChatImageTarget, type ImageProvider, type ImageRatio, type ImageStyle } from "../core/chatImage";
import { Modal } from "./Modal";
import { Select } from "./Select";
import "./chatImage.css";

export function ChatImageDialog({ target, chat, allowReply, onClose, onAttach }: {
  target: ChatImageTarget; chat: ChatSession; allowReply: boolean; onClose: () => void; onAttach: (draft: ChatImageDraft) => Promise<void>;
}) {
  const [mode, setMode] = useState<"upload" | "generate">(target.message?.imageIdea ? "generate" : "upload");
  const [style, setStyle] = useState<ImageStyle>("photo");
  const [ratio, setRatio] = useState<ImageRatio>("1:1");
  const [provider, setProvider] = useState<ImageProvider>(() => storedImageKey("pollinations") || !storedImageKey("gemini") ? "pollinations" : "gemini");
  const [key, setKey] = useState(() => storedImageKey(provider));
  const [remember, setRemember] = useState(false);
  const [includeContext, setIncludeContext] = useState(false);
  const [prompt, setPrompt] = useState(target.message?.imageIdea || "");
  const [caption, setCaption] = useState(target.message?.text || target.caption || "");
  const [sender, setSender] = useState(target.message?.senderId || chat.povParticipantId);
  const [askForReply, setAskForReply] = useState(false);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState<"preparing" | "generating" | "attaching">();
  const [error, setError] = useState("");
  const generation = useRef<AbortController | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const context = imageSceneContext(chat, target.message);
  useEffect(() => () => generation.current?.abort(), []);

  async function selectFile(file?: File) {
    if (!file || busy) return;
    setBusy("preparing");
    setError("");
    try { setPreview(await prepareChatImage(file)); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Could not open this image."); }
    finally { setBusy(undefined); }
  }

  async function generate() {
    if (generation.current || busy) return;
    const controller = new AbortController();
    generation.current = controller;
    setBusy("generating");
    setError("");
    try {
      const image = await requestChatImage({ provider, key, prompt, style, ratio, context: includeContext ? context : undefined }, controller.signal);
      const result = await prepareChatImage(image);
      if (controller.signal.aborted) return;
      if (remember) saveImageKey(provider, key);
      setPreview(result);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Image generation failed.");
    } finally {
      generation.current = null;
      setBusy(undefined);
    }
  }

  return <Modal label="Chat image" className="action-dialog chat-image-dialog" onClose={onClose} locked={busy === "attaching" || busy === "preparing"}>
    <div className="dialog-content episode-fields chat-image-content">
      <header className="dialog-heading"><h2><ImagePlus size={19} /> {target.message ? "Image for this message" : "Send a chat image"}</h2>
        <button className="dialog-close" type="button" aria-label="Close chat image" disabled={busy === "attaching" || busy === "preparing"} onClick={onClose}><X size={19} /></button></header>
      <div className="chat-image-tabs" role="group" aria-label="Image source">
        <button type="button" aria-pressed={mode === "upload"} disabled={!!busy} onClick={() => { setMode("upload"); setError(""); }}><Upload size={15} /> Upload</button>
        <button type="button" aria-pressed={mode === "generate"} disabled={!!busy} onClick={() => { setMode("generate"); setError(""); }}><Sparkles size={15} /> Generate</button>
      </div>
      {mode === "upload" ? <div className="chat-image-drop" onDragOver={event => event.preventDefault()} onDrop={event => {
        event.preventDefault();
        void selectFile(event.dataTransfer.files[0]);
      }} onPaste={event => {
        const file = Array.from(event.clipboardData.files).find(item => item.type.startsWith("image/"));
        if (file) { event.preventDefault(); void selectFile(file); }
      }}>
        <input type="file" hidden ref={fileInput} aria-label="Upload image for chat" accept="image/jpeg,image/png,image/webp" onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          void selectFile(file);
        }} />
        <button type="button" disabled={!!busy} onClick={() => fileInput.current?.click()}><Upload size={18} /> Choose image</button>
        <small>Drop or paste an image here. JPEG, PNG or WebP up to 12 MB.</small>
      </div> : <>
        <label>What should the image show?<textarea value={prompt} onChange={event => setPrompt(event.target.value)} rows={3} maxLength={850} disabled={!!busy}
          placeholder="A crooked tower of takeaway cups on a café counter" /></label>
        <div className="chat-image-grid">
          <label>Style<Select label="Image style" value={style} onChange={value => setStyle(value as ImageStyle)} options={imageStyles} disabled={!!busy} /></label>
          <label>Framing<Select label="Image framing" value={ratio} onChange={value => setRatio(value as ImageRatio)} options={[{ value: "1:1", label: "Square" }, { value: "3:4", label: "Portrait" }, { value: "4:3", label: "Landscape" }]} disabled={!!busy} /></label>
        </div>
        {style === "custom" && <small>Include the style, lighting, and camera angle in the description.</small>}
        {context && <label className="chat-image-check"><input type="checkbox" checked={includeContext} disabled={!!busy} onChange={event => setIncludeContext(event.target.checked)} /> Include nearby dialogue in the request</label>}
        {includeContext && context && <pre className="chat-image-context">{context}</pre>}
        <label>Provider<Select label="Image provider" value={provider} options={imageProviders} disabled={!!busy} onChange={value => {
          const next = value as ImageProvider;
          setProvider(next);
          setKey(storedImageKey(next));
          setRemember(false);
        }} /></label>
        <label>Image provider key<input type="password" value={key} onChange={event => setKey(event.target.value)} autoComplete="off" disabled={!!busy} /></label>
        <label className="chat-image-check"><input type="checkbox" checked={remember} disabled={!!busy} onChange={event => setRemember(event.target.checked)} /> Save this image key in this browser</label>
        <small>{provider === "gemini" ? <>Gemini image generation requires billed API access. <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noreferrer">Google AI Studio</a></>
          : <>Uses your Pollinations credits. Availability depends on your account. <a href="https://enter.pollinations.ai" target="_blank" rel="noreferrer">Get a key</a></>}</small>
        <div className="chat-image-buttons">
          <button type="button" className="secondary-button" disabled={!!busy || !prompt.trim() || !key.trim()} onClick={() => void generate()}><Sparkles size={15} /> {preview ? "Generate another" : "Generate image"}</button>
          {busy === "generating" && <button type="button" className="secondary-button" onClick={() => generation.current?.abort()}>Cancel generation</button>}
        </div>
      </>}
      {busy === "generating" && <p role="status">Generating one image…</p>}
      {busy === "preparing" && <p role="status">Preparing image…</p>}
      {error && <p role="alert">{error}</p>}
      {preview && <figure className="chat-image-preview"><img src={preview} alt="Image before attaching to the chat" /></figure>}
      {!target.message && <label>Send as<Select label="Send as" value={sender} options={chat.participants.map(person => ({ value: person.id, label: person.name }))} disabled={busy === "attaching"} onChange={setSender} /></label>}
      <label>Caption <small>(optional)</small><input value={caption} maxLength={1200} onChange={event => setCaption(event.target.value)} disabled={busy === "attaching"} /></label>
      {!target.message && allowReply && sender === chat.povParticipantId && !!caption.trim() && <label className="chat-image-check">
        <input type="checkbox" checked={askForReply} onChange={event => setAskForReply(event.target.checked)} disabled={busy === "attaching"} /> Ask for a live reply to the caption
      </label>}
      <footer className="chat-image-footer">
        <button type="button" className="primary-button" disabled={!preview || !sender || !!busy} onClick={async () => {
          setBusy("attaching");
          setError("");
          try { await onAttach({ dataUrl: preview, caption: caption.trim(), senderId: sender, askForReply: askForReply && !!caption.trim() }); }
          catch (failure) { setError(failure instanceof Error ? failure.message : "Could not attach this image."); }
          finally { setBusy(undefined); }
        }}>{busy === "attaching" ? "Saving…" : target.message ? "Attach to message" : "Send image"}</button>
      </footer>
    </div>
  </Modal>;
}
