import { useEffect, useRef, useState } from "react";
import type { Episode, EpisodeClip, EpisodeScene } from "../core/episode";
import { buildPlayerManifest } from "../core/interactivePlayer";
import { buildReleasePack } from "../core/releasePack";
import { downloadFile, fileSlug, screenshotDownload, type DownloadFile } from "../core/screenshotExport";
import { getSeasons, saveSeason } from "../core/storageService";
import { canonizeEpisode, nextSeasonEpisode, type Season } from "../core/season";
import { cloudEnabled } from "../core/deployment";

interface ReleaseRef { id: string; manageToken: string; review: Record<number, string> }
interface VersionRow { version: number; title: string; created: number }
interface Metrics { starts: number; scenes: { title: string; entered: number; ended: number; choices: { label: string; count: number }[] }[] }
type ReleaseReview = { version: number; reviewToken: string };

function readRelease(episodeId: string): ReleaseRef | null {
  try { return JSON.parse(localStorage.getItem(`lvnchat_release:${episodeId}`) || "null"); }
  catch { return null; }
}
async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`/api/releases${path}`, options);
  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw new Error("Publishing needs the LvnChat release server. Start the built app with npm run serve or open its deployed URL.");
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "The release request failed.");
  return data as T;
}
const request = (method: string, value: unknown, authorization?: string, key?: string): RequestInit => ({
  method, body: JSON.stringify(value),
  headers: { "Content-Type": "application/json", ...(authorization ? { Authorization: `Bearer ${authorization}` } : {}), ...(key ? { "X-Studio-Key": key } : {}) },
});

