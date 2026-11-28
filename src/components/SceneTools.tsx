import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, ClipboardCheck, Loader2, Wand2, X } from "lucide-react";
import type { ChatSession } from "../types/chat";
import {
  AI_REVIEW_LIMIT, SCENE_LIMIT, canRewriteLine, requestSceneRewrite, reviewScript,
  reviewScriptWithAi, sceneRevision, type RewriteStyle, type SceneProposal, type ScriptIssue,
} from "../core/sceneEditing";
import { Modal } from "./Modal";
import { Select } from "./Select";

export type SceneTool = "review" | "rewrite";

export function SceneTools({ story, initialTool, line, onClose, onJump, onApply, onRehearse }: {
  story: ChatSession;
  initialTool: SceneTool;
  line?: number;
  onClose: () => void;
  onJump: (id: string) => void;
  onApply: (proposal: SceneProposal, accepted: ReadonlySet<string>) => boolean;
  onRehearse: (start: number, end: number) => void;
}) {
  const [mode, setMode] = useState(initialTool);
  const [start, setStart] = useState(String(line === undefined ? 1 : Math.max(1, line - 2)));
  const [end, setEnd] = useState(String(Math.min(story.messages.length, line === undefined ? 8 : line + 2)));
  const [locked, setLocked] = useState<Set<string>>(() => new Set());
  const [style, setStyle] = useState<RewriteStyle>("punchline");
  const [note, setNote] = useState("");
  const [aiReview, setAiReview] = useState<{ revision: string; issues: ScriptIssue[] } | null>(null);
  const [proposal, setProposal] = useState<SceneProposal | null>(null);
  const [accepted, setAccepted] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const diffHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => () => request.current?.abort(), []);

  const revision = useMemo(() => sceneRevision(story), [story]);
  const localIssues = useMemo(() => reviewScript(story), [story]);
  const positions = useMemo(() => new Map(story.messages.map((message, index) => [message.id, index + 1])), [story.messages]);
  const from = Number(start);
  const to = Number(end);
  const validRange = Number.isInteger(from) && Number.isInteger(to)
    && from >= 1 && to >= from && to <= story.messages.length && to - from + 1 <= SCENE_LIMIT;
  const lines = validRange ? story.messages.slice(from - 1, to) : [];
  const editable = lines.filter(canRewriteLine);
  const unlockedCount = editable.filter(message => !locked.has(message.id)).length;
  const reviewCurrent = aiReview?.revision === revision;
  const staleProposal = proposal !== null && proposal.revision !== revision;
  const showingPreview = Boolean(proposal?.edits.length && !staleProposal);

  const changeMode = (next: SceneTool) => {
    if (mode !== next) body.current?.scrollTo(0, 0);
    setMode(next);
    setError("");
  };

  const changeRange = (first: string, last: string) => {
    setStart(first);
    setEnd(last);
    setProposal(null);
    setError("");
  };

  const cancelRequest = () => {
    request.current?.abort();
    request.current = null;
    setBusy(false);
  };

  const run = async (action: (signal: AbortSignal) => Promise<void>) => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    try {
      await action(controller.signal);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "The request failed. Try again.");
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  };

  const renderIssue = (issue: ScriptIssue, index: number) => {
    const number = positions.get(issue.messageId);
    if (number === undefined) return null;
    return (
      <li key={`${issue.messageId}-${index}`} className="scene-card">
        <h3>#{number} · {issue.title}</h3>
        <p>{issue.detail}</p>
        <p>{issue.suggestion}</p>
        <div className="scene-card-actions">
          <button type="button" className="secondary-button" onClick={() => onJump(issue.messageId)}>Go to message <ArrowUpRight size={14} /></button>
          <button type="button" className="secondary-button" disabled={busy} onClick={() => {
            changeRange(String(Math.max(1, number - 2)), String(Math.min(story.messages.length, number + 2)));
            setNote(issue.suggestion);
            changeMode("rewrite");
          }}>Rewrite nearby</button>
        </div>
      </li>
    );
  };

  return (
    <Modal label="Review and rewrite script" className="scene-tools-dialog" onClose={onClose}>
      <div className="scene-tool">
        <header className="scene-tool-header">
          <h2>{mode === "review" ? "Script review" : "Rewrite a scene"}</h2>
          <button type="button" className="dialog-close" aria-label="Close script review and rewrite" onClick={onClose}><X size={18} /></button>
        </header>
        <div className="scene-tool-switch" role="group" aria-label="Script tool">
          <button type="button" aria-pressed={mode === "review"} disabled={busy} onClick={() => changeMode("review")}><ClipboardCheck size={16} /> Review</button>
          <button type="button" aria-pressed={mode === "rewrite"} disabled={busy} onClick={() => changeMode("rewrite")}><Wand2 size={16} /> Rewrite</button>
        </div>
        <div className="scene-tool-body" ref={body}>
          {mode === "review" ? (
            <>
              <section aria-label="Quick checks">
                <h3>Quick checks</h3>
                {localIssues.length ? <ul className="scene-list">{localIssues.map(renderIssue)}</ul>
                  : <p>{story.messages.length ? "No repeated dialogue, broken replies, or empty messages found." : "Add messages to review the script."}</p>}
              </section>
              <section aria-label="AI script feedback">
                <h3>AI script feedback</h3>
                <p>Check pacing, plot threads, and character voices with your connected AI provider.</p>
                {story.messages.length > AI_REVIEW_LIMIT && <p>AI feedback covers the first {AI_REVIEW_LIMIT} lines.</p>}
                {aiReview && !reviewCurrent && <p>The script changed. Run feedback again to review the latest version.</p>}
                {reviewCurrent && (aiReview.issues.length
                  ? <ul className="scene-list">{aiReview.issues.map(renderIssue)}</ul>
                  : <p role="status">The AI review found no specific issues to flag.</p>)}
              </section>
            </>
          ) : (
            <>
              {!showingPreview && (
                <>
                  <p>Choose up to {SCENE_LIMIT} messages. You’ll preview dialogue changes before applying them.</p>
                  <fieldset className="scene-rewrite-fields" disabled={busy}>
                    <div className="scene-range">
                      <label>From message<input type="number" min="1" max={story.messages.length} value={start} onChange={event => changeRange(event.target.value, end)} /></label>
                      <label>Through message<input type="number" min="1" max={story.messages.length} value={end} onChange={event => changeRange(start, event.target.value)} /></label>
                    </div>
                    {!validRange && <p>{story.messages.length ? `Choose a range of up to ${SCENE_LIMIT} messages within the script.` : "Add dialogue to start a rewrite."}</p>}
                    {validRange && (
                      <details className="scene-locks">
                        <summary>Lock lines · {editable.length - unlockedCount} locked</summary>
                        <p>Only unlocked text and voice-note dialogue can change.</p>
                        {editable.map(message => (
                          <label key={message.id}>
                            <input type="checkbox" checked={locked.has(message.id)} onChange={event => {
                              const next = new Set(locked);
                              if (event.target.checked) next.add(message.id);
                              else next.delete(message.id);
                              setLocked(next);
                              setProposal(null);
                              setError("");
                            }} />
                            <span>#{positions.get(message.id)} · {message.senderName} <small>{message.text}</small></span>
                          </label>
                        ))}
                      </details>
                    )}
                    <label>Rewrite goal
                      <Select label="Rewrite goal" value={style} options={[
                        { value: "punchline", label: "Stronger punchline" },
                        { value: "natural", label: "More natural dialogue" },
                        { value: "pacing", label: "Faster build-up" },
                      ]} onChange={value => { setStyle(value as RewriteStyle); setProposal(null); setError(""); }} />
                    </label>
                    <label>Extra direction (optional)
                      <textarea rows={2} maxLength={500} value={note} onChange={event => {
                        setNote(event.target.value);
                        setProposal(null);
                        setError("");
                      }} />
                    </label>
                  </fieldset>
                  {validRange && !unlockedCount && <p>Include at least one unlocked dialogue line.</p>}
                </>
              )}
              {staleProposal && <p role="status">The script changed after this preview. Generate a fresh rewrite.</p>}
              {proposal && !staleProposal && (proposal.edits.length ? (
                <section className="scene-diff" aria-label="Rewrite preview">
                  <h3 tabIndex={-1} ref={diffHeading}>Rewrite preview</h3>
                  <p>Uncheck any change you’d like to skip.</p>
                  <ul className="scene-list">
                    {proposal.edits.map(edit => (
                      <li key={edit.id} className="scene-card">
                        <label className="scene-accept">
                          <input type="checkbox" checked={accepted.has(edit.id)} onChange={event => {
                            const next = new Set(accepted);
                            if (event.target.checked) next.add(edit.id);
                            else next.delete(edit.id);
                            setAccepted(next);
                          }} />
                          Apply change to message {positions.get(edit.id)}
                        </label>
                        <dl>
                          <div><dt>Before</dt><dd>{edit.before}</dd></div>
                          <div><dt>After</dt><dd>{edit.after}</dd></div>
                        </dl>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : <p role="status">The AI suggested keeping the selected dialogue as written.</p>)}
            </>
          )}
          {error && <p className="generation-error" role="alert">{error}</p>}
        </div>
        <footer className="scene-tool-footer">
          {busy ? (
            <>
              <span role="status"><Loader2 size={16} className="spin" /> {mode === "review" ? "Reviewing script…" : "Preparing rewrite…"}</span>
              <button type="button" className="secondary-button" onClick={cancelRequest}>Cancel request</button>
            </>
          ) : mode === "review" ? (
            <button type="button" className="primary-button" disabled={!story.messages.length} onClick={() => void run(async signal => {
              const issues = await reviewScriptWithAi(story, signal);
              if (!signal.aborted) setAiReview({ revision, issues });
            })}>{reviewCurrent ? "Run AI review again" : "Run AI review"}</button>
          ) : showingPreview && proposal ? (
            <>
              <button type="button" className="secondary-button" onClick={() => setProposal(null)}>Discard preview</button>
              <button type="button" className="primary-button" disabled={!accepted.size} onClick={() => {
                if (!onApply(proposal, accepted)) setError("The script changed before these edits could be applied. Generate a fresh rewrite.");
              }}>Apply {accepted.size} {accepted.size === 1 ? "change" : "changes"}</button>
            </>
          ) : (
            <>
              <button type="button" className="secondary-button" disabled={!validRange} onClick={() => onRehearse(from, to)}>Rehearse range</button>
              <button type="button" className="primary-button" disabled={!unlockedCount} onClick={() => void run(async signal => {
                const result = await requestSceneRewrite(story, { start: from, end: to, lockedIds: locked, style, note }, signal);
                if (signal.aborted) return;
                setProposal(result);
                setAccepted(new Set(result.edits.map(edit => edit.id)));
                if (result.edits.length) requestAnimationFrame(() => diffHeading.current?.focus());
              })}>Preview rewrite</button>
            </>
          )}
        </footer>
      </div>
    </Modal>
  );
}
