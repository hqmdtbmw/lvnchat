import { useState } from "react";
import type { ChatMessage, ChatSession } from "../types/chat";
import { Select } from "./Select";
import { Modal } from "./Modal";
import { Forward, X } from "lucide-react";
import { canPlayAttachment, forwardingProblem, nextMessageTime } from "../core/forwardMessage";

export function MessageForwardDialog({ message, chats, currentId, onClose, onForward }: {
  message: ChatMessage; chats: ChatSession[]; currentId: string; onClose: () => void;
  onForward: (chatId: string, senderId: string, time: string, openChat: boolean) => Promise<void>;
}) {
  const [chatId, setChatId] = useState(currentId);
  const [senderId, setSenderId] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [customTime, setCustomTime] = useState("");
  const [openChat, setOpenChat] = useState(false);
  const [invalidMedia, setInvalidMedia] = useState(false);
  const chat = chats.find(item => item.id === chatId);
  const sender = chat?.participants.find(item => item.id === senderId) ?? chat?.participants.find(item => item.id === chat.povParticipantId) ?? chat?.participants[0];
  const time = customTime || nextMessageTime(chat?.messages.at(-1)?.time);
  const problem = forwardingProblem(message) || (invalidMedia ? "The original attachment could not be opened." : "");
  return <Modal label="Forward message" locked={sending} onClose={onClose} className="action-dialog">
    <form className="dialog-content episode-fields forward-dialog" onSubmit={async event => {
      event.preventDefault();
      if (!chat || !sender || sending || problem) return;
      setSending(true);
      setError("");
      try { await onForward(chat.id, sender.id, time, openChat); }
      catch (failure) { setError(failure instanceof Error ? failure.message : "Could not forward the message."); }
      finally { setSending(false); }
    }}>
      <header className="dialog-heading"><h2><Forward size={18} /> Forward message</h2><button type="button" className="dialog-close" aria-label="Close forwarding" disabled={sending} onClick={onClose}><X size={18} /></button></header>
      <div className="forward-preview">
        {message.mediaType === "image" && canPlayAttachment(message.mediaUrl, "image") && <img src={message.mediaUrl} alt="Photo to forward" onError={() => setInvalidMedia(true)} />}
        {message.mediaType === "voice-note" && canPlayAttachment(message.voiceAudioUrl, "audio") && <audio src={message.voiceAudioUrl} controls preload="none" onError={() => setInvalidMedia(true)} />}
        <p>{message.voiceTranscript || message.text || (message.mediaType === "image" ? "Photo" : "Media message")}</p>
      </div>
      <label>Destination chat<Select label="Destination chat" value={chatId} disabled={sending} onChange={value => { setChatId(value); setSenderId(""); setCustomTime(""); }} options={chats.map(item => ({ value: item.id, label: item.title }))} /></label>
      <label>Forward as<Select label="Forward as" value={sender?.id || ""} disabled={sending} onChange={setSenderId} options={chat?.participants.map(item => ({ value: item.id, label: item.name })) || []} /></label>
      <label>Message time<input type="time" required value={time} disabled={sending} onChange={event => setCustomTime(event.target.value)} /></label>
      {chatId !== currentId && <label className="chat-image-check"><input type="checkbox" checked={openChat} disabled={sending} onChange={event => setOpenChat(event.target.checked)} /> Open destination after forwarding</label>}
      {problem && <p role="alert">{problem}</p>}
      {error && <p role="alert">{error}</p>}
      <button type="submit" className="primary-button" disabled={sending || !sender || !!problem}>{sending ? "Forwarding…" : "Add forwarded message"}</button>
    </form>
  </Modal>;
}
