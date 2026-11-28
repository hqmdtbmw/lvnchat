import type { Episode, EpisodeClip } from "./episode";
import { interactiveEpisodeFile } from "./interactivePlayer";
import { exportEpisodeVideo } from "./videoExporter";
import { fileSlug, renderEpisodeScreenshots, type DownloadFile } from "./screenshotExport";

export async function buildReleasePack(episode: Episode, route: EpisodeClip[], allClips: EpisodeClip[], publicUrl: string, darkMode: boolean, signal?: AbortSignal,
  progress?: (message: string) => void): Promise<DownloadFile[]> {
  if (!route.length) throw new Error("Choose a complete route first.");
  const slug = fileSlug(episode.title);
  progress?.("Rendering screenshots…");
  const shots = await renderEpisodeScreenshots(route, { title: episode.title, format: "social", darkMode, signal });
  const first = await createImageBitmap(shots[0].blob);
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Thumbnail rendering is unavailable.");
  ctx.drawImage(first, 0, 0, 1080, 1350);
  first.close();
  ctx.fillStyle = "#173034ec";
  ctx.fillRect(0, 970, 1080, 380);
  ctx.fillStyle = "#d5f0e4";
  ctx.font = "600 32px system-ui";
  ctx.fillText("LVNCHAT EPISODE", 54, 1040);
  ctx.fillStyle = "white";
  ctx.font = "700 58px system-ui";
  ctx.fillText(episode.title, 54, 1130, 970);
  const thumbnail = await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Could not create thumbnail.")), "image/png"));
  signal?.throwIfAborted();
  progress?.("Rendering the trailer…");
  const teaser = route.slice(0, 3).map(clip => {
    const messages = clip.session.messages.slice(clip.start, Math.min(clip.start + 2, clip.end))
      .map(line => ({ ...line, delayBefore: 450, typingDuration: 550 }));
    return { session: { ...clip.session, endingType: "none" as const, messages }, start: 0, end: messages.length };
  });
  const trailer = await exportEpisodeVideo(teaser, { resolution: 1080, fps: 30, viewMode: "mobile", aspectRatio: "9:16",
    darkMode, includeAudio: false, signal }, (pct, status) => progress?.(`Trailer ${pct}% · ${status ?? "Rendering"}`));
  const caption = [episode.title, "Open the chat and choose what happens next.", publicUrl, "#ChatStory #InteractiveStory"].filter(Boolean).join("\n\n");
  return [
    { name: `${slug}-thumbnail.png`, blob: thumbnail },
    { name: `${slug}-trailer.${trailer.extension}`, blob: trailer.blob },
    ...shots,
    { name: `${slug}-caption.txt`, blob: new Blob([caption], { type: "text/plain;charset=utf-8" }) },
    interactiveEpisodeFile(episode, allClips),
    ...(publicUrl ? [{ name: `${slug}-play-link.txt`, blob: new Blob([publicUrl], { type: "text/plain" }) }] : []),
  ];
}
