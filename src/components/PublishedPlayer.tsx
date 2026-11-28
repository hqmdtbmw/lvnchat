import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { PlayerManifest } from "../core/interactivePlayer";
import { BootScreen } from "./BootScreen";
import { cloudEnabled } from "../core/deployment";
import { chatLook, messageClock, readableChatAccent, voiceClock } from "../core/chatLook";
import { wallpaperPatternStyle, wallpaperSettings } from "../core/wallpaper";
import { computeEmotionWaveform } from "../core/voiceEngine";
import "./publishedPlayer.css";

type EventKind = "start" | "scene" | "choice" | "ending";
type PlayerLine = PlayerManifest["scenes"][number]["lines"][number];
type PublicData = { version: number; manifest: PlayerManifest; review: boolean };

export function PublishedEpisode({ id, version, reviewToken }: { id: string; version?: string; reviewToken?: string }) {
  const [data, setData] = useState<PublicData>();
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const location = reviewToken ? `review/${encodeURIComponent(version || "")}/${encodeURIComponent(reviewToken)}` : "play";
    const request = cloudEnabled
      ? import("../core/firebaseReleases").then(cloud => cloud.loadCloudEpisode(id, version, reviewToken))
      : fetch(`/api/releases/${encodeURIComponent(id)}/${location}`, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error("This episode or review link is unavailable.");
        return response.json() as Promise<PublicData>;
      });
    void request.then(result => { if (!controller.signal.aborted) setData(result); })
      .catch(reason => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Could not load the episode."); });
    return () => controller.abort();
  }, [id, version, reviewToken]);
  if (!data) return error ? <main className="published-player"><p role="alert">{error}</p><a href="/">Open Studio</a></main> : <BootScreen label="Opening episode…" />;
  return <AudiencePlayer manifest={data.manifest} review={data.review} track={data.review ? undefined : async (run, kind, scene, choice) => {
    if (cloudEnabled) {
      await (await import("../core/firebaseReleases")).trackCloudEpisode(id, data.version, run, kind, scene, choice);
      return;
    }
    await fetch(`/api/releases/${id}/events`, { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ version: data.version, run, kind, scene, choice }) });
  }} />;
}

const safeMedia = (url: string | undefined, category: string) => url?.startsWith("https://") || url?.startsWith(`data:${category}/`) ? url : undefined;

function AudienceVoice({ url, line }: { url: string; line: PlayerLine }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [duration, setDuration] = useState(line.voiceDuration ?? 0);
  const bars = line.waveform?.slice(0, 30) || computeEmotionWaveform(line.text, "normal", 24);
  const progress = duration ? elapsed / duration : 0;
  return <div className="published-voice" data-playing={playing}>
    <audio ref={audio} src={url} preload="metadata"
      onLoadedMetadata={event => { if (Number.isFinite(event.currentTarget.duration)) setDuration(event.currentTarget.duration); }}
      onTimeUpdate={event => setElapsed(event.currentTarget.currentTime)}
      onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
    <button type="button" aria-label={playing ? "Pause voice note" : "Play voice note"} onClick={() => {
      if (playing) audio.current?.pause();
      else void audio.current?.play().catch(() => setPlaying(false));
    }}>{playing ? "Ⅱ" : "▶"}</button>
    <div className="published-voice-track" style={{ "--voice-progress": `${progress * 100}%` } as CSSProperties}>
      <div className="published-wave" aria-hidden="true">{bars.map((amp, index) =>
        <i key={index} data-passed={(index + .5) / bars.length <= progress} style={{ height: `${Math.round(5 + amp * 16)}px` }} />)}</div>
      <input type="range" min={0} max={duration || 1} step={0.05} value={elapsed} disabled={!duration}
        aria-label="Seek voice note" aria-valuetext={voiceClock(elapsed)} onChange={event => {
          const time = Number(event.currentTarget.value);
          if (audio.current) audio.current.currentTime = time;
          setElapsed(time);
        }} />
      <small>{voiceClock(playing || elapsed > 0 ? elapsed : duration)}</small>
    </div>
  </div>;
}

