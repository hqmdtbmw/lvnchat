import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Clapperboard, X } from "lucide-react";
import type { ChatSession, PlatformSkinType } from "../types/chat";
import {
  addEpisodeChat, episodeSceneContext, EPISODE_PLATFORMS, EPISODE_SCENE_LIMIT, knowledgeBefore, newEpisode,
  resolveEpisodeClip, type Episode, type EpisodeScene,
} from "../core/episode";
import { generateEpisodeScene, planEpisode } from "../core/episodeAi";
import { getEpisodes, saveEpisode } from "../core/storageService";
import { exportEpisodeVideo } from "../core/videoExporter";
import { EpisodePreview } from "./EpisodePreview";
import { InteractiveEpisode } from "./InteractiveEpisode";
import { ReleaseDesk } from "./ReleaseDesk";
import { AudiencePlayer } from "./PublishedPlayer";
import { buildPlayerManifest, downloadInteractiveEpisode } from "../core/interactivePlayer";
import { inspectEpisodeRoutes, resolveEpisodeRoute, reviewEpisodeRoute, revealToScene } from "../core/episodeRoutes";
import { downloadFile, fileSlug, renderEpisodeScreenshots, screenshotDownload } from "../core/screenshotExport";
import { Modal } from "./Modal";

type View = "timeline" | "continuity" | "plan" | "preview" | "player" | "release";
const views: { id: View; label: string }[] = [
  { id: "timeline", label: "Timeline" }, { id: "continuity", label: "Continuity" },
  { id: "plan", label: "AI plan" }, { id: "preview", label: "Rehearse" }, { id: "player", label: "Play" }, { id: "release", label: "Release" },
];
const labels = { whatsapp: "WhatsApp", imessage: "iMessage", messenger: "Messenger", instagram: "Instagram DM", discord: "Discord" };

function toggle(values: string[], value: string) {
  return values.includes(value) ? values.filter(item => item !== value) : [...values, value];
}