export function ReleaseDesk({ episode, darkMode, allClips, route, routeClips, onSeasonDraft, onSeasonSelected }: {
  episode: Episode; darkMode: boolean; allClips: EpisodeClip[]; route: EpisodeScene[]; routeClips: EpisodeClip[];
  onSeasonDraft: (episode: Episode) => void; onSeasonSelected: (id: string) => void;
}) {
  const [release, setRelease] = useState(() => readRelease(episode.id));
  const [active, setActive] = useState<number | null>(null);
  const [rows, setRows] = useState<VersionRow[]>([]);
  const [version, setVersion] = useState(0);
  const [key, setKey] = useState("");
  const [metrics, setMetrics] = useState<Metrics>();
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [seasonId, setSeasonId] = useState(episode.seasonId || "");
  const [seasonTitle, setSeasonTitle] = useState("");
  const [files, setFiles] = useState<DownloadFile[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [preview, setPreview] = useState(0);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const currentTask = useRef<AbortController | null>(null);
  const season = seasons.find(item => item.id === seasonId);
  const publicUrl = release && active ? `${location.origin}/play/${release.id}` : "";
  const review = release?.review[version];
  const reviewUrl = release && review ? `${location.origin}/review/${release.id}/${version}/${review}` : "";

  const refresh = async (entry: ReleaseRef) => {
    const result = cloudEnabled
      ? await (await import("../core/firebaseReleases")).cloudVersions(entry.id)
      : await api<{ active: number | null; versions: VersionRow[] }>(`/${entry.id}/versions`, { headers: { Authorization: `Bearer ${entry.manageToken}` } });
    setActive(result.active);
    setRows(result.versions);
    setVersion(previous => result.versions.some(item => item.version === previous) ? previous : result.versions[0]?.version ?? 0);
  };
  useEffect(() => {
    let mounted = true;
    void getSeasons().then(items => { if (mounted) setSeasons(items); })
      .catch(() => { if (mounted) setError("Could not load seasons."); });
    const existing = readRelease(episode.id);
    if (existing) void refresh(existing).catch(reason => { if (mounted) setError(reason.message); });
    return () => { mounted = false; currentTask.current?.abort(); };
  }, [episode.id]);
  useEffect(() => {
    const urls = files.map(file => URL.createObjectURL(file.blob));
    setPreviews(urls);
    return () => urls.forEach(url => URL.revokeObjectURL(url));
  }, [files]);

  const run = async (label: string, work: (signal: AbortSignal) => Promise<void>) => {
    if (currentTask.current) return;
    const controller = new AbortController();
    currentTask.current = controller;
    setBusy(label);
    setError("");
    setStatus("");
    try { await work(controller.signal); }
    catch (reason) {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "The operation failed.");
    } finally { currentTask.current = null; setBusy(""); }
  };

  const publishDraft = () => void run("Saving review version…", async () => {
    const manifest = buildPlayerManifest(episode, allClips);
    let entry = release;
    let result: ReleaseReview;
    if (cloudEnabled) {
      const created = await (await import("../core/firebaseReleases")).saveCloudRelease(manifest, entry?.id);
      entry ??= { id: created.id, manageToken: created.manageToken, review: {} };
      result = created;
    } else if (entry) {
      result = await api<ReleaseReview>(`/${entry.id}/versions`, request("POST", { manifest }, entry.manageToken));
    } else {
      const created = await api<ReleaseReview & { id: string; manageToken: string }>("", request("POST", { manifest }, undefined, key));
      entry = { id: created.id, manageToken: created.manageToken, review: {} };
      result = created;
    }
    const next = { ...entry, review: { ...entry.review, [result.version]: result.reviewToken } };
    localStorage.setItem(`lvnchat_release:${episode.id}`, JSON.stringify(next));
    setRelease(next);
    setVersion(result.version);
    setMetrics(undefined);
    await refresh(next);
    setStatus("Private review version saved.");
  });
  const setPublic = (next: number | null) => void run(next ? "Publishing this version…" : "Removing the public release…", async () => {
    if (!release) return;
    if (cloudEnabled) await (await import("../core/firebaseReleases")).setCloudPublic(release.id, next);
    else await api(`/${release.id}/active`, request("PUT", { version: next }, release.manageToken));
    setActive(next);
    setStatus(next ? `Version ${next} is public.` : "Public playback is off.");
  });

  const newSeason = () => void run("Creating season…", async () => {
    const next = { id: crypto.randomUUID(), title: seasonTitle.trim(), episodes: [], updatedAt: Date.now() };
    await saveSeason(next);
    setSeasons([next, ...seasons]);
    setSeasonId(next.id);
    onSeasonSelected(next.id);
    setSeasonTitle("");
    setStatus("Season created.");
  });

  return (
    <section className="release-desk" aria-label="Release desk">
      <fieldset disabled={Boolean(busy)} className="release-card">
        <h3>Publish and review</h3>
        <p>Save a private version first. Publishing makes the selected version available at the public link.</p>
        {cloudEnabled && <p>Publishing uses a verified email. <a href="/account" target="_blank" rel="noreferrer">Manage account</a></p>}
        {!cloudEnabled && !release && <label>Publishing key (if required)<input type="password" autoComplete="off" value={key} onChange={event => setKey(event.target.value)} /></label>}
        <button type="button" className="secondary-button" disabled={!allClips.length} onClick={publishDraft}>Create review version</button>
        {release && rows.length > 0 && <>
          <label>Release version<select aria-label="Release version" value={version} onChange={event => { setVersion(Number(event.target.value)); setMetrics(undefined); }}>
            {rows.map(row => <option key={row.version} value={row.version}>Version {row.version}{row.version === active ? " · Live" : ""} · {row.title}</option>)}
          </select></label>
          {reviewUrl && <label>Private review link<input readOnly value={reviewUrl} onFocus={event => event.target.select()} /></label>}
          {publicUrl && <label>Public link<input readOnly value={publicUrl} onFocus={event => event.target.select()} /></label>}
          <div className="episode-actions">
            {reviewUrl && <a className="secondary-button" href={reviewUrl} target="_blank" rel="noreferrer">Open review</a>}
            {publicUrl && <a className="secondary-button" href={publicUrl} target="_blank" rel="noreferrer">Open public player</a>}
            <button type="button" className="primary-button" disabled={!version || active === version} onClick={() => setPublic(version)}>Publish selected version</button>
            {active && <button type="button" className="secondary-button" onClick={() => setPublic(null)}>Unpublish</button>}
          </div>
          <button type="button" className="secondary-button" disabled={!version} onClick={() => void run("Loading audience stats…", async () => {
            setMetrics(cloudEnabled
              ? await (await import("../core/firebaseReleases")).cloudEpisodeMetrics(release.id, version)
              : await api<Metrics>(`/${release.id}/metrics/${version}`, { headers: { Authorization: `Bearer ${release.manageToken}` } }));
          })}>Load audience stats</button>
          {metrics && <>
            <h3>{metrics.starts} starts · {metrics.scenes.reduce((sum, scene) => sum + scene.ended, 0)} endings reached</h3>
            <div className="release-metrics">{metrics.scenes.map((scene, index) => <div className="episode-card" key={index}>
              <strong>{scene.title}</strong>
              <p>{scene.entered} entered · {Math.max(0, scene.entered - scene.ended - scene.choices.reduce((sum, item) => sum + item.count, 0))} with no recorded exit</p>
              {scene.ended > 0 && <p>{scene.ended} completed this ending</p>}
              {scene.choices.map((choice, number) => <p key={number}>{choice.label}: {choice.count}</p>)}
            </div>)}</div>
          </>}
        </>}
      </fieldset>

      <fieldset disabled={Boolean(busy)} className="release-card">
        <h3>Season canon</h3>
        <div className="episode-columns">
          <label>Season<select aria-label="Season" value={seasonId} onChange={event => { setSeasonId(event.target.value); onSeasonSelected(event.target.value); }}>
            <option value="">Choose a season</option>{seasons.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select></label>
          <label>New season name<input value={seasonTitle} maxLength={90} onChange={event => setSeasonTitle(event.target.value)} /></label>
        </div>
        <div className="episode-actions">
          <button type="button" className="secondary-button" disabled={!seasonTitle.trim()} onClick={newSeason}>Create season</button>
          <button type="button" className="secondary-button" disabled={!season || !route.length} onClick={() => void run("Saving season canon…", async () => {
            if (!season) return;
            const next = canonizeEpisode(season, episode, route, routeClips);
            await saveSeason(next);
            setSeasons(seasons.map(item => item.id === next.id ? next : item));
            setStatus("This route is now canon for the season.");
          })}>Make selected route canon</button>
          <button type="button" className="primary-button" disabled={!season?.episodes.length} onClick={() => {
            if (season) onSeasonDraft(nextSeasonEpisode(season));
          }}>Create next episode</button>
        </div>
        {!route.length && <p>Choose a complete route in Rehearse to use it for canon.</p>}
        {season && <ol>{season.episodes.map((item, index) => <li key={item.episodeId}><strong>{index + 1}. {item.title}</strong><p>{item.route.join(" → ")}</p><small>{item.ending}</small></li>)}</ol>}
      </fieldset>

      <fieldset disabled={Boolean(busy)} className="release-card">
        <h3>Release pack</h3>
        <p>Prepare a silent trailer, screenshot carousel, thumbnail, caption, and playable file from this episode.</p>
        <button type="button" className="primary-button" disabled={!routeClips.length || !allClips.length} onClick={() => void run("Building release pack…", async signal => {
          setFiles(await buildReleasePack(episode, routeClips, allClips, publicUrl, darkMode, signal, setBusy));
          setPreview(0);
          setStatus("Release pack ready for review.");
        })}>Build release pack</button>
        {!!files.length && <>
          <label>Preview asset<select aria-label="Preview asset" value={preview} onChange={event => setPreview(Number(event.target.value))}>
            {files.map((file, index) => <option value={index} key={file.name}>{file.name}</option>)}
          </select></label>
          {previews[preview] && (files[preview].blob.type.startsWith("image/")
            ? <img className="release-asset" src={previews[preview]} alt={files[preview].name} />
            : files[preview].blob.type.startsWith("video/") ? <video className="release-asset" controls src={previews[preview]}/>
            : <iframe title={files[preview].name} sandbox={files[preview].blob.type.startsWith("text/html") ? "allow-scripts" : ""} src={previews[preview]}/>)}
          <div className="episode-actions">
            <button type="button" className="secondary-button" onClick={() => downloadFile(files[preview])}>Download asset</button>
            <button type="button" className="primary-button" onClick={() => void run("Packing files…", async signal => {
              downloadFile(await screenshotDownload(files, `${fileSlug(episode.title)}-release-pack.zip`, signal));
            })}>Download release pack</button>
          </div>
        </>}
      </fieldset>
      <div aria-live="polite">{error ? <p role="alert">{error}</p> : <p>{busy || status}</p>}</div>
      {busy && <button type="button" className="secondary-button" onClick={() => { currentTask.current?.abort(); setStatus("Cancellation requested."); }}>Cancel</button>}
    </section>
  );
}
