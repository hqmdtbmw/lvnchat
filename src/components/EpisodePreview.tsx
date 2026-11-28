import { useEffect, useMemo, useRef, useState } from "react";
import { episodePlayback, sampleEpisodePlayback, type EpisodeClip } from "../core/episode";
import { playPlatformMessageSound, playSoundEffect } from "../core/audioEngine";
import { prepareVideoArtwork, renderCanvasFrame, videoFrameSize } from "../core/videoExporter";

export function EpisodePreview({ clips, onFinish, onPlay, darkMode = false, viewMode = "mobile" }: { clips: EpisodeClip[]; onFinish?: () => void; onPlay?: () => void; darkMode?: boolean; viewMode?: "mobile" | "desktop" }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const cursor = useRef(0);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [sound, setSound] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const sequence = useMemo(() => episodePlayback(clips), [clips]);
  const sample = sampleEpisodePlayback(sequence, time);
  const size = videoFrameSize(viewMode, viewMode === "desktop" ? "16:9" : "9:16");

  useEffect(() => {
    let active = true;
    void Promise.all(clips.map(clip => prepareVideoArtwork(clip.session, clip.session.messages.slice(clip.start, clip.end))))
      .then(() => { if (active) setLoading(false); })
      .catch(() => { if (active) { setError("Some preview artwork could not load."); setLoading(false); } });
    return () => { active = false; audio.current?.pause(); };
  }, [clips]);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !sample || loading) return;
    const { scene, shown, typing, elapsed } = sample;
    const voiceIndex = scene.messages.slice(0, shown).findLastIndex(message => message.mediaType === "voice-note");
    const voice = scene.messages[voiceIndex];
    const voiceProgress = voice ? (elapsed - scene.cues[voiceIndex].deliver) / ((voice.voiceDurationSec || 5) * 1000) : 0;
    renderCanvasFrame({
      ctx, width: size.width, height: size.height, session: scene.clip.session,
      messages: scene.messages.slice(0, shown),
      typingMsg: typing?.typing ? scene.messages[shown] : null, composerText: typing?.composerText || "",
      viewMode, darkMode,
      showEndingOverlay: scene.clip.end === scene.clip.session.messages.length && elapsed >= scene.ending,
      activeVoiceMsgId: voiceProgress < 1 ? voice?.id : undefined, activeVoiceProgress: voiceProgress,
    });
  }, [sample, loading, size.width, size.height, viewMode, darkMode]);

  useEffect(() => {
    if (!playing || loading) return;
    let frame: number;
    let last = performance.now();
    const tick = (now: number) => {
      const previous = cursor.current;
      const next = Math.min(sequence.total, previous + (document.hidden ? 0 : Math.min(100, now - last)));
      last = now;
      if (sound) {
        for (const scene of sequence.scenes) {
          if (scene.start > next || scene.end <= previous) continue;
          scene.cues.forEach((cue, index) => {
            const at = scene.start + cue.deliver;
            if (at <= previous || at > next) return;
            const message = scene.messages[index];
            playPlatformMessageSound(scene.clip.session.platform, message.type !== "chat" ? "system" : message.isMe ? "outgoing" : "incoming");
            if (message.sfx) playSoundEffect(message.sfx);
            if (message.mediaType === "voice-note" && message.voiceAudioUrl) {
              audio.current?.pause();
              audio.current = new Audio(message.voiceAudioUrl);
              void audio.current.play().catch(() => undefined);
            }
          });
        }
      }
      cursor.current = next;
      setTime(next);
      if (next === sequence.total) { setPlaying(false); onFinish?.(); }
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, loading, sequence, sound, onFinish]);

  const seek = (value: number) => {
    audio.current?.pause();
    cursor.current = value;
    setTime(value);
  };

  return (
    <section className="episode-preview" aria-label="Episode rehearsal">
      <canvas ref={canvas} width={size.width} height={Math.ceil(size.height)} aria-label={sample ? `Chat preview for ${sample.scene.clip.title}` : "Chat preview"} />
      <div className="episode-preview-controls">
        <h3>{sample?.scene.clip.title || "Episode rehearsal"}</h3>
        {error && <p role="status">{error}</p>}
        <div className="episode-actions">
          <button className="primary-button" disabled={loading} onClick={() => {
            if (playing) audio.current?.pause();
            if (!playing && time >= sequence.total) seek(0);
            if (!playing) onPlay?.();
            setPlaying(!playing);
          }}>{loading ? "Preparing preview…" : playing ? "Pause rehearsal" : "Play episode"}</button>
          <button className="secondary-button" aria-pressed={sound} onClick={() => {
            if (sound) audio.current?.pause();
            setSound(!sound);
          }}>{sound ? "Mute" : "Enable sound"}</button>
        </div>
        <input type="range" aria-label="Episode position" min="0" max={sequence.total} value={time} onChange={event => seek(Number(event.target.value))} />
        <label>Jump to scene
          <select aria-label="Jump to scene" value={sample?.index ?? 0} onChange={event => seek(sequence.scenes[Number(event.target.value)].start)}>
            {sequence.scenes.map((scene, index) => <option key={scene.clip.id} value={index}>{index + 1}. {scene.clip.title}</option>)}
          </select>
        </label>
      </div>
    </section>
  );
}