export function EpisodeStudio({ initialEpisode, chats, activeChatId, darkMode, viewMode, onClose, onChat, onPublished }: {
  initialEpisode?: Episode | null;
  chats: ChatSession[];
  activeChatId: string;
  darkMode: boolean;
  viewMode: "mobile" | "desktop";
  onClose: () => void;
  onChat: (id: string) => void;
  onPublished: (chats: ChatSession[]) => void;
}) {
  const [saved, setSaved] = useState<Episode[]>([]);
  const [draft, setDraft] = useState<Episode>(() => initialEpisode || newEpisode());
  const [view, setView] = useState<View>(initialEpisode ? "preview" : "timeline");
  const [selectedId, select] = useState("");
  const [chatId, setChatId] = useState(activeChatId);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [routeChoices, setRouteChoices] = useState<Record<string, string>>({});
  const [photoFormat, setPhotoFormat] = useState<"portrait" | "social" | "wide">(viewMode === "desktop" ? "wide" : "portrait");
  const [includeAudio, setIncludeAudio] = useState(true);
  const request = useRef<AbortController | null>(null);
  const canCancel = busy.startsWith("Planning") || busy.startsWith("Generating")
    || busy.startsWith("Preparing episode video") || busy.startsWith("Capturing screenshots") || busy.includes("%");
  const dirty = draft !== saved.find(episode => episode.id === draft.id);
  const changed = dirty && Boolean(draft.title !== "Untitled episode" || draft.premise || draft.scenes.length || draft.cast.length || draft.facts.length
    || saved.some(episode => episode.id === draft.id));
  const scene = draft.scenes.find(item => item.id === selectedId) ?? draft.scenes[0];
  const sceneIndex = scene ? draft.scenes.indexOf(scene) : -1;
  const source = chats.find(chat => chat.id === scene?.sourceId);
  const clips = useMemo(() => draft.scenes.flatMap(item => resolveEpisodeClip(draft, item, chats) ?? []), [draft, chats]);
  const graph = inspectEpisodeRoutes(draft);
  const branching = draft.scenes.some(item => item.choices?.length || item.endRoute);
  const route = resolveEpisodeRoute(draft, routeChoices);
  const routeClips = useMemo(() => {
    const path = resolveEpisodeRoute(draft, routeChoices).scenes;
    return path.flatMap(item => clips.find(clip => clip.id === item.id) ?? []);
  }, [draft, routeChoices, clips]);
  const playable = !graph.errors.length && route.complete && routeClips.length === route.scenes.length;
  const shareable = !graph.errors.length && graph.ordered.length > 0 && graph.ordered.every(item => clips.some(clip => clip.id === item.id));
  const allPlayableClips = shareable ? clips.filter(clip => graph.ordered.some(item => item.id === clip.id)) : [];
  const routeWarnings = reviewEpisodeRoute(draft, route.scenes, routeClips);
  const missing = graph.ordered.filter(item => !item.sourceId || !chats.some(chat => chat.id === item.sourceId));
  const stale = draft.scenes.filter((item, index) => item.generatedContext && item.generatedContext !== episodeSceneContext(draft, index));
  const before = knowledgeBefore(draft, Math.max(0, sceneIndex));
  const after = scene ? revealToScene(before, scene) : before;

  useEffect(() => {
    let active = true;
    void getEpisodes().then(items => {
      if (!active) return;
      setSaved(items);
      if (!initialEpisode && items[0]) setDraft(items[0]);
      setReady(true);
    }).catch(() => {
      if (active) { setError("Browser storage could not load saved episodes."); setReady(true); }
    });
    return () => { active = false; request.current?.abort(); };
  }, [initialEpisode]);

  const edit = (patch: Partial<Episode>) => {
    setDraft(previous => ({ ...previous, ...patch }));
    setStatus("");
  };
  const editScene = (patch: Partial<EpisodeScene>) => {
    if (scene) edit({ scenes: draft.scenes.map(item => item.id === scene.id ? { ...item, ...patch } : item) });
  };
  const persist = async (episode: Episode, generated: ChatSession[] = []) => {
    const item = { ...episode, title: episode.title.trim() || "Untitled episode", updatedAt: Date.now() };
    await saveEpisode(item, generated);
    setDraft(item);
    setSaved(previous => [item, ...previous.filter(other => other.id !== item.id)]);
    if (generated.length) onPublished(generated);
    return item;
  };
  const run = async (label: string, work: (signal: AbortSignal) => Promise<void>) => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(label);
    setError("");
    setStatus("");
    try { await work(controller.signal); }
    catch (failure) {
      if (controller.signal.aborted) setStatus("Cancelled.");
      else setError(failure instanceof Error ? failure.message : "The episode operation failed.");
    } finally {
      request.current = null;
      setBusy("");
    }
  };
  const close = () => {
    if (!ready) { onClose(); return; }
    void run("Saving episode…", async () => {
      if (changed) await persist(draft);
      onClose();
    });
  };
  const changeEpisode = (next: Episode) => void run("Opening episode…", async () => {
    if (changed) await persist(draft);
    setDraft(next);
    setRouteChoices({});
    select("");
    setView("timeline");
  });
  const addPlanned = () => {
    const castIds = draft.cast.slice(0, 2).map(person => person.id);
    const next: EpisodeScene = { id: crypto.randomUUID(), title: `Scene ${draft.scenes.length + 1}`, beat: "",
      platform: "whatsapp", castIds, povId: castIds[0] || "", reveals: [] };
    edit({ scenes: [...draft.scenes, next] });
    select(next.id);
  };
  const move = (offset: number) => {
    const target = sceneIndex + offset;
    if (target < 0 || target >= draft.scenes.length) return;
    const list = [...draft.scenes];
    [list[sceneIndex], list[target]] = [list[target], list[sceneIndex]];
    edit({ scenes: list });
  };
  const generate = (targets: EpisodeScene[]) => void run("Generating planned scenes…", async signal => {
    if (graph.errors.length) throw new Error("Fix the episode route errors before generating scenes.");
    let episode = draft;
    const generated: ChatSession[] = [];
    for (const item of targets) {
      const index = episode.scenes.findIndex(value => value.id === item.id);
      setBusy(`Generating scene ${index + 1} of ${episode.scenes.length}…`);
      const chat = await generateEpisodeScene(episode, index, [...chats, ...generated], signal);
      generated.push(chat);
      episode = { ...episode, scenes: episode.scenes.map(value => value.id === item.id
        ? { ...value, sourceId: chat.id, castMap: undefined, start: undefined, end: undefined, generatedContext: episodeSceneContext(episode, index) } : value) };
    }
    if (signal.aborted) return;
    setBusy("Saving generated scenes…");
    await persist(episode, generated);
    setView("timeline");
    setStatus(`Saved ${generated.length} ${generated.length === 1 ? "scene" : "scenes"} and linked the chats to this episode.`);
  });
  const exportVideo = () => void run("Preparing episode video…", async signal => {
    const result = await exportEpisodeVideo(routeClips, { resolution: 1080, fps: 30, aspectRatio: viewMode === "desktop" ? "16:9" : "9:16", viewMode,
      darkMode, includeAudio, signal }, (pct, message) => setBusy(`${pct}% · ${message || "Rendering episode"}`));
    if (signal.aborted) return;
    const url = URL.createObjectURL(result.blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${draft.title.replace(/[^\w -]/g, "") || "episode"}.${result.extension}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus("Episode video exported.");
  });

  const exportScreenshots = () => void run("Capturing screenshots…", async signal => {
    const files = await renderEpisodeScreenshots(routeClips, { title: draft.title, format: photoFormat, darkMode, signal },
      (finished, total) => setBusy(`Capturing screenshots · ${finished}/${total} scenes`));
    const file = await screenshotDownload(files, `${fileSlug(draft.title)}-screenshots.zip`, signal);
    signal.throwIfAborted();
    downloadFile(file);
    setStatus(`Saved ${files.length} ${files.length === 1 ? "screenshot" : "screenshots"}.`);
  });

  return (
    <Modal label="Episode studio" className="episode-dialog" locked={Boolean(busy)} onClose={close}>
      <div className="episode-workspace">
        <header className="episode-header">
          <h2><Clapperboard size={20} /> Episode studio</h2>
          <button className="dialog-close" aria-label="Close episode studio" disabled={Boolean(busy)} onClick={close}><X size={20} /></button>
        </header>
        <div className="episode-tabs" aria-label="Episode sections" role="group">
          {views.map(item => <button key={item.id} aria-pressed={view === item.id} disabled={Boolean(busy) || !ready}
            onClick={() => { setView(item.id); setStatus(""); }}>{item.label}</button>)}
        </div>
        <div className="episode-body">
          {!ready ? <p role="status">Loading episodes…</p> : (
            <fieldset disabled={Boolean(busy)} className="episode-fields">
              <div className="episode-columns">
                <label>Saved episodes
                  <select aria-label="Saved episodes" value={saved.some(item => item.id === draft.id) ? draft.id : ""} onChange={event => {
                    const next = saved.find(item => item.id === event.target.value);
                    if (next) changeEpisode(next);
                  }}>
                    <option value="">New episode</option>
                    {saved.map(item => <option value={item.id} key={item.id}>{item.title}</option>)}
                  </select>
                </label>
                <button className="secondary-button episode-align-end" onClick={() => changeEpisode(newEpisode())}>New episode</button>
              </div>
              <label>Episode title<input value={draft.title} maxLength={120} onChange={event => edit({ title: event.target.value })} /></label>

              {view === "timeline" && (
                <>
                  <div className="episode-actions episode-add">
                    <label>Existing chat
                      <select aria-label="Existing chat" value={chatId} onChange={event => setChatId(event.target.value)}>
                        <option value="">Choose a chat</option>
                        {chats.map(chat => <option key={chat.id} value={chat.id}>{chat.title}</option>)}
                      </select>
                    </label>
                    <button className="secondary-button" disabled={!chats.some(chat => chat.id === chatId) || draft.scenes.length >= EPISODE_SCENE_LIMIT} onClick={() => {
                      const chat = chats.find(item => item.id === chatId);
                      if (!chat) return;
                      const next = addEpisodeChat(draft, chat);
                      setDraft(next);
                      select(next.scenes.at(-1)?.id || "");
                    }}>Add chat</button>
                    <button className="secondary-button" disabled={draft.scenes.length >= EPISODE_SCENE_LIMIT} onClick={addPlanned}>Add planned scene</button>
                  </div>
                  <div className="episode-timeline">
                    <ol aria-label="Episode scenes">
                      {draft.scenes.map((item, index) => <li key={item.id}>
                        <button aria-pressed={scene?.id === item.id} onClick={() => select(item.id)}>
                          <strong>{index + 1}. {item.title}</strong>
                          <small>{labels[chats.find(chat => chat.id === item.sourceId)?.platform ?? item.platform]} · {item.sourceId ? stale.includes(item) ? "Review continuity" : "Linked chat" : "Planned"}</small>
                        </button>
                      </li>)}
                    </ol>
                    {scene && (
                      <section className="episode-card" aria-label="Scene settings">
                        <label>Scene title<input value={scene.title} maxLength={100} onChange={event => editScene({ title: event.target.value })} /></label>
                        <label>Scene beat<textarea aria-label="Scene beat" rows={2} value={scene.beat} maxLength={500} onChange={event => editScene({ beat: event.target.value })} /></label>
                        <div className="episode-columns">
                          <label>Platform<select aria-label="Platform" value={source?.platform ?? scene.platform} disabled={Boolean(source)} onChange={event => editScene({ platform: event.target.value as PlatformSkinType })}>
                            {EPISODE_PLATFORMS.map(platform => <option value={platform} key={platform}>{labels[platform]}</option>)}
                          </select></label>
                          <label>Phone owner<select aria-label="Phone owner" value={scene.povId} onChange={event => editScene({ povId: event.target.value })}>
                            <option value="">Choose a speaker</option>
                            {draft.cast.filter(person => scene.castIds.includes(person.id)).map(person => <option value={person.id} key={person.id}>{person.name}</option>)}
                          </select></label>
                        </div>
                        {source ? (
                          <div className="episode-columns">
                            <label>First message<input type="number" min="1" max={source.messages.length} value={scene.start ?? 1}
                              onChange={event => editScene({ start: event.target.value ? Number(event.target.value) : undefined })} /></label>
                            <label>Last message<input type="number" min="1" max={source.messages.length} value={scene.end ?? source.messages.length}
                              onChange={event => editScene({ end: event.target.value ? Number(event.target.value) : undefined })} /></label>
                          </div>
                        ) : (
                          <div className="episode-checks" aria-label="Scene speakers">
                            {draft.cast.map(person => <label key={person.id}><input type="checkbox" checked={scene.castIds.includes(person.id)}
                              onChange={() => {
                                const castIds = toggle(scene.castIds, person.id);
                                editScene({ castIds, povId: castIds.includes(scene.povId) ? scene.povId : castIds[0] || "" });
                              }} />{person.name}</label>)}
                          </div>
                        )}
                        <details className="episode-branch-editor" open={scene.choices?.length ? true : undefined}>
                          <summary>Choices and endings</summary>
                          {scene.choices?.map((choice, index) => (
                            <div className="episode-card" key={choice.id}>
                              <label>Choice {index + 1} label<input value={choice.label} maxLength={80} onChange={event => editScene({
                                choices: scene.choices?.map(item => item.id === choice.id ? { ...item, label: event.target.value } : item),
                              })} /></label>
                              <label>Destination<select aria-label={`Destination for choice ${index + 1}`} value={choice.targetId} onChange={event => editScene({
                                choices: scene.choices?.map(item => item.id === choice.id ? { ...item, targetId: event.target.value } : item),
                              })}>
                                <option value="">Choose a scene</option>
                                {draft.scenes.filter(item => item.id !== scene.id).map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
                              </select></label>
                              <button type="button" className="secondary-button episode-align-start" onClick={() => editScene({ choices: scene.choices?.filter(item => item.id !== choice.id) })}>Remove choice</button>
                            </div>
                          ))}
                          {(!scene.choices?.length || scene.choices.length < 4) && <button type="button" className="secondary-button episode-align-start" onClick={() => editScene({
                            endRoute: false, choices: [...(scene.choices ?? []), { id: crypto.randomUUID(), label: "", targetId: "" }],
                          })}>Add choice</button>}
                          {!scene.choices?.length && <label className="episode-check"><input type="checkbox" checked={Boolean(scene.endRoute)}
                            onChange={event => editScene({ endRoute: event.target.checked })} />End this route here</label>}
                        </details>
                        <details className="episode-branch-editor">
                          <summary>Viewer reply</summary>
                          <label className="episode-check"><input type="checkbox" checked={Boolean(scene.viewerReply)} onChange={event => editScene({
                            viewerReply: event.target.checked ? { prompt: "What do you say?", speaker: draft.cast.find(person => scene.castIds.includes(person.id))?.name || "Narrator", fallback: "I hear you. What should we do next?", rules: [] } : undefined,
                          })} />Let viewers type a reply after this scene</label>
                          {scene.viewerReply && (() => {
                            const reply = scene.viewerReply;
                            const change = (patch: Partial<typeof reply>) => editScene({ viewerReply: { ...reply, ...patch } });
                            return <>
                              <label>Reply prompt<input value={reply.prompt} maxLength={240} onChange={event => change({ prompt: event.target.value })} /></label>
                              <label>Responding character<input value={reply.speaker} maxLength={80} onChange={event => change({ speaker: event.target.value })} /></label>
                              <label>Fallback reply<input value={reply.fallback} maxLength={400} onChange={event => change({ fallback: event.target.value })} /></label>
                              {reply.rules.map((rule, index) => {
                                const changeRule = (patch: Partial<typeof rule>) => change({ rules: reply.rules.map(item => item.id === rule.id ? { ...item, ...patch } : item) });
                                return <div className="episode-card" key={rule.id}>
                                  <label>Keyword {index + 1}<input value={rule.keyword} maxLength={60} onChange={event => changeRule({ keyword: event.target.value })} /></label>
                                  <label>Character response<input value={rule.response} maxLength={400} onChange={event => changeRule({ response: event.target.value })} /></label>
                                  <label>Offer this choice<select aria-label={`Offer this choice for keyword ${index + 1}`} value={rule.choiceId ?? ""} onChange={event => changeRule({ choiceId: event.target.value || undefined })}>
                                    <option value="">All scene choices</option>{scene.choices?.map(choice => <option key={choice.id} value={choice.id}>{choice.label}</option>)}
                                  </select></label>
                                  <button type="button" className="secondary-button episode-align-start" onClick={() => change({ rules: reply.rules.filter(item => item.id !== rule.id) })}>Remove keyword</button>
                                </div>;
                              })}
                              <button type="button" className="secondary-button episode-align-start" disabled={reply.rules.length >= 6} onClick={() => change({
                                rules: [...reply.rules, { id: crypto.randomUUID(), keyword: "", response: "" }],
                              })}>Add keyword response</button>
                            </>;
                          })()}
                        </details>
                        {stale.includes(scene) && <p role="status">The approved plan changed after this scene was generated. Review its dialogue or generate a fresh draft.</p>}
                        <div className="episode-actions">
                          <button className="secondary-button" aria-label="Move scene earlier" disabled={sceneIndex === 0} onClick={() => move(-1)}><ArrowUp size={16} /></button>
                          <button className="secondary-button" aria-label="Move scene later" disabled={sceneIndex === draft.scenes.length - 1} onClick={() => move(1)}><ArrowDown size={16} /></button>
                          {source && <button className="secondary-button" onClick={() => void run("Saving episode…", async () => {
                            if (changed) await persist(draft);
                            onChat(source.id);
                          })}>Edit chat</button>}
                          {scene.generatedContext && <button className="secondary-button" onClick={() => generate([scene])}>Regenerate scene</button>}
                          <button className="secondary-button" onClick={() => edit({ scenes: draft.scenes.filter(item => item.id !== scene.id) })}>Remove scene</button>
                        </div>
                      </section>
                    )}
                  </div>
                  {!scene && <p>Add existing chats or plan new scenes around one premise.</p>}
                  {graph.errors.length > 0 && <ul className="episode-route-notes" role="status">{graph.errors.map(error => <li key={error}>{error}</li>)}</ul>}
                  {!!graph.unused.length && <p role="status">Unreachable from the first scene: {graph.unused.map(item => item.title).join(", ")}.</p>}
                </>
              )}

              {view === "continuity" && (
                <>
                  {branching && <p>Knowledge is shown for facts a character has learned on every route into the selected scene. Rehearse a specific route to check its tracked dialogue.</p>}
                  <h3>Shared cast</h3>
                  {draft.cast.map(person => <div className="episode-columns episode-card" key={person.id}>
                    <label>Character name<input value={person.name} maxLength={60} onChange={event => edit({ cast: draft.cast.map(item => item.id === person.id ? { ...item, name: event.target.value } : item) })} /></label>
                    <label>Voice or personality<input value={person.personality || ""} maxLength={350} onChange={event => edit({ cast: draft.cast.map(item => item.id === person.id ? { ...item, personality: event.target.value } : item) })} /></label>
                  </div>)}
                  <div className="episode-actions">
                    <button className="secondary-button" onClick={() => edit({ cast: [...draft.cast, {
                      id: crypto.randomUUID(), name: `Character ${draft.cast.length + 1}`, color: "#008069", avatarType: "procedural-logo",
                    }] })}>Add character</button>
                    <button className="secondary-button" onClick={() => edit({ facts: [...draft.facts, { id: crypto.randomUUID(), text: "", knownBy: [] }] })}>Add fact or secret</button>
                  </div>
                  {scene && <label>Knowledge at scene<select aria-label="Knowledge at scene" value={scene.id} onChange={event => select(event.target.value)}>
                    {draft.scenes.map((item, index) => <option key={item.id} value={item.id}>{index + 1}. {item.title}</option>)}
                  </select></label>}
                  {draft.facts.map(fact => {
                    const names = (members?: Set<string>) => draft.cast.filter(person => members?.has(person.id)).map(person => person.name).join(", ") || "Nobody";
                    return <section className="episode-card" key={fact.id}>
                      <label>Fact or secret<input value={fact.text} maxLength={240} onChange={event => edit({ facts: draft.facts.map(item => item.id === fact.id ? { ...item, text: event.target.value } : item) })} /></label>
                      <div className="episode-checks" aria-label="Who knows at the start">
                        {draft.cast.map(person => <label key={person.id}><input type="checkbox" checked={fact.knownBy.includes(person.id)}
                          onChange={() => edit({ facts: draft.facts.map(item => item.id === fact.id ? { ...item, knownBy: toggle(item.knownBy, person.id) } : item) })} />{person.name}</label>)}
                      </div>
                      {scene && <><label className="episode-check"><input type="checkbox" checked={scene.reveals.includes(fact.id)}
                        onChange={() => editScene({ reveals: toggle(scene.reveals, fact.id) })} />Reveal to this chat's cast</label>
                        <small>Before: {names(before.get(fact.id))} · After: {names(after.get(fact.id))}</small></>}
                      <button className="secondary-button episode-align-start" onClick={() => edit({
                        facts: draft.facts.filter(item => item.id !== fact.id),
                        scenes: draft.scenes.map(item => ({ ...item, reveals: item.reveals.filter(value => value !== fact.id) })),
                      })}>Remove fact</button>
                    </section>;
                  })}
                  {!draft.facts.length && <p>Add a fact and mark who knows it. A reveal gives that fact to everyone in the selected chat.</p>}
                </>
              )}

              {view === "plan" && (
                <>
                  <label>Episode premise<textarea aria-label="Episode premise" rows={4} value={draft.premise} maxLength={12000}
                    placeholder="Who is talking, what goes wrong, and what should the audience discover between chats?"
                    onChange={event => edit({ premise: event.target.value })} /></label>
                  <div className="episode-actions">
                    <button className="primary-button" disabled={!draft.premise.trim()} onClick={() => void run("Planning episode…", async signal => {
                      const plan = await planEpisode(draft.premise, signal, draft.seasonId ? draft : undefined);
                      if (signal.aborted) return;
                      setBusy("Saving episode plan…");
                      const base = draft.scenes.length ? { ...newEpisode(), seasonId: draft.seasonId } : draft;
                      if (draft.scenes.length && changed) await persist(draft);
                      await persist({ ...base, ...plan, premise: draft.premise });
                      setRouteChoices({});
                      select(plan.scenes[0].id);
                      setView("timeline");
                      setStatus("Plan saved. Review the scene order, cast, and reveals before generating dialogue.");
                    })}>Plan episode with AI</button>
                    <button className="secondary-button" disabled={!missing.length || Boolean(graph.errors.length)} onClick={() => generate(missing)}>Generate {missing.length || ""} planned {missing.length === 1 ? "scene" : "scenes"}</button>
                  </div>
                  <p>{draft.scenes.length ? "A new AI plan opens a separate episode. Your existing scenes stay saved." : "AI proposes a cast, chat sequence, and reveals. You approve the plan by starting generation."}</p>
                  {draft.scenes.length > 0 && <ol className="episode-plan-list">{draft.scenes.map((item, index) => (
                    <li key={item.id}><strong>{index + 1}. {item.title}</strong><p>{item.beat || "Add a scene beat in Timeline."}</p></li>
                  ))}</ol>}
                </>
              )}

              {view === "preview" && (
                <>
                  {route.forks.map(fork => <label key={fork.scene.id}>Choice after {fork.scene.title}
                    <select aria-label={`Choice after ${fork.scene.title}`} value={fork.selected ?? ""} onChange={event => {
                      const value = event.target.value;
                      setRouteChoices(previous => ({ ...previous, [fork.scene.id]: value }));
                    }}>
                      <option value="">Choose a route</option>
                      {fork.choices.map(choice => <option value={choice.id} key={choice.id}>{choice.label || "Untitled choice"}</option>)}
                    </select>
                  </label>)}
                  {graph.errors.length > 0 && <p role="status">Fix the route errors in Timeline before exporting.</p>}
                  {routeWarnings.length > 0 && <div className="episode-card" role="status">
                    <strong>Continuity notes for this route</strong>
                    <ul>{routeWarnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul>
                  </div>}
                  {playable ? (
                    <>
                      {route.scenes.some(item => stale.includes(item)) && <p role="status">Generated dialogue on this route needs a continuity review after plan changes.</p>}
                      <EpisodePreview key={routeClips.map(clip => `${clip.id}:${clip.start}:${clip.end}:${clip.session.updatedAt}`).join("|")} clips={routeClips} darkMode={darkMode} viewMode={viewMode} />
                      <div className="episode-columns">
                        <label className="episode-check"><input type="checkbox" checked={includeAudio} onChange={event => setIncludeAudio(event.target.checked)} />Include audio in video</label>
                        <label>Screenshot layout<select aria-label="Screenshot layout" value={photoFormat} onChange={event => setPhotoFormat(event.target.value as typeof photoFormat)}>
                          <option value="portrait">Tall portrait (9:16)</option>
                          <option value="social">Social portrait (4:5)</option><option value="wide">Web landscape (16:9)</option>
                        </select></label>
                      </div>
                    </>
                  ) : !route.complete && !graph.errors.length && <p>Choose a complete route to rehearse or export.</p>}
                </>
              )}

              {view === "release" && <ReleaseDesk
                key={draft.id}
                episode={draft}
                darkMode={darkMode}
                allClips={allPlayableClips}
                route={playable ? route.scenes : []}
                routeClips={playable ? routeClips : []}
                onSeasonSelected={seasonId => edit({ seasonId })}
                onSeasonDraft={changeEpisode}
              />}

              {view === "player" && (
                <>
                  <InteractiveEpisode key={draft.id} episode={draft} clips={clips} graphErrors={graph.errors} />
                  {shareable && draft.scenes.some(scene => scene.viewerReply) && <details className="episode-branch-editor">
                    <summary>Test typed replies</summary>
                    <AudiencePlayer key={draft.id} manifest={buildPlayerManifest(draft, allPlayableClips)} review />
                  </details>}
                  <p>The interactive HTML file can be opened in a browser, sent to viewers, or placed on static hosting. Linked media may need an internet connection.</p>
                </>
              )}
            </fieldset>
          )}
        </div>
        <footer className="episode-footer">
          <div aria-live="polite">{error ? <p role="alert">{error}</p> : <p>{busy || status}</p>}</div>
          {canCancel ? <button className="secondary-button" onClick={() => request.current?.abort()}>Cancel</button>
            : !busy && (view === "preview" && playable
              ? <div className="episode-actions">
                <button className="secondary-button" onClick={exportVideo}>Export video</button>
                <button className="primary-button" onClick={exportScreenshots}>Export screenshots</button>
              </div>
              : view === "player" && shareable
                ? <button className="primary-button" onClick={() => downloadInteractiveEpisode(draft, clips.filter(clip => graph.ordered.some(item => item.id === clip.id)))}>Download player</button>
              : <button className="secondary-button" disabled={!ready || !changed} onClick={() => void run("Saving episode…", async () => {
                await persist(draft);
                setStatus("Episode saved.");
              })}>Save episode</button>)}
        </footer>
      </div>
    </Modal>
  );
}
