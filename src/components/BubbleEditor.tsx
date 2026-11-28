import { useEffect, useRef, useState } from "react";
import type { ChatMessage, Participant } from "../types/chat";
import { Select } from "./Select";

export function BubbleEditor({ message, people, onSave, onCancel, composing = false }: {
  message: ChatMessage;
  composing?: boolean;
  people: Participant[];
  onSave: (patch: Partial<ChatMessage>) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(message.text);
  const [speaker, setSpeaker] = useState(message.senderId);
  const [time, setTime] = useState(message.time);
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      field.current?.focus({ preventScroll: true });
      if (!composing) field.current?.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [composing]);
  return <form className="bubble-editor" aria-label={composing ? "New chat message" : "Edit chat message"} onSubmit={event => {
    event.preventDefault();
    const person = message.type === "chat" ? people.find(p => p.id === speaker) : undefined;
    onSave({ text: text.trim(), time, ...(person && { senderId: person.id, senderName: person.name, color: person.color, badge: person.badge }) });
  }} onKeyDown={event => {
    event.stopPropagation();
    if (event.key === "Escape") { event.preventDefault(); onCancel(); }
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); event.currentTarget.requestSubmit(); }
  }}>
    <div className="bubble-fields">
      {message.type === "chat" && (
        <label>
          Speaker
          <Select label="Speaker" value={speaker} onChange={setSpeaker}
            options={people.map(person => ({ value: person.id, label: person.name }))} />
        </label>
      )}
      <label>Time<input type="time" required value={time} onChange={e => setTime(e.target.value)} /></label>
    </div>
    <textarea ref={field} rows={3} aria-label={composing ? "Message text" : "Edit message inline"} value={text} onChange={e => setText(e.target.value)} />
    {message.mediaType === "voice-note" && (text !== message.text || speaker !== message.senderId) && <small>Audio will regenerate on playback or export.</small>}
    <div className="bubble-editor-actions"><button type="button" onClick={onCancel}>Cancel</button><button type="submit" disabled={!text.trim() && !message.mediaType}>{composing ? "Add message" : "Save"}</button></div>
  </form>;
}
