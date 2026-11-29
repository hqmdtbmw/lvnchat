import { ContinuityRepair } from "./ContinuityRepair";
import { episodePlayback } from "../core/episode";
import { useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Download, Inbox, Plus } from "lucide-react";
import type { ChatSession, Participant } from "../types/chat";
import { futureReferences, partTitle, privateThreads, storyParts, type PartOptions } from "../core/storyParts";
import { Modal } from "./Modal";
import { Select } from "./Select";
import "./storyParts.css";

export function StoryLengthControl({ count, onCount, min = 2 }: { count: number; onCount: (value: number) => void; min?: number }) {
  const seconds = Math.round(count * 3.5);
  const time = seconds < 60 ? `${seconds} sec` : `${Math.floor(seconds / 60)} min ${seconds % 60 || ""} ${seconds % 60 ? "sec" : ""}`.trim();
  return <div className="story-length">
    <label>Chat length <input type="range" min={min} max={60} step={1} value={count} aria-valuetext={`${count} messages, about ${time}`}
      onChange={event => onCount(Number(event.target.value))} /></label>
    <span className="story-length-track" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <i key={i} data-filled={i * 5 < count} />)}</span>
    <output><strong>About {Math.max(2, count * 2)} sec – {time}</strong><small>{count} messages. Pauses and voice notes affect playback.</small></output>
  </div>;
}