export function AudiencePlayer({ manifest, review = false, track }: {
  manifest: PlayerManifest;
  review?: boolean;
  track?: (run: string, kind: EventKind, scene: string, choice?: string) => Promise<void>;
}) {
  const [sceneId, setSceneId] = useState<string | undefined>(manifest.entry);
  const [shown, setShown] = useState(0);
  const [phase, setPhase] = useState<"ready" | "playing" | "done">("ready");
  const [reply, setReply] = useState("");
  const [exchange, setExchange] = useState<{ message: string; answer: string; choice?: string }>();
  const [dark, setDark] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const run = useRef("");
  const queue = useRef(Promise.resolve());
  const stream = useRef<HTMLDivElement>(null);
  const scene = manifest.scenes.find(item => item.id === sceneId);

  function log(kind: EventKind, scene: string, choice?: string) {
    const token = run.current;
    if (!track || !token) return;
    queue.current = queue.current.then(() => track(token, kind, scene, choice)).catch(() => undefined);
  }
  const cancel = () => { for (const timer of timers.current) clearTimeout(timer); timers.current = []; };
  useEffect(() => cancel, []);
  useEffect(() => {
    if (stream.current) stream.current.scrollTop = stream.current.scrollHeight;
  }, [shown, exchange]);
  if (!scene) return <p role="alert">This episode has no opening scene.</p>;

  const finish = () => {
    cancel();
    setShown(scene.lines.length);
    setPhase("done");
    if (!scene.choices.length) log("ending", scene.id);
  };
  const play = () => {
    if (!run.current) { run.current = crypto.randomUUID(); log("start", scene.id); }
    log("scene", scene.id);
    setPhase("playing");
    scene.lines.forEach((line, index) => timers.current.push(setTimeout(() => setShown(count => Math.max(count, index + 1)), line.at)));
    timers.current.push(setTimeout(finish, scene.duration));
  };
  const open = (target?: string) => {
    cancel();
    setSceneId(target);
    setShown(0);
    setReply("");
    setExchange(undefined);
    setPhase("ready");
  };
  const options = exchange?.choice ? scene.choices.filter(choice => choice.id === exchange.choice) : scene.choices;

  const palette = chatLook(dark);
  const renderLine = (line: PlayerLine, i: number) => {
    const url = safeMedia(line.image, "image");
    const audio = safeMedia(line.audio, "audio");
    const burst = line.burst ?? true;
    const quoteColor = readableChatAccent(line.quote?.color, line.outgoing ? palette.outgoing : palette.incoming, palette.accent);
    return <article key={scene.id + ":" + i} className={`published-bubble ${line.notice ? "notice" : line.outgoing ? "outgoing" : "incoming"}`} data-burst={burst}>
      {!line.notice && burst && (scene.group ?? true) && !line.outgoing && <strong style={{ color: readableChatAccent(line.color, palette.incoming, palette.accent) }}>{line.name}</strong>}
      {line.forwarded && <small>» Forwarded</small>}
      {line.quote && <blockquote style={{ borderColor: quoteColor }}><strong style={{ color: quoteColor }}>{line.quote.name}</strong>{line.quote.text}</blockquote>}
      {url && <img src={url} alt="Shared image" />}
      {audio && <AudienceVoice url={audio} line={line} />}
      <p>{line.text || (line.voice ? "Voice note" : "")}</p><time>{messageClock(line.time)}</time>
    </article>;
  };

  const customWallpaper = safeMedia(scene.wallpaper?.wallpaperImage, "image");
  const wall = wallpaperSettings({ platform: scene.platform, ...scene.wallpaper, wallpaperImage: customWallpaper }, dark);
  const style = {
    "--page": palette.background, "--panel": palette.header, "--text": palette.text, "--muted": palette.muted,
    "--stream": palette.background, "--out": palette.outgoing, "--in": palette.incoming, "--accent": palette.accent,
  } as CSSProperties;
  return (
    <main className={`published-player ${dark ? "published-dark" : ""}`} style={style}>
      <header>
        <div>{review && <small>Private review · audience stats off</small>}<h1>{manifest.title}</h1><p>{scene.title} · {scene.contact}</p>{scene.group && <small>{scene.subtitle}</small>}</div>
        <button type="button" onClick={() => setDark(!dark)} aria-pressed={dark}>{dark ? "Light" : "Dark"}</button>
      </header>
      <div className="published-conversation">
        <div className="published-wallpaper" aria-hidden="true" style={{
          backgroundColor: wall.color,
          backgroundImage: customWallpaper ? `url(${JSON.stringify(customWallpaper)})` : undefined,
          filter: `brightness(${wall.brightness})`,
        }}>
          {wall.pattern && <div className="published-pattern" style={wallpaperPatternStyle(wall)} />}
        </div>
        <div className="published-stream" ref={stream} role="log" aria-label="Conversation">
          {scene.lines.slice(0, shown).map(renderLine)}
          {exchange && <><article className="published-bubble outgoing"><strong>You</strong><p>{exchange.message}</p></article>
            <article className="published-bubble incoming"><strong>{scene.reply?.speaker}</strong><p>{exchange.answer}</p></article></>}
        </div>
      </div>
      <footer>
        {phase === "ready" && <button className="published-primary" onClick={play}>Play scene</button>}
        {phase === "playing" && <button onClick={finish}>Show all messages</button>}
        {phase === "done" && scene.reply && !exchange && (
          <form onSubmit={event => {
            event.preventDefault();
            const message = reply.trim();
            if (!message || !scene.reply) return;
            const match = scene.reply.rules.find(rule => rule.keyword.trim() && message.toLocaleLowerCase().includes(rule.keyword.trim().toLocaleLowerCase()));
            setExchange({ message, answer: match?.response || scene.reply.fallback, choice: match?.choiceId });
          }}>
            <label>{scene.reply.prompt}<input value={reply} onChange={event => setReply(event.target.value)} maxLength={240} aria-label="Your reply" required /></label>
            <button type="submit" className="published-primary">Send reply</button>
          </form>
        )}
        {phase === "done" && (!scene.reply || exchange) && (
          options.length ? options.map(choice => <button key={choice.id} className="published-primary" onClick={() => {
            log("choice", scene.id, choice.id);
            open(choice.targetId);
          }}>{choice.label}</button>) : <p role="status">You reached an ending.</p>
        )}
        <button onClick={() => { run.current = ""; open(manifest.entry); }}>Replay episode</button>
        {!review && cloudEnabled && <a href="/privacy" target="_blank" rel="noreferrer">Privacy &amp; usage</a>}
      </footer>
    </main>
  );
}
