import { useEffect, useState } from "react";
import type { ChatSession } from "../types/chat";
import { renderEpisodeScreenshots } from "../core/screenshotExport";

export function ScreenshotProof({ session, start, end, format, darkMode, adjustments, onAdjust }: {
  session: ChatSession; start: number; end: number; format: "portrait" | "social" | "wide"; darkMode: boolean;
  adjustments: Record<number, number>; onAdjust: (page: number, offset: number) => void;
}) {
  const [index, setIndex] = useState(0);
  const [offsets, setOffsets] = useState<number[]>([]);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    let src = "";
    setUrl(""); setError("");
    void renderEpisodeScreenshots([{ id: session.id, title: session.title, session, start, end }], {
      title: session.title, format, darkMode, offsets: adjustments, previewPage: index, signal: controller.signal,
      onPages: pages => { if (!controller.signal.aborted) { setOffsets(pages); setIndex(Math.min(index, pages.length - 1)); } },
    }).then(files => {
      if (controller.signal.aborted || !files[0]) return;
      src = URL.createObjectURL(files[0].blob);
      setUrl(src);
    }).catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => { controller.abort(); if (src) URL.revokeObjectURL(src); };
  }, [session, start, end, format, darkMode, adjustments, index]);
  return <section aria-label="Screenshot proof" className="episode-fields">
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between"}}>
      <button type="button" className="secondary-button" disabled={index === 0} onClick={() => setIndex(index - 1)}>Previous</button>
      <output>Page {index + 1} of {offsets.length || "…"}</output>
      <button type="button" className="secondary-button" disabled={index + 1 >= offsets.length} onClick={() => setIndex(index + 1)}>Next</button>
    </div>
    {url ? <img src={url} alt={`Export proof, page ${index + 1}`} style={{maxHeight:320,maxWidth:"100%",objectFit:"contain",margin:"auto"}}/> : <small role="status">{error || "Preparing page…"}</small>}
    {index > 0 && <div className="episode-columns">
      <button type="button" className="secondary-button" onClick={() => onAdjust(index, offsets[index] - 20)}>Show earlier lines</button>
      <button type="button" className="secondary-button" onClick={() => onAdjust(index, offsets[index] + 20)}>Show later lines</button>
    </div>}
  </section>;
}