export function StoryPartsRibbon({ chats, active, busy, error, onSelect, onCreate, onOrder, onDraftThread, onExportParts, onReturn, visibleCount, onRepair }: {
  chats: ChatSession[]; active: ChatSession; busy: boolean; error: string; onSelect: (id: string) => void;
  onRepair: (chat: ChatSession, index: number, text: string) => Promise<void>;
  visibleCount: number;
  onReturn: (id: string, count: number) => void;
  onExportParts: () => void;
  onCreate: (options: PartOptions) => Promise<boolean>; onOrder: (ids: string[]) => Promise<void>; onDraftThread: () => Promise<void>;
}) {
  const timing = useMemo(() => episodePlayback([{ id: active.id, title: active.title, start: 0, end: active.messages.length, session: active }]), [active]);
  const runtime = active.messages.length ? timing.total : 0;
  const parts = storyParts(chats, active);
  const latest = parts.at(-1) || active;
  const roster = [...new Map([latest, ...privateThreads(chats, latest)].flatMap(chat => chat.participants).map(person => [person.id, person])).values()];
  const conflicts = useMemo(() => futureReferences(chats, active), [chats, active]);
  const anchor = active.inboxPartId || active.id;
  const selected = parts.findIndex(part => part.id === anchor);
  const threads = privateThreads(chats, active).filter(chat => {
    if (!chat.inboxCue) return true;
    const group = chats.find(part => part.id === chat.inboxPartId);
    if (!group) return false;
    const cutoff = active.id === group.id ? visibleCount : active.inboxCue
      ? group.messages.findIndex(line => line.id === active.inboxCue?.messageId) + 1 : group.messages.length;
    return group.messages.slice(0, cutoff).some(message => message.id === chat.inboxCue?.messageId);
  });
  const unread = threads.filter(chat => chat.inboxCue && !chat.inboxCue.opened).length;
  const [panel, setPanel] = useState<"add" | "inbox" | "continuity" | "timing" | null>(null);
  const [moving, setMoving] = useState(false);
  const [source, setSource] = useState("");
  const dragId = useRef("");
  const move = (from: string, to: number) => {
    const ids = parts.map(part => part.id);
    const index = ids.indexOf(from);
    if (index < 0 || index === to || to < 0 || to >= ids.length || moving || busy) return;
    ids.splice(index, 1);
    ids.splice(to, 0, from);
    setMoving(true);
    void onOrder(ids).finally(() => setMoving(false));
  };
  return <>
    <div className="story-part-bar">
      <nav aria-label="Story parts" className="story-part-tabs">
        {parts.map((part, index) => <button key={part.id} type="button" aria-current={part.id === anchor ? "step" : undefined}
          disabled={busy || moving} draggable={parts.length > 1 && !busy && !moving}
          onDragStart={event => { dragId.current = part.id; setSource(part.id); event.dataTransfer.setData("text/plain", part.id); }}
          onDragEnd={() => { dragId.current = ""; setSource(""); }}
          onDragOver={event => { if (dragId.current) event.preventDefault(); }}
          onDrop={event => { event.preventDefault(); move(dragId.current, index); setSource(""); dragId.current = ""; }}
          data-dragging={source === part.id} title={part.title} onClick={() => onSelect(part.id)}>Part {index + 1}{part.partLabel && ` · ${part.partLabel}`}</button>)}
        <button type="button" className="story-part-add" aria-label="Add next part" title="Add next part" disabled={busy || moving} onClick={() => setPanel("add")}><Plus size={17} /></button>
      </nav>
      {!!conflicts.length && <button className="story-inbox-trigger" onClick={() => setPanel("continuity")}>Review {conflicts.length} {conflicts.length === 1 ? "reference" : "references"}</button>}
      {parts.length > 1 && <div className="story-part-move" aria-label="Reorder selected part">
        <button type="button" aria-label="Move part earlier" title="Move part earlier" disabled={busy || moving || selected <= 0} onClick={() => move(anchor, selected - 1)}><ArrowLeft size={15} /></button>
        <button type="button" aria-label="Move part later" title="Move part later" disabled={busy || moving || selected >= parts.length - 1} onClick={() => move(anchor, selected + 1)}><ArrowRight size={15} /></button>
      </div>}
      {parts.length > 1 && <button type="button" className="story-inbox-trigger" aria-label="Export story parts" title="Export story parts" onClick={onExportParts}><Download size={16} /></button>}
      {active.inboxCue && active.inboxPartId && <button type="button" className="story-inbox-trigger" onClick={() => {
        const group = chats.find(chat => chat.id === active.inboxPartId);
        if (group) onReturn(group.id, group.messages.findIndex(line => line.id === active.inboxCue?.messageId) + 1);
      }}>Back to group</button>}
      {active.branchOrigin && chats.some(chat => chat.id === active.branchOrigin?.chatId) && <button className="story-inbox-trigger" onClick={() => onReturn(active.branchOrigin!.chatId, active.branchOrigin!.count)}>Original</button>}
      {!!runtime && <button type="button" className="story-inbox-trigger" title="Review playback timing" aria-label="Review playback timing" onClick={() => setPanel("timing")}>{Math.floor(Math.round(runtime / 1000) / 60)}m {Math.round(runtime / 1000) % 60}s</button>}
      {(parts[0]?.plannedParts || 1) > parts.length && <small>{parts.length} of {parts[0].plannedParts} planned</small>}
      {!!threads.length && <button type="button" className="story-inbox-trigger" onClick={() => setPanel("inbox")}><Inbox size={17} /> Inbox <span>{unread ? `${unread} unread` : threads.length}</span></button>}
    </div>
    {panel === "add" && <PartSetup chat={{ ...latest, participants: roster }} count={parts.length + 1} busy={busy} error={error} onClose={() => setPanel(null)}
      onCreate={async options => { if (await onCreate(options)) setPanel(null); }} />}
    {panel === "timing" && <Modal label="Playback timing" className="action-dialog" onClose={() => setPanel(null)}>
      <div className="dialog-content episode-fields"><h2>Playback timing</h2>
        <p>{Math.round(runtime / 1000)} seconds at normal speed. The longest moments are listed first.</p>
        <ul className="story-thread-list">{timing.scenes[0].cues.map((cue, index) => ({
          index, duration: cue.deliver - cue.begin,
        })).sort((a,b) => b.duration - a.duration).slice(0,5).map(({index,duration}) => <li key={active.messages[index].id}>
          <button onClick={() => { setPanel(null); onReturn(active.id,index + 1); }}><strong>Line {index + 1} · {(duration/1000).toFixed(1)}s to deliver</strong><small>{active.messages[index].text}</small></button>
        </li>)}</ul><button className="secondary-button" onClick={() => setPanel(null)}>Done</button>
      </div></Modal>}
    {panel === "continuity" && <Modal label="Part continuity" className="action-dialog" onClose={() => setPanel(null)}>
      <div className="dialog-content episode-fields"><h2>Part continuity</h2>
        {conflicts.map(({chat, index, source, line}) => <section key={line.id}>
          <p>Part {chat.partNumber}, line {index + 1} refers to a message that now arrives in Part {source.part + 1}.</p>
          <blockquote>{line.text}</blockquote><small>{source.chat.messages[source.index].text}</small>
          <div className="episode-columns"><button className="secondary-button" onClick={() => { setPanel(null); onReturn(chat.id,index+1); }}>Review line</button>
          <button className="secondary-button" onClick={() => {setPanel(null); onReturn(source.chat.id,source.index+1);}}>Open source</button></div>
          <ContinuityRepair chat={chat} index={index} onSave={onRepair} />
        </section>)}{!conflicts.length && <p>All linked references are in order.</p>}<button className="secondary-button" onClick={() => setPanel(null)}>Done</button>
      </div></Modal>}
    {panel === "inbox" && <Modal label="Part inbox" className="action-dialog" onClose={() => setPanel(null)}>
      <section className="dialog-content episode-fields">
        <header className="dialog-heading"><h2>Part {active.partNumber} inbox</h2><button type="button" className="secondary-button" onClick={() => setPanel(null)}>Done</button></header>
        <ul className="story-thread-list">{threads.map(thread => {
          const contact = thread.participants.find(person => person.id !== thread.povParticipantId);
          return <li key={thread.id}><button type="button" aria-current={active.id === thread.id ? "true" : undefined}
            onClick={() => { onSelect(thread.id); setPanel(null); }}><strong>{contact?.name || partTitle(thread.title)}</strong>
            <small>{thread.messages.at(-1)?.text || "Ready for your first message"}</small></button></li>;
        })}</ul>
        {!active.messages.length && <button type="button" className="secondary-button" disabled={busy} onClick={() => { setPanel(null); void onDraftThread(); }}>Generate this thread</button>}
      </section>
    </Modal>}
  </>;
}

