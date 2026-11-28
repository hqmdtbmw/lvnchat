import { newEpisode, type Episode, type EpisodeClip, type EpisodeFact, type EpisodeScene } from "./episode";
import type { Participant } from "../types/chat";
import { auditEpisodeRoute } from "./episodeRoutes";

export interface SeasonEntry {
  episodeId: string;
  title: string;
  route: string[];
  ending: string;
  cast: Participant[];
  facts: EpisodeFact[];
}
export interface Season {
  id: string;
  title: string;
  episodes: SeasonEntry[];
  updatedAt: number;
}

export function canonizeEpisode(season: Season, episode: Episode, route: EpisodeScene[], clips: EpisodeClip[]): Season {
  if (!route.length || route.length !== clips.length) throw new Error("Choose a complete, playable route first.");
  const audit = auditEpisodeRoute(episode, route, clips);
  if (audit.warnings.length) throw new Error("Resolve the continuity notes on this route before making it canon.");
  const end = route.at(-1)!;
  const entry: SeasonEntry = {
    episodeId: episode.id, title: episode.title, route: route.map(scene => scene.title), ending: end.beat || end.title,
    cast: episode.cast, facts: episode.facts.map(fact => ({ ...fact, knownBy: [...(audit.knowledge.get(fact.id) ?? [])] })),
  };
  const prior = season.episodes.findIndex(item => item.episodeId === episode.id);
  if (prior >= 0 && prior !== season.episodes.length - 1) throw new Error("Only the latest canon episode can be revised while later episodes exist.");
  const episodes = prior < 0 ? [...season.episodes, entry] : [...season.episodes.slice(0, -1), entry];
  return { ...season, episodes, updatedAt: Date.now() };
}

export function nextSeasonEpisode(season: Season): Episode {
  const previous = season.episodes.at(-1);
  return { ...newEpisode(), seasonId: season.id, title: `${season.title} · Episode ${season.episodes.length + 1}`,
    premise: previous ? `Continue after “${previous.title}”. Canon ending: ${previous.ending}` : "",
    cast: previous?.cast ?? [], facts: previous?.facts ?? [] };
}
