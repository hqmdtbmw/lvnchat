import { useState } from "react";
import type { ChatSession } from "../types/chat";
import { Modal } from "./Modal";
import { Select } from "./Select";

export function MessageEvidenceDialog({ chats, chat, messageId, mode, onClose, onJump, onSchedule }: {
  chats: ChatSession[]; chat: ChatSession; messageId: string; mode: "evidence" | "cue"; onClose: () => void;
  onJump: (id: string, count: number) => void; onSchedule: (person: string, text: string) => Promise<void>;
}) {
  const line = chat.messages.find(message => message.id === messageId);
  const contacts = chat.participants.filter(person => person.id !== chat.povParticipantId);
  const [person, setPerson] = useState(line?.privateIdea?.senderId || contacts[0]?.id || "");
  const [text, setText] = useState(line?.privateIdea?.text || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!line) return null;
  const reference = line.forwardedFromId || line.replyTo?.targetId;
  const source = reference && [chat, ...chats].find(story => story.messages.some(message => message.id === reference));
  const index = source ? source.messages.findIndex(message => message.id === reference) : -1;
  const original = source && source.messages[index];
  const title = mode === "cue" ? "Schedule private message" : "Message evidence";
  return <Modal label={title} onClose={onClose} locked={busy} className="action-dialog">
    <div className="dialog-content episode-fields"><h2>{title}</h2><blockquote>{line.senderName} · {line.text}</blockquote>
      {mode === "cue" ? <form className="episode-fields" onSubmit={async e => {
        e.preventDefault(); if (busy || !text.trim()) return;
        setBusy(true); try { await onSchedule(person, text.trim()); } catch (err) { setError(err instanceof Error ? err.message : "Could not schedule this message."); } finally { setBusy(false); }
      }}>
        <label>From<Select label="Private sender" value={person} options={contacts.map(p => ({value:p.id,label:p.name}))} onChange={setPerson}/></label>
        <label>Private message<textarea required maxLength={1200} value={text} onChange={e => setText(e.target.value)}/></label>
        <small>This appears in the inbox when playback reaches the selected group message.</small>
        {error && <p role="alert">{error}</p>}<button className="primary-button" disabled={busy || !person || !text.trim()}>Schedule</button>
      </form> : <>
        <p>{chat.isGroup ? "Group conversation" : "Private conversation"} · {chat.participants.map(p => p.name).join(", ")}</p>
        {source && original ? <><strong>{line.forwardedFromId ? "Forwarded from" : "Quoted from"} {source.title}</strong><p>{original.senderName} · {original.text || original.mediaType}</p>
          <button className="secondary-button" onClick={() => onJump(source.id, index + 1)}>Open source message</button></>
          : <p>{reference ? "The linked source is unavailable in this workspace." : "This line has no linked quote or forward. Review the earlier dialogue to check what this speaker witnessed."}</p>}
      </>}
      <button className="secondary-button" disabled={busy} onClick={onClose}>Close</button>
    </div>
  </Modal>;
}
