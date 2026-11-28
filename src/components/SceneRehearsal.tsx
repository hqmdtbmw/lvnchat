import { useState } from "react";
import { Pause, Play, Repeat2, Square, Volume2, VolumeX, X } from "lucide-react";
import type { ChatMessage, ChatSession } from "../types/chat";
import { parseTimingOverride, resolveSceneRange, type SceneRange } from "../core/rehearsal";
import { computeRealisticSchedule } from "../core/timingEngine";
import { Select } from "./Select";

export type TimingOverrides = Pick<ChatMessage, "delayBefore" | "typingDuration">;

function CueTiming({ message, previous, index, updated, onSave }: {
  message: ChatMessage;
  previous: ChatMessage | null;
  index: number;
  updated: boolean;
  onSave: (timing: TimingOverrides) => void;
}) {
  const [pause, setPause] = useState(message.delayBefore === undefined ? "" : String(message.delayBefore / 1000));
  const [typing, setTyping] = useState(message.typingDuration === undefined ? "" : String(message.typingDuration / 1000));
  const pauseMs = parseTimingOverride(pause);
  const typingMs = message.type === "chat" ? parseTimingOverride(typing) : message.typingDuration;
  const automatic = computeRealisticSchedule(previous, { ...message, delayBefore: undefined, typingDuration: undefined }, index);
  const attachment = message.type === "chat" && (message.mediaType === "image" || message.mediaType === "snake-selfie");
  const typingAutomatic = attachment ? 620 : automatic.typingPart1Ms + automatic.typingPart2Ms + automatic.isMeComposeMs;
  const pauseAutomatic = automatic.readPauseMs - (attachment ? typingAutomatic : 0);
  const changed = pauseMs !== message.delayBefore || (message.type === "chat" && typingMs !== message.typingDuration);

  return (
    <form className="rehearsal-timing" onSubmit={event => {
      event.preventDefault();
      if (!changed || pauseMs === null || typingMs === null) return;
      onSave({ delayBefore: pauseMs, typingDuration: typingMs });
    }}>
      <div className="rehearsal-fields">
        <label>Pause before (s)
          <input type="number" min="0" max="120" step="any" value={pause}
            placeholder={`Auto: ${Number((pauseAutomatic / 1000).toFixed(2))}`} onChange={event => setPause(event.target.value)} />
        </label>
        {message.type === "chat" && (
          <label>{attachment ? "Attachment delay (s)" : message.mediaType === "voice-note" ? "Recording cue (s)" : "Typing time (s)"}
            <input type="number" min="0" max="120" step="any" value={typing}
              placeholder={`Auto: ${Number((typingAutomatic / 1000).toFixed(2))}`} onChange={event => setTyping(event.target.value)} />
          </label>
        )}
      </div>
      <div className="rehearsal-timing-actions">
        <span aria-live="polite">{updated && !changed ? "Timing updated." : "Blank fields use automatic timing."}</span>
        <button type="submit" className="primary-button" disabled={!changed || pauseMs === null || typingMs === null}>Save timing</button>
      </div>
    </form>
  );
}

