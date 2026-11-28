import { useState } from "react";
import type { ChatMessage, ChatSession } from "../types/chat";
import { Select } from "./Select";
import { Modal } from "./Modal";
import { Forward, X } from "lucide-react";

export function MessageForwardDialog({ message, chats, currentId, onClose, onForward }: {
  message: ChatMessage; chats: ChatSession[]; currentId: string; onClose: () => void;
  onForward: (chatId: string, senderId: string) => Promise<void>;
}) {
  const [chatId, setChatId] = useState(currentId);
  const [senderId, setSenderId] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const chat = chats.find(item => item.id === chatId);
  const sender = chat?.participants.find(item => item.id === senderId) ?? chat?.participants.find(item => item.id === chat.povParticipantId) ?? chat?.participants[0];
  return <Modal label="Forward message" locked={sending} onClose={onClose} className="action-dialog">
    <form className="dialog-content episode-fields forward-dialog" onSubmit={async event => {
      event.preventDefault();
      if (!chat || !sender || sending) return;
      setSending(true);
      try { await onForward(chat.id, sender.id); }
      catch (failure) { setError(failure instanceof Error ? failure.message : "Could not forward the message."); }
      finally { setSending(false); }
    }}>
      <header className="dialog-heading"><h2><Forward size={18} /> Forward message</h2><button type="button" className="dialog-close" aria-label="Close forwarding" disabled={sending} onClick={onClose}><X size={18} /></button></header>
      <p className="forward-preview">{message.text || message.voiceTranscript || (message.mediaType === "image" ? "Photo" : "Media message")}</p>
      <label>Destination chat<Select label="Destination chat" value={chatId} onChange={value => { setChatId(value); setSenderId(""); }} options={chats.map(item => ({ value: item.id, label: item.title }))} /></label>
      <label>Forward as<Select label="Forward as" value={sender?.id || ""} onChange={setSenderId} options={chat?.participants.map(item => ({ value: item.id, label: item.name })) || []} /></label>
      {error && <p role="alert">{error}</p>}
      <button type="submit" className="primary-button" disabled={sending || !sender}>{sending ? "Forwarding…" : "Add forwarded message"}</button>
    </form>
  </Modal>;
}
