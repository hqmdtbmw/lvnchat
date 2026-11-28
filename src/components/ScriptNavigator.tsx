import { useEffect, useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import type { ChatMessage, ChatSession } from "../types/chat";
import { Select } from "./Select";

const kinds = [
  { value: "all", label: "All types" },
  { value: "text", label: "Text" },
  { value: "voice-note", label: "Voice notes" },
  { value: "image", label: "Images" },
  { value: "system", label: "System events" },
] as const;

function messageKind(message: ChatMessage) {
  if (message.type !== "chat") return "system";
  if (message.mediaType === "voice-note") return "voice-note";
  if (message.mediaType === "image" || message.mediaType === "snake-selfie") return "image";
  return "text";
}

export function ScriptNavigator({
  session,
  onChoose,
  onClose,
}: {
  session: ChatSession;
  onChoose: (id: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [speakerId, setSpeakerId] = useState("");
  const [kind, setKind] = useState("all");
  const searchField = useRef<HTMLInputElement>(null);
  const resultList = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const frame = requestAnimationFrame(() => searchField.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, []);

  const entries = useMemo(() => {
    const people = new Map(session.participants.map((person) => [person.id, person.name]));
    return session.messages.map((message, index) => {
      const speaker = message.type === "chat"
        ? people.get(message.senderId) || message.senderName
        : "System";
      return { message, number: index + 1, speaker, kind: messageKind(message) };
    });
  }, [session.messages, session.participants]);

  const filtering = Boolean(query || speakerId || kind !== "all");
  useEffect(() => {
    resultList.current?.scrollTo(0, 0);
  }, [query, speakerId, kind]);

  const term = query.trim().toLocaleLowerCase();
  const lineNumber = /^#\d+$/.test(term) ? Number(term.slice(1)) : null;
  const results = entries.filter((entry) =>
    (!speakerId || (entry.message.type === "chat" && entry.message.senderId === speakerId)) &&
    (kind === "all" || entry.kind === kind) &&
    (lineNumber === null
      ? [entry.speaker, entry.message.text, entry.message.voiceTranscript, entry.message.replyTo?.text]
          .some((text) => text?.toLocaleLowerCase().includes(term))
      : entry.number === lineNumber),
  );

  const clear = () => {
    setQuery("");
    setSpeakerId("");
    setKind("all");
    searchField.current?.focus();
  };

  return (
    <section className="script-navigator" aria-label="Find in script">
      <header>
        <h2>Find in script</h2>
        <button type="button" className="icon-button" aria-label="Close Find" onClick={onClose}>
          <X size={18} />
        </button>
      </header>
      <form onSubmit={(event) => {
        event.preventDefault();
        const first = results[0];
        if (first) onChoose(first.message.id);
      }}>
        <label className="search-field script-search-field">
          <Search size={16} aria-hidden="true" />
          <input
            ref={searchField}
            type="search"
            aria-label="Search script"
            placeholder="Search dialogue or enter #12"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <div className="script-filters">
          <Select
            label="Filter by speaker"
            value={speakerId}
            onChange={setSpeakerId}
            options={[{ value: "", label: "All speakers" }, ...session.participants.map(person => ({
              value: person.id,
              label: person.name,
            }))]}
          />
          <Select
            label="Filter by message type"
            value={kind}
            onChange={setKind}
            options={[...kinds]}
          />
          <button type="button" className="icon-button script-clear" aria-label="Clear script filters" disabled={!filtering} onClick={clear}>
            <X size={16} />
          </button>
        </div>
      </form>
      <div className="script-match-count" role="status">
        {results.length
          ? `${filtering ? `${results.length} of ` : ""}${entries.length} ${entries.length === 1 ? "message" : "messages"}`
          : entries.length ? "No matching messages" : "This script is empty"}
      </div>
      {results.length > 0 && (
        <ol ref={resultList} className="script-matches" aria-label="Matching messages">
          {results.map(({ message, number, speaker, kind }) => (
            <li key={message.id}>
              <button type="button" onClick={() => onChoose(message.id)}>
                <span className="script-match-number">#{number}</span>
                <span className="script-match-line">
                  <strong>{speaker}</strong>
                  <span>{message.text || message.voiceTranscript ||
                    (kind === "image" ? "Image attachment" : "Empty message")}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