export function SceneRehearsal({ story, initialLine, initialRange, loop, playing, visibleCount, speed, sound,
  onLoop, onTogglePlayback, onStop, onSpeed, onSound, onTiming, onClose }: {
  story: ChatSession;
  initialLine?: number;
  initialRange?: { start: number; end: number };
  loop: SceneRange | null;
  playing: boolean;
  visibleCount: number;
  speed: number;
  sound: boolean;
  onLoop: (range: SceneRange) => void;
  onTogglePlayback: () => void;
  onStop: () => void;
  onSpeed: () => void;
  onSound: () => void;
  onTiming: (id: string, timing: TimingOverrides) => boolean;
  onClose: () => void;
}) {
  const initialStart = initialRange?.start ?? (initialLine === undefined ? 1 : Math.max(1, initialLine - 2));
  const initialEnd = initialRange?.end ?? Math.min(story.messages.length, initialLine === undefined ? 8 : initialLine + 2);
  const [from, setFrom] = useState(String(initialStart));
  const [through, setThrough] = useState(String(initialEnd));
  const [messageId, setMessageId] = useState(story.messages[(initialLine ?? initialStart) - 1]?.id || "");
  const [showTiming, setShowTiming] = useState(initialLine !== undefined);
  const [updatedCue, setUpdatedCue] = useState<string | null>(null);
  const start = Number(from);
  const end = Number(through);
  const validRange = Number.isInteger(start) && Number.isInteger(end) && start >= 1 && end >= start && end <= story.messages.length;
  const messages = validRange ? story.messages.slice(start - 1, end) : [];
  const selected = messages.findIndex(message => message.id === messageId);
  const offset = Math.max(0, selected);
  const message = messages[offset];
  const index = start - 1 + offset;
  const firstId = messages[0]?.id;
  const lastId = messages.at(-1)?.id;
  const sameLoop = Boolean(loop && firstId === loop.firstId && lastId === loop.lastId);
  const active = loop ? resolveSceneRange(story.messages, loop) : null;

  return (
    <section className="rehearsal-panel" aria-label="Scene rehearsal">
      <header className="rehearsal-header">
        <h3><Repeat2 size={16} /> Scene rehearsal</h3>
        <button type="button" className="icon-button" aria-label="Close scene rehearsal" onClick={onClose}><X size={17} /></button>
      </header>
      <div className="rehearsal-range">
        <div className="rehearsal-fields">
          <label>From<input type="number" min="1" max={story.messages.length} value={from}
            aria-label="Loop from message" onChange={event => setFrom(event.target.value)} /></label>
          <label>Through<input type="number" min="1" max={story.messages.length} value={through}
            aria-label="Loop through message" onChange={event => setThrough(event.target.value)} /></label>
        </div>
        <button type="button" className="primary-button" disabled={!validRange} onClick={() => {
          if (sameLoop) onTogglePlayback();
          else if (firstId && lastId) onLoop({ firstId, lastId });
        }}>
          {sameLoop ? playing ? <Pause size={15} /> : <Play size={15} /> : <Repeat2 size={16} />}
          {sameLoop ? playing ? "Pause loop" : "Resume loop" : "Loop scene"}
        </button>
        {active && <button type="button" className="icon-button" aria-label="Stop loop" title="Stop loop" onClick={onStop}><Square size={14} /></button>}
      </div>
      <div className="rehearsal-settings">
        <button type="button" className="secondary-button" aria-expanded={showTiming} disabled={!message}
          onClick={() => setShowTiming(!showTiming)}>Timing</button>
        <span className="rehearsal-progress">
          {active ? <><span role="status">{playing ? "Looping" : "Paused"} #{active.start + 1}–{active.end}</span>
            <span aria-label="Scene progress"> · {Math.max(0, Math.min(active.end, visibleCount) - active.start)}/{active.end - active.start}</span></>
            : validRange ? `${messages.length} ${messages.length === 1 ? "message" : "messages"}` : "Choose a valid range"}
        </span>
        <button type="button" className="icon-button" aria-label="Change rehearsal speed" onClick={onSpeed}>{speed}×</button>
        <button type="button" className="icon-button" aria-label={sound ? "Mute rehearsal" : "Unmute rehearsal"} onClick={onSound}>
          {sound ? <Volume2 size={17} /> : <VolumeX size={17} />}
        </button>
      </div>
      {showTiming && message && (
        <div className="rehearsal-cue">
          <label className="rehearsal-cue-label">Message timing
            <Select label="Message to time" value={message.id} onChange={id => { setMessageId(id); setUpdatedCue(null); }} options={messages.map((line, item) => ({
              value: line.id, label: `#${start + item} · ${line.senderName}: ${line.text.slice(0, 45)}`,
            }))} />
          </label>
          <CueTiming key={`${message.id}:${message.delayBefore}:${message.typingDuration}`}
            message={message} previous={story.messages[index - 1] || null} index={index}
            updated={updatedCue === message.id} onSave={timing => {
              if (onTiming(message.id, timing)) setUpdatedCue(message.id);
            }} />
        </div>
      )}
    </section>
  );
}