function PartSetup({ chat, count, busy, error, onClose, onCreate }: {
  chat: ChatSession; count: number; busy: boolean; error: string; onClose: () => void; onCreate: (options: PartOptions) => Promise<void>;
}) {
  const [format, setFormat] = useState<PartOptions["format"]>("continue");
  const [size, setSize] = useState(24);
  const [generate, setGenerate] = useState(true);
  const [label, setLabel] = useState("");
  const [note, setNote] = useState("");
  const contacts = chat.participants.filter(person => person.id !== chat.povParticipantId);
  const [contactId, setContactId] = useState(contacts[0]?.id || "");
  const minimum = format === "inbox" ? 2 : format === "continue" && !chat.isGroup ? 2 : Math.max(3, Math.min(8, chat.participants.length));
  return <Modal label="Add next part" className="action-dialog" onClose={onClose} locked={busy}>
    <form className="dialog-content episode-fields" onSubmit={event => { event.preventDefault(); void onCreate({ format, note, count: Math.max(size, minimum), generate, contactId, label }); }}>
      <header className="dialog-heading"><h2>Add Part {count}</h2><button type="button" className="secondary-button" disabled={busy} onClick={onClose}>Cancel</button></header>
      <label>Tab title (optional)<input value={label} onChange={e => setLabel(e.target.value)} maxLength={30} placeholder="The receipt" /></label>
      <label>Continue in<Select label="Part format" disabled={busy} value={format} onChange={value => setFormat(value as PartOptions["format"])}
        options={[{ value: "continue", label: "Keep current format" }, { value: "group", label: "Group chat" }, { value: "inbox", label: "One-on-one inbox" }]} /></label>
      {format === "inbox" && <label>Opening chat<Select label="Opening chat" disabled={busy} value={contactId} onChange={setContactId}
        options={contacts.map(person => ({ value: person.id, label: person.name }))} /></label>}
      <label className="story-part-generate"><input type="checkbox" checked={generate} disabled={busy} onChange={event => setGenerate(event.target.checked)} /> Generate dialogue with AI</label>
      {generate && <fieldset disabled={busy}>
        <StoryLengthControl count={Math.max(minimum, size)} min={minimum} onCount={setSize} />
        <label>Direction for this part<textarea value={note} onChange={event => setNote(event.target.value)} rows={3} maxLength={12000}
          placeholder="What changes in the next conversation?" /></label>
      </fieldset>}
      {error && <p role="alert">{error}</p>}
      <button className="primary-button" disabled={busy || (format === "inbox" && !contactId)}>{busy ? "Creating part…" : "Create part"}</button>
    </form>
  </Modal>;
}

export function PerspectiveDialog({ person, group, onWatch, onTakeOver, onJoin, onClose }: {
  person: Participant; group: boolean; onWatch: () => void; onTakeOver: () => void; onJoin: (name: string) => void; onClose: () => void;
}) {
  const [joining, setJoining] = useState(false);
  const [name, setName] = useState("");
  return <Modal label="Chat perspective" className="action-dialog" onClose={onClose}>
    <div className="dialog-content episode-fields">
      <h2>You’re observing as {person.name}</h2>
      <p>Messages on the right belong to {person.name}.</p>
      <div className="perspective-actions">
        <button type="button" className="primary-button" onClick={onWatch}>Watch chat</button>
        <button type="button" className="secondary-button" onClick={onTakeOver}>Take over</button>
        {group && !joining && <button type="button" className="secondary-button" onClick={() => setJoining(true)}>Join group</button>}
      </div>
      {joining && <form onSubmit={event => { event.preventDefault(); if (name.trim()) onJoin(name.trim()); }}>
        <label>Your name<input required value={name} maxLength={50} onChange={event => setName(event.target.value)} /></label>
        <button className="primary-button">Join conversation</button>
      </form>}
      <button type="button" className="secondary-button" onClick={onClose}>Keep editing</button>
    </div>
  </Modal>;
}
