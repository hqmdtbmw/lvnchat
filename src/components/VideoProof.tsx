import { useEffect, useRef, useState } from "react";
import type { ChatSession, ExportRangeOptions } from "../types/chat";
import { prepareVideoArtwork, renderCanvasFrame, videoFrameSize } from "../core/videoExporter";

type Props = Pick<
  ExportRangeOptions,
  | "aspectRatio"
  | "viewMode"
  | "darkMode"
  | "partLabel"
  | "startIndex"
  | "endIndex"
  | "hookText"
  | "framing"
  | "voiceCaptions"
  | "watermark"
> & { session: ChatSession };

export function VideoProof({
  session,
  startIndex,
  endIndex,
  viewMode,
  darkMode,
  aspectRatio,
  partLabel,
  hookText,
  framing = "full-bleed",
  voiceCaptions = true,
  watermark = false,
}: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const count = Math.max(0, endIndex - startIndex);
  const position = Math.min(cursor ?? count, count);
  const [artwork, setArtwork] = useState<{ session: ChatSession; failed: boolean } | null>(null);
  useEffect(() => {
    let active = true;
    prepareVideoArtwork(session, session.messages)
      .then(() => {
        if (active) setArtwork({ session, failed: false });
      })
      .catch(() => {
        if (active) setArtwork({ session, failed: true });
      });
    return () => {
      active = false;
    };
  }, [session]);
  const ready = artwork?.session === session && !artwork.failed;
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !ready) return;
    const { width, height } = videoFrameSize(viewMode, aspectRatio);
    canvas.width = width * 2;
    canvas.height = Math.round(height * 2);
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    const visibleSlice = session.messages.slice(startIndex, startIndex + position);
    const lastVoice = [...visibleSlice].reverse().find((m) => m.mediaType === "voice-note");
    renderCanvasFrame({
      ctx,
      width,
      height,
      session,
      viewMode,
      darkMode,
      messages: visibleSlice,
      partBadge: partLabel,
      hookText,
      hookOpacity: position <= 3 || !count ? 1 : 0,
      framing,
      voiceCaptions,
      progressRatio: count > 0 ? position / count : 1,
      showWatermark: watermark,
      activeVoiceMsgId: lastVoice && visibleSlice[visibleSlice.length - 1]?.id === lastVoice.id ? lastVoice.id : null,
      activeVoiceProgress: 0.45,
      showEndingOverlay: position === count && endIndex === session.messages.length,
      composerText: "",
      typingMsg: null,
    });
  }, [
    session,
    ready,
    startIndex,
    endIndex,
    position,
    count,
    viewMode,
    darkMode,
    aspectRatio,
    partLabel,
    hookText,
    framing,
    voiceCaptions,
    watermark,
  ]);
  return (
    <section className="video-proof">
      <div>
        <strong>Video preview</strong>
        <span>
          {position} / {count}
        </span>
      </div>
      {ready ? (
        <canvas ref={ref} aria-label="Rendered video frame" />
      ) : (
        <p role="status">
          {artwork?.session === session
            ? "Preview artwork could not load."
            : "Loading video preview…"}
        </p>
      )}
      <input
        type="range"
        aria-label="Preview export message"
        min={0}
        max={count}
        value={position}
        onChange={(event) => setCursor(Number(event.target.value))}
      />
    </section>
  );
}
