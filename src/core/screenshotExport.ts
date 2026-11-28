import type { EpisodeClip } from "./episode";
import { hasPreparedMessageImage, prepareVideoArtwork, renderCanvasFrame } from "./videoExporter";

export interface DownloadFile { name: string; blob: Blob }

export function downloadFile(file: DownloadFile) {
  const url = URL.createObjectURL(file.blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
  return value;
});

export async function screenshotDownload(files: DownloadFile[], filename: string, signal?: AbortSignal): Promise<DownloadFile> {
  if (!files.length) throw new Error("There are no screenshots to download.");
  if (files.length === 1) return files[0];
  const local: BlobPart[] = [];
  const central: BlobPart[] = [];
  let offset = 0;
  let directorySize = 0;
  for (const file of files) {
    signal?.throwIfAborted();
    const bytes = new Uint8Array(await file.blob.arrayBuffer());
    const name = new TextEncoder().encode(file.name);
    let crc = 0xffffffff;
    for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
    crc = (crc ^ 0xffffffff) >>> 0;

    const header = new DataView(new ArrayBuffer(30));
    header.setUint32(0, 0x04034b50, true);
    header.setUint16(4, 20, true);
    header.setUint16(6, 0x800, true);
    header.setUint16(12, 33, true);
    header.setUint32(14, crc, true);
    header.setUint32(18, bytes.length, true);
    header.setUint32(22, bytes.length, true);
    header.setUint16(26, name.length, true);
    local.push(header.buffer, name, file.blob);

    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    entry.setUint16(6, 20, true);
    entry.setUint16(8, 0x800, true);
    entry.setUint16(14, 33, true);
    entry.setUint32(16, crc, true);
    entry.setUint32(20, bytes.length, true);
    entry.setUint32(24, bytes.length, true);
    entry.setUint16(28, name.length, true);
    entry.setUint32(42, offset, true);
    central.push(entry.buffer, name);
    directorySize += entry.byteLength + name.length;
    offset += header.byteLength + name.length + bytes.length;
  }
  if (files.length > 65535 || offset + directorySize > 0xffffffff) throw new Error("This screenshot set is too large. Export a shorter range.");
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);
  return { name: filename, blob: new Blob([...local, ...central, end.buffer], { type: "application/zip" }) };
}

export function fileSlug(title: string) {
  const clean = Array.from(title.trim(), char => char.charCodeAt(0) < 32 ? "-" : char).join("");
  return clean.replace(/[<>:"/\\|?*]/g, "-").replace(/\s+/g, "-").slice(0, 60) || "lvnchat";
}

export async function renderEpisodeScreenshots(clips: EpisodeClip[], options: {
  title: string; format: "portrait" | "social" | "wide"; darkMode?: boolean; signal?: AbortSignal;
}, onProgress?: (finished: number, total: number) => void): Promise<DownloadFile[]> {
  if (!clips.length) throw new Error("Choose a scene or message range to capture.");
  const viewMode = options.format === "wide" ? "desktop" : "mobile";
  const width = viewMode === "desktop" ? 820 : 420;
  const pixelWidth = 1080;
  const scale = pixelWidth / width;
  const standardHeight = width * (options.format === "wide" ? 9 / 16 : options.format === "social" ? 5 / 4 : 16 / 9);
  const canvas = document.createElement("canvas");
  const measure = document.createElement("canvas").getContext("2d")!;
  const files: DownloadFile[] = [];
  for (const [sceneIndex, clip] of clips.entries()) {
    options.signal?.throwIfAborted();
    const messages = clip.session.messages.slice(clip.start, clip.end);
    if (!messages.length) throw new Error(`“${clip.title}” has no messages to capture.`);
    await prepareVideoArtwork(clip.session, messages);
    const unavailable = messages.findIndex(message => message.mediaType === "image" && (!message.mediaUrl || !hasPreparedMessageImage(message.mediaUrl)));
    if (unavailable >= 0) throw new Error(`“${clip.title}” has an unavailable photo on message ${clip.start + unavailable + 1}. Replace it or adjust the export range.`);
    const params = {
      width, session: clip.session, typingMsg: null, composerText: "", viewMode: viewMode as "desktop" | "mobile",
      darkMode: Boolean(options.darkMode), partBadge: "Page",
    };
    // Measure with the same bubble layout used to draw each screenshot.
    const requiredHeight = (items: typeof messages) => renderCanvasFrame({
      ...params, ctx: measure, height: standardHeight, messages: items, measureOnly: true,
    });
    const pages: (typeof messages)[] = [];
    let page: typeof messages = [];
    const chunks = (message: (typeof messages)[number]): typeof messages => {
      if (requiredHeight([message]) <= 2000) return [message];
      const glyphs = Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(message.text), token => token.segment);
      if (glyphs.length < 2) throw new Error("A message is too tall to fit in a screenshot.");
      const midpoint = Math.floor(glyphs.length / 2);
      let split = midpoint;
      while (split > midpoint * .75 && !/\s/.test(glyphs[split - 1])) split--;
      if (split <= midpoint * .75) split = midpoint;
      return [
        ...chunks({ ...message, text: glyphs.slice(0, split).join("") }),
        ...chunks({ ...message, id: message.id + "-continued-" + split, text: glyphs.slice(split).join(""),
          mediaType: undefined, mediaUrl: undefined, replyTo: undefined, forwarded: undefined }),
      ];
    };
    for (const message of messages) for (const part of chunks(message)) {
      if (page.length && requiredHeight([...page, part]) > standardHeight) {
        pages.push(page);
        page = [];
      }
      page.push(part);
    }
    if (page.length) pages.push(page);

    for (const [pageIndex, items] of pages.entries()) {
      options.signal?.throwIfAborted();
      const height = Math.max(standardHeight, requiredHeight(items));
      canvas.width = pixelWidth;
      canvas.height = Math.ceil(height * scale);
      const ctx = canvas.getContext("2d", { alpha: false });
      if (!ctx) throw new Error("Screenshot rendering is unavailable.");
      ctx.scale(scale, canvas.height / height);
      renderCanvasFrame({
        ...params, ctx, height, messages: items, smoothScrollY: 0,
        partBadge: clips.length > 1 ? `Scene ${sceneIndex + 1} · ${pageIndex + 1}/${pages.length}` : `${pageIndex + 1}/${pages.length}`,
      });
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
        value => value ? resolve(value) : reject(new Error("Could not save a screenshot.")), "image/png",
      ));
      files.push({ name: `${fileSlug(options.title)}-scene-${String(sceneIndex + 1).padStart(2, "0")}-${String(pageIndex + 1).padStart(2, "0")}.png`, blob });
    }
    onProgress?.(sceneIndex + 1, clips.length);
  }
  return files;
}
