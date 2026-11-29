import { useState } from "react";
import { canRewriteLine, requestSceneRewrite } from "../core/sceneEditing";
import type { ChatSession } from "../types/chat";

export function ContinuityRepair({ chat, index, onSave }: {
  chat: ChatSession; index: number; onSave: (chat: ChatSession, index: number, text: string) => Promise<void>;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const line = chat.messages[index];
  if (!canRewriteLine(line) || line.mediaType) return null;
  const suggest = async () => {
    setBusy(true); setError("");
    try {
      const proposal = await requestSceneRewrite(chat, {start:index+1, end:index+1, lockedIds:new Set(), style:"natural",
        note:"The quoted or forwarded evidence arrives in a later part. Replace this line with a standalone thought the speaker could have expressed from the preceding conversation, before that evidence arrived."});
      setDraft(proposal.edits[0]?.after || line.text);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not suggest a change."); }
    finally { setBusy(false); }
  };
  return <div className="episode-fields">
    {draft === null ? <div className="episode-columns">
      <button type="button" className="secondary-button" disabled={busy} onClick={() => setDraft(line.text)}>Edit as standalone line</button>
      <button type="button" className="secondary-button" disabled={busy} onClick={() => void suggest()}>{busy ? "Drafting…" : "Suggest a rewrite"}</button>
    </div> : <>
      <label>Replacement dialogue<textarea value={draft} maxLength={1200} onChange={e => setDraft(e.target.value)} /></label>
      <small>Applying replaces the text and clears its quote or forward link.</small>
      <button type="button" className="primary-button" disabled={busy || !draft.trim()} onClick={async () => {
        setBusy(true); setError(""); try { await onSave(chat,index,draft.trim()); }
        catch(e) { setError(e instanceof Error ? e.message : "Could not save this change."); } finally { setBusy(false); }
      }}>Apply to this line</button>
    </>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
