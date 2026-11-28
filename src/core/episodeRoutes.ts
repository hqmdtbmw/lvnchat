import type { Episode, EpisodeClip, EpisodeScene } from "./episode";

export interface EpisodeChoice {
  id: string;
  label: string;
  targetId: string;
}

export function sceneChoices(episode: Episode, scene: EpisodeScene): EpisodeChoice[] {
  if (scene.choices?.length) return scene.choices;
  if (scene.endRoute) return [];
  const next = episode.scenes[episode.scenes.findIndex(item => item.id === scene.id) + 1];
  return next ? [{ id: "", label: "Continue", targetId: next.id }] : [];
}

export function inspectEpisodeRoutes(episode: Episode) {
  const byId = new Map(episode.scenes.map(scene => [scene.id, scene]));
  const visited = new Set<string>();
  const pending = new Set<string>();
  const ordered: EpisodeScene[] = [];
  const errors = new Set<string>();
  function visit(scene: EpisodeScene) {
    if (pending.has(scene.id)) {
      errors.add(`A route loops back to “${scene.title}”. Connect the choice to a scene later on its route.`);
      return;
    }
    if (visited.has(scene.id)) return;
    visited.add(scene.id);
    pending.add(scene.id);
    for (const choice of sceneChoices(episode, scene)) {
      const target = byId.get(choice.targetId);
      if (!choice.label.trim() || !target) errors.add(`“${scene.title}” has a choice without a label or destination.`);
      if (target) visit(target);
    }
    pending.delete(scene.id);
    ordered.push(scene);
  }
  if (episode.scenes[0]) visit(episode.scenes[0]);
  return { errors: [...errors], ordered: ordered.reverse(), unused: episode.scenes.filter(scene => !visited.has(scene.id)) };
}

export function resolveEpisodeRoute(episode: Episode, choices: Record<string, string>) {
  const scenes: EpisodeScene[] = [];
  const forks: { scene: EpisodeScene; choices: EpisodeChoice[]; selected?: string }[] = [];
  const byId = new Map(episode.scenes.map(scene => [scene.id, scene]));
  let scene = episode.scenes[0] as EpisodeScene | undefined;
  while (scene && !scenes.includes(scene)) {
    scenes.push(scene);
    const outgoing = sceneChoices(episode, scene);
    if (!outgoing.length) return { scenes, forks, complete: true };
    let selected = outgoing[0];
    if (scene.choices?.length) {
      const id = choices[scene.id];
      const choice = outgoing.find(item => item.id === id);
      forks.push({ scene, choices: outgoing, selected: choice?.id });
      if (!choice) return { scenes, forks, complete: false };
      selected = choice;
    }
    scene = byId.get(selected.targetId);
  }
  return { scenes, forks, complete: false };
}

type Knowledge = Map<string, Set<string>>;
export function initialEpisodeKnowledge(episode: Episode): Knowledge {
  return new Map(episode.facts.map(fact => [fact.id, new Set(fact.knownBy)]));
}

export function revealToScene(known: Knowledge, scene: EpisodeScene, reveals = scene.reveals): Knowledge {
  const next = new Map([...known].map(([fact, readers]) => [fact, new Set(readers)]));
  for (const id of reveals) for (const person of scene.castIds) next.get(id)?.add(person);
  return next;
}

export function guaranteedKnowledge(episode: Episode, sceneId?: string): Knowledge {
  const initial = initialEpisodeKnowledge(episode);
  const { ordered, errors } = inspectEpisodeRoutes(episode);
  if (errors.length) return initial;
  const incoming = new Map<string, Knowledge>();
  for (const scene of ordered) {
    const before = incoming.get(scene.id) ?? initial;
    if (scene.id === sceneId) return before;
    const after = revealToScene(before, scene);
    for (const choice of sceneChoices(episode, scene)) {
      const existing = incoming.get(choice.targetId);
      const merged = existing
        ? new Map([...existing].map(([id, readers]) => [id, new Set([...readers].filter(person => after.get(id)?.has(person)))]))
        : after;
      incoming.set(choice.targetId, merged);
    }
  }
  return initial;
}

export function auditEpisodeRoute(episode: Episode, scenes: EpisodeScene[], clips: EpisodeClip[]) {
  const warnings: string[] = [];
  let known = initialEpisodeKnowledge(episode);
  const facts = new Map(episode.facts.map(fact => [fact.id, fact.text]));
  const clipById = new Map(clips.map(clip => [clip.id, clip]));
  scenes.forEach(scene => {
    const clip = clipById.get(scene.id);
    if (!clip) {
      warnings.push(`“${scene.title}” needs a linked chat and a valid message range.`);
      return;
    }
    const tracked = clip.session.episodeFactUses;
    if (!tracked) {
      known = revealToScene(known, scene);
      return;
    }
    const reveals = new Set<string>();
    const byMessage = new Map<string, typeof tracked>();
    for (const use of tracked) {
      const uses = byMessage.get(use.messageId) ?? [];
      uses.push(use);
      byMessage.set(use.messageId, uses);
    }
    clip.session.messages.slice(clip.start, clip.end).forEach((message, index) => {
      const uses = byMessage.get(message.id) ?? [];
      if (uses.some(use => use.sourceText !== undefined && use.sourceText !== message.text)) {
        warnings.push(`“${scene.title}” message ${clip.start + index + 1} changed after its facts were tracked. Review what this line reveals.`);
        return;
      }
      const released = uses.filter(use => use.revealed && scene.reveals.includes(use.factId)).map(use => use.factId);
      for (const use of uses) {
        if (use.revealed && !scene.reveals.includes(use.factId)) {
          warnings.push(`“${scene.title}” message ${clip.start + index + 1} reveals “${facts.get(use.factId) ?? "a removed fact"}” ahead of the approved plan.`);
        } else if (!released.includes(use.factId) && !known.get(use.factId)?.has(message.senderId)) {
          warnings.push(`“${scene.title}” message ${clip.start + index + 1}: ${message.senderName} uses “${facts.get(use.factId) ?? "an unknown fact"}” before learning it on this route.`);
        }
      }
      released.forEach(id => reveals.add(id));
      known = revealToScene(known, scene, released);
    });
    for (const factId of scene.reveals) {
      if (!reveals.has(factId)) warnings.push(`“${scene.title}” omits its planned reveal of “${facts.get(factId) ?? "a tracked fact"}”.`);
    }
  });
  return { warnings, knowledge: known };
}

export function reviewEpisodeRoute(episode: Episode, scenes: EpisodeScene[], clips: EpisodeClip[]) {
  return auditEpisodeRoute(episode, scenes, clips).warnings;
}
