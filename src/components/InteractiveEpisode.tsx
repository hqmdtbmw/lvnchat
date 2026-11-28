import { useMemo, useState } from "react";
import type { Episode, EpisodeClip } from "../core/episode";
import { reviewEpisodeRoute, sceneChoices } from "../core/episodeRoutes";
import { EpisodePreview } from "./EpisodePreview";

export function InteractiveEpisode({ episode, clips, graphErrors }: {
  episode: Episode; clips: EpisodeClip[]; graphErrors: string[];
}) {
  const [trail, setTrail] = useState<string[]>([]);
  const [finished, setFinished] = useState(false);
  const id = trail.at(-1) ?? episode.scenes[0]?.id;
  const scene = episode.scenes.find(item => item.id === id);
  const active = useMemo(() => clips.filter(clip => clip.id === id), [clips, id]);
  const choices = scene ? sceneChoices(episode, scene) : [];
  const path = [episode.scenes[0]?.id, ...trail].flatMap(key => episode.scenes.find(item => item.id === key) ?? []);
  const warnings = reviewEpisodeRoute(episode, path, clips);

  const reset = () => { setTrail([]); setFinished(false); };
  return (
    <section className="interactive-episode" aria-label="Interactive player">
      {graphErrors.length > 0 ? <p>Fix the route errors in Timeline before running the player.</p> : active.length > 0 ? (
        <>
          <EpisodePreview key={id} clips={active} onFinish={() => setFinished(true)} onPlay={() => setFinished(false)} />
          {finished && (choices.length ? (
            <div className="episode-actions" aria-label="Choose what happens next">
              {choices.map(choice => <button key={choice.id} type="button" className="primary-button" onClick={() => {
                setTrail([...trail, choice.targetId]);
                setFinished(false);
              }}>{choice.label}</button>)}
            </div>
          ) : <p role="status">You reached an ending.</p>)}
          {warnings.length > 0 && <div className="episode-card" role="status"><strong>Continuity notes for this route</strong>
            <ul>{warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul>
          </div>}
        </>
      ) : <p>This scene needs a linked chat and a valid message range.</p>}
      {!!trail.length && <button type="button" className="secondary-button" onClick={reset}>Replay from start</button>}
    </section>
  );
}

