import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Maximize,
  Minimize,
  Play,
  Pause,
  RotateCcw,
  MoreHorizontal,
} from "lucide-react";
export function PreviewFrame({
  children,
  desktop,
  playing,
  onPlay,
  onRestart,
  speed,
  onSpeed,
}: {
  children: ReactNode;
  desktop: boolean;
  playing: boolean;
  onPlay: () => void;
  onRestart: () => void;
  speed: number;
  onSpeed: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [full, setFull] = useState(false);
  const [controls, setControls] = useState(true);
  const width = desktop ? 900 : 390,
    height = desktop ? 650 : 780;
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const observer = new ResizeObserver(() =>
      setScale(
        Math.max(
          0.1,
          Math.min(el.clientWidth / width, el.clientHeight / height),
        ),
      ),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [width, height, full]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) setFull(false);
    };
    document.addEventListener("keydown", key);
    const change = () => {
      if (!document.fullscreenElement) setFull(false);
    };
    document.addEventListener("fullscreenchange", change);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("fullscreenchange", change);
    };
  }, []);
  const toggle = async () => {
    if (full) {
      if (document.fullscreenElement) await document.exitFullscreen();
      setFull(false);
    } else {
      setFull(true);
      try {
        await host.current?.requestFullscreen();
      } catch {
        /* CSS fullscreen works when native fullscreen is unavailable. */
      }
    }
  };
  return (
    <div ref={host} className={`fixed-preview ${full ? "recording-view" : ""}`}>
      <div
        className="scaled-preview"
        style={{ width: width * scale, height: height * scale }}
      >
        <div
          className="fixed-preview-surface"
          style={{ width, height, transform: `scale(${scale})` }}
        >
          {children}
        </div>
      </div>
      <div className="floating-preview-controls">
        {controls && (
          <>
            <button
              className="preview-play-toggle"
              aria-label={playing ? "Pause playback" : "Play playback"}
              onClick={onPlay}
            >
              {playing ? <Pause size={17} /> : <Play size={17} />}
            </button>
            <button aria-label="Restart playback" onClick={onRestart}>
              <RotateCcw size={16} />
            </button>
            <button aria-label="Playback speed" onClick={onSpeed}>
              {speed}×
            </button>
          </>
        )}
        <button
          className="preview-fullscreen-toggle"
          aria-label={full ? "Exit fullscreen" : "Fullscreen preview"}
          onClick={toggle}
        >
          {full ? <Minimize size={17} /> : <Maximize size={17} />}
        </button>
        <button
          aria-label={
            controls ? "Hide playback controls" : "Show playback controls"
          }
          onClick={() => setControls(!controls)}
        >
          <MoreHorizontal size={18} />
        </button>
      </div>
    </div>
  );
}
