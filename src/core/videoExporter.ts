import { chatLook, conversationSubtitle, messageClock, readableChatAccent, startsMessageBurst, voiceClock } from "./chatLook";
import { wallpaperSettings, wallpaperTile } from "./wallpaper";
// ============================================================================
// LvnChat Studio - High-Performance Audio-Mastered Video & PNG Exporter
// ============================================================================

import type {
  ChatMessage,
  ChatSession,
  ExportRangeOptions,
} from "../types/chat";
import {
  drawCanvasParticipantLogo,
  preloadParticipantAvatars,
} from "./brandLogoEngine";
import { createMessageTimeline, sampleMessageTimeline } from "./timingEngine";
import {
  computeEmotionWaveform,
  resolveCharacterVoiceProfile,
  synthesizeCharacterVoiceNote,
} from "./voiceEngine";
import { platformMessageSound, scheduleSoundEffect } from "./audioEngine";

const WHATSAPP_FONT_STACK =
  '"Segoe UI", "Helvetica Neue", Helvetica, "Lucida Grande", Arial, -apple-system, BlinkMacSystemFont, sans-serif';

const wallpaperTiles = new Map<string, HTMLCanvasElement>();
let wallpaperArtwork: HTMLImageElement | undefined;
let wallpaperLoading: Promise<void> | undefined;
const wallpaperRasterScale = 2;
const customWallpapers = new Map<string, HTMLImageElement>();
const messageImageCache = new Map<string, HTMLImageElement>();

async function loadCustomWallpaper(session: ChatSession) {
  const url = session.wallpaperImage;
  if (!url || customWallpapers.has(url)) return;
  const image = new Image();
  image.src = url;
  await image.decode();
  customWallpapers.set(url, image);
}

function loadWallpaper() {
  if (!wallpaperLoading) {
    const image = new Image();
    image.src = wallpaperTile;
    wallpaperLoading = image.decode().then(() => { wallpaperArtwork = image; }).catch(error => {
      wallpaperLoading = undefined;
      throw error;
    });
  }
  return wallpaperLoading;
}

function wallpaperForInk(ink: string) {
  if (!wallpaperArtwork) return;
  const cached = wallpaperTiles.get(ink);
  if (cached) return cached;
  const tile = document.createElement("canvas");
  tile.width = wallpaperArtwork.naturalWidth * wallpaperRasterScale;
  tile.height = wallpaperArtwork.naturalHeight * wallpaperRasterScale;
  const context = tile.getContext("2d");
  if (!context) return;
  context.fillStyle = ink;
  context.fillRect(0, 0, tile.width, tile.height);
  context.globalCompositeOperation = "destination-in";
  context.drawImage(wallpaperArtwork, 0, 0, tile.width, tile.height);
  wallpaperTiles.set(ink, tile);
  return tile;
}

async function preloadMessageImages(messages: ChatMessage[]) {
  for (const m of messages) {
    if (
      m.mediaType === "image" &&
      m.mediaUrl &&
      !messageImageCache.has(m.mediaUrl)
    ) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.src = m.mediaUrl;
      try {
        await img.decode();
        messageImageCache.set(m.mediaUrl, img);
      } catch {
        // ignore broken image
      }
    }
  }
}

export function hasPreparedMessageImage(url: string): boolean {
  return messageImageCache.has(url);
}

function drawIcon(
  ctx: CanvasRenderingContext2D,
  path: string,
  x: number,
  y: number,
  size: number,
  color: string,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.8;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke(new Path2D(path));
  ctx.restore();
}

function fitText(ctx: CanvasRenderingContext2D, text: string, width: number) {
  if (ctx.measureText(text).width <= width) return text;
  let clipped = text;
  while (clipped && ctx.measureText(clipped + "…").width > width)
    clipped = clipped.slice(0, -1);
  return clipped + "…";
}

export function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  if (!text) return [];
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let current = "";
    for (const word of paragraph.split(" ")) {
      if (ctx.measureText(word).width > maxWidth) {
        if (current) { lines.push(current); current = ""; }
        for (const { segment } of new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(word)) {
          if (current && ctx.measureText(current + segment).width > maxWidth) { lines.push(current); current = ""; }
          current += segment;
        }
        continue;
      }
      const next = current ? `${current} ${word}` : word;
      if (current && ctx.measureText(next).width > maxWidth) { lines.push(current); current = word; }
      else current = next;
    }
    lines.push(current);
  }
  return lines;
}

export function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function drawBubbleTail(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  isMe: boolean,
  color: string,
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  if (isMe) {
    ctx.moveTo(x, y);
    ctx.lineTo(x + 8, y);
    ctx.quadraticCurveTo(x + 9, y + 1, x + 7, y + 3);
    ctx.lineTo(x, y + 12);
  } else {
    ctx.moveTo(x, y);
    ctx.lineTo(x - 8, y);
    ctx.quadraticCurveTo(x - 9, y + 1, x - 7, y + 3);
    ctx.lineTo(x, y + 12);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

interface FrameRenderParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  session: ChatSession;
  messages: ChatMessage[];
  typingMsg: ChatMessage | null;
  composerText: string;
  viewMode: "mobile" | "desktop";
  darkMode: boolean;
  popProgress?: number;
  partBadge?: string;
  hookText?: string;
  hookOpacity?: number;
  voiceCaptions?: boolean;
  framing?: "full-bleed" | "phone-glass";
  progressRatio?: number;
  showWatermark?: boolean;
  activeVoiceMsgId?: string | null;
  activeVoiceProgress?: number;
  showEndingOverlay?: boolean;
  smoothScrollY?: number;
  measureOnly?: boolean;
  onLayout?: (bubbles: { top: number; bottom: number; keepWithPrevious?: boolean }[], viewport: number) => void;
}

export function renderCanvasFrame(params: FrameRenderParams): number {
  const {
    ctx,
    width,
    height,
    session,
    messages: rawMessages,
    typingMsg,
    composerText,
    viewMode,
    darkMode: rawDarkMode,
    popProgress = 1,
    partBadge,
    hookText,
    hookOpacity = 1,
    voiceCaptions = false,
    framing = "full-bleed",
    progressRatio,
    showWatermark = false,
    activeVoiceMsgId,
    activeVoiceProgress = 0,
    showEndingOverlay = false,
    smoothScrollY,
  } = params;

  if (framing === "phone-glass") {
    ctx.save();
    const grad = ctx.createLinearGradient(0, 0, width, height);
    if (rawDarkMode || session.platform === "discord") {
      grad.addColorStop(0, "#0b1220");
      grad.addColorStop(0.5, "#111c2d");
      grad.addColorStop(1, "#090d16");
    } else {
      grad.addColorStop(0, "#0f2027");
      grad.addColorStop(0.5, "#203a43");
      grad.addColorStop(1, "#2c5364");
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    const padX = Math.round(width * 0.055);
    const padY = Math.round(height * 0.04);
    const innerW = width - padX * 2;
    const innerH = height - padY * 2;
    const radius = Math.min(30, Math.round(width * 0.072));

    // Phone bezel shadow & rim
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 12;
    ctx.fillStyle = "#0a0a0c";
    drawRoundedRect(ctx, padX - 4, padY - 4, innerW + 8, innerH + 8, radius + 4);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, padX - 4, padY - 4, innerW + 8, innerH + 8, radius + 4);
    ctx.stroke();

    // Clip to screen & render full-bleed stage inside
    ctx.save();
    drawRoundedRect(ctx, padX, padY, innerW, innerH, radius);
    ctx.clip();
    ctx.translate(padX, padY);
    const scaleX = innerW / width;
    const scaleY = innerH / height;
    ctx.scale(scaleX, scaleY);
    const contentH = renderCanvasFrame({
      ...params,
      framing: "full-bleed",
      progressRatio: undefined,
    });
    ctx.restore();

    // Subtle top progress bar across the outer frame
    if (typeof progressRatio === "number" && progressRatio > 0) {
      const barW = Math.max(0, Math.min(1, progressRatio)) * width;
      ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
      ctx.fillRect(0, 0, width, 3.5);
      ctx.fillStyle = "#25D366";
      ctx.fillRect(0, 0, barW, 3.5);
    }

    ctx.restore();
    return contentH;
  }

  const platform = session.platform || "whatsapp";
  const darkMode = rawDarkMode || platform === "discord";
  const look = platform === "whatsapp" ? chatLook(darkMode, viewMode) : null;

  const messages = rawMessages.map((m) => ({
    ...m,
    isMe: m.senderId === session.povParticipantId,
  }));
  const people = new Map(session.participants.map(person => [person.id, person]));
  const headerH = viewMode === "mobile" ? 88 : 66;
  const paddingX = viewMode === "mobile" ? 16 : 34;
  const maxBubbleW = Math.min(
    width - 40,
    viewMode === "mobile"
      ? width * (session.isGroup ? 0.76 : 0.83)
      : width * 0.65,
  );

  // Compute dynamic composer height based on text wrapping
  ctx.font = `400 13.5px ${WHATSAPP_FONT_STACK}`;
  const composerLines = wrapCanvasText(
    ctx,
    composerText || (platform === "imessage" ? "iMessage" : "Message"),
    width - 110,
  );
  const composerLineCount = Math.max(1, Math.min(5, composerLines.length));
  const composerH = 40 + (composerLineCount - 1) * 18;
  const footerH = composerH + 20;

  // Platform-aware Theme Colors
  const wall = wallpaperSettings(session, darkMode, viewMode);
  const bgChat =
    wall.color || look?.background ||
    (platform === "discord"
      ? "#313338"
      : platform === "imessage" || platform === "instagram" || platform === "messenger"
        ? darkMode
          ? "#000000"
          : "#ffffff"
        : darkMode
          ? "#0b141a"
          : "#efeae2");

  const headerBg = look?.header ?? (
    platform === "discord"
      ? "#2b2d31"
      : platform === "imessage"
        ? darkMode
          ? "#1c1c1e"
          : "#f5f5f7"
        : darkMode
          ? "#101d25"
          : "#ffffff");

  const headerText = look?.text ?? (darkMode ? "#e9edef" : "#111b21");
  const headerSub = look?.muted ?? (darkMode ? "#8696a0" : "#667781");

  const bubbleIn = look?.incoming ?? (platform === "messenger" ? (darkMode ? "#303030" : "#f0f0f0") :
    platform === "discord"
      ? "#383a40"
      : platform === "imessage"
        ? darkMode
          ? "#26262a"
          : "#e9e9eb"
        : platform === "instagram"
          ? darkMode
            ? "#262626"
            : "#efefef"
          : darkMode
            ? "#202c33"
            : "#ffffff");

  const bubbleOut = look?.outgoing ?? (platform === "messenger" ? "#0866ff" :
    platform === "discord"
      ? "#404249"
      : platform === "imessage"
        ? "#007aff"
        : platform === "instagram"
          ? "#9333ea"
          : darkMode
            ? "#005c4b"
            : "#d9fdd3");

  const textMainIn = look?.text ?? (darkMode ? "#e9edef" : "#111b21");
  const textMainOut =
    platform === "imessage" || platform === "instagram" || platform === "messenger"
      ? "#ffffff"
      : textMainIn;

  const textTimeIn = look?.muted ?? (darkMode ? "#8696a0" : "#667781");
  const textTimeOut =
    platform === "imessage" || platform === "instagram" || platform === "messenger"
      ? "rgba(255,255,255,0.8)"
      : textTimeIn;

  const sysBg = darkMode ? "#182229" : "#fffdf6";
  const sysText = darkMode ? "#8696a0" : "#54656f";
  const accentColor = look?.accent ?? (platform === "messenger" ? "#0866ff" :
    platform === "imessage"
      ? "#007aff"
      : platform === "instagram"
        ? "#d6249f"
        : platform === "discord"
          ? "#5865f2"
          : "#00a884");

  // Apply the same brightness to the background and tile as the preview layer.
  ctx.save();
  ctx.filter = `brightness(${wall.brightness})`;
  ctx.fillStyle = bgChat;
  ctx.fillRect(0, 0, width, height);

  const wallpaper = wall.pattern && wallpaperForInk(wall.ink);
  const texture = wallpaper && ctx.createPattern(wallpaper, "repeat");
  if (texture) {
    ctx.save();
    ctx.globalAlpha = wall.strength;
    ctx.translate(0, headerH);
    texture.setTransform(new DOMMatrix().scale(wall.scale / wallpaperRasterScale));
    ctx.fillStyle = texture;
    ctx.fillRect(0, 0, width, height - headerH - footerH);
    ctx.restore();
  }

  const customWallpaper = session.wallpaperImage ? customWallpapers.get(session.wallpaperImage) : undefined;
  if (customWallpaper) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, headerH, width, height - headerH - footerH);
    ctx.clip();
    const factor = Math.max(
      width / customWallpaper.width,
      (height - headerH - footerH) / customWallpaper.height,
    );
    const w = customWallpaper.width * factor,
      h = customWallpaper.height * factor;
    ctx.drawImage(
      customWallpaper,
      (width - w) / 2,
      headerH + (height - headerH - footerH - h) / 2,
      w,
      h,
    );
    ctx.restore();
  }
  ctx.restore();

  // Measure and layout messages
  ctx.font = `400 14px ${WHATSAPP_FONT_STACK}`;
  let cursorY = 16;

  if (partBadge) {
    cursorY += 28;
  }

  interface LayoutItem {
    msg: ChatMessage;
    y: number;
    w: number;
    h: number;
    lines: string[];
    showSender: boolean;
    hasReply: boolean;
    isFirst: boolean;
    imageHeight?: number;
  }

  const items: LayoutItem[] = [];

  messages.forEach((msg, idx) => {
    const prev = messages[idx - 1];
    const isFirst = startsMessageBurst(prev, msg);

    if (msg.type === "system") {
      cursorY += 6;
      ctx.font = `500 11.5px ${WHATSAPP_FONT_STACK}`;
      const lines = wrapCanvasText(ctx, msg.text, width - 40);
      const w = Math.min(width - 16, lines.reduce((widest, line) => Math.max(widest, ctx.measureText(line).width), 0) + 24);
      ctx.font = `400 14px ${WHATSAPP_FONT_STACK}`;
      const h = Math.max(24, 10 + 14 * lines.length);
      items.push({
        msg,
        y: cursorY,
        w,
        h,
        lines,
        showSender: false,
        hasReply: false,
        isFirst: true,
      });
      cursorY += h + 10;
      return;
    }

    const lines = msg.mediaType === "voice-note" || !msg.text.trim() ? [] : wrapCanvasText(ctx, msg.text, maxBubbleW - 26);
    let contentW = 0;
    lines.forEach((l) => {
      contentW = Math.max(contentW, ctx.measureText(l).width);
    });

    const showSender = session.isGroup && !msg.isMe && isFirst;
    if (showSender) {
      ctx.font = `600 12.5px ${WHATSAPP_FONT_STACK}`;
      contentW = Math.max(contentW, ctx.measureText(msg.senderName).width + 14);
      ctx.font = `400 14px ${WHATSAPP_FONT_STACK}`;
    }

    const hasReply = Boolean(msg.replyTo && msg.replyTo.text);
    if (hasReply) contentW = Math.max(contentW, 190);
    if (msg.mediaType === "snake-selfie" || msg.mediaType === "image")
      contentW = Math.max(contentW, 200);
    if (msg.mediaType === "voice-note") contentW = Math.max(contentW, 215);

    ctx.font = `400 10.5px ${WHATSAPP_FONT_STACK}`;
    const timeReserve = ctx.measureText((look ? messageClock(msg.time) : msg.time) || "12:00").width + (msg.isMe ? 28 : 10);
    ctx.font = `400 14px ${WHATSAPP_FONT_STACK}`;
    const lastLineW =
      lines.length > 0 ? ctx.measureText(lines[lines.length - 1]).width : 0;
    const fitsInline =
      lines.length > 0 && lastLineW + timeReserve <= maxBubbleW - 22;

    const bubbleW = Math.min(
      maxBubbleW,
      Math.max(
        contentW + 24,
        fitsInline ? lastLineW + timeReserve + 22 : timeReserve + 40,
      ),
    );
    const textH =
      lines.length * 19 + (fitsInline || lines.length === 0 ? 0 : 14);
    const photograph = msg.mediaType === "image" && msg.mediaUrl ? messageImageCache.get(msg.mediaUrl) : undefined;
    const imageHeight = msg.mediaType === "image" && msg.mediaUrl
      ? photograph ? Math.max(45, Math.min(290, Math.round((bubbleW - 12) * photograph.naturalHeight / photograph.naturalWidth))) : 114
      : undefined;
    const mediaH =
      imageHeight !== undefined ? imageHeight + 10
        : msg.mediaType === "snake-selfie" ? 124
        : msg.mediaType === "voice-note"
          ? 52
          : 0;
    const bubbleH = Math.max(
      36,
      (showSender ? 18 : 0) +
        (msg.forwarded ? 16 : 0) +
        (hasReply ? 44 : 0) +
        mediaH +
        textH +
        18,
    );

    cursorY += isFirst ? 10 : 3;
    items.push({
      msg,
      y: cursorY,
      w: bubbleW,
      h: bubbleH,
      lines,
      showSender,
      hasReply,
      isFirst,
      imageHeight,
    });
    cursorY += bubbleH + (msg.reactions?.length ? 20 : 0);
  });

  if (typingMsg) cursorY += 48;
  if (
    showEndingOverlay &&
    ["left-group", "to-be-continued"].includes(session.endingType)
  ) {
    cursorY += 46;
  }

  params.onLayout?.(items.map((item, index) => {
    const previous = items[index - 1]?.msg;
    return { top: item.y, bottom: item.y + item.h + (item.msg.reactions?.length ? 20 : 0),
      keepWithPrevious: !!previous && (item.msg.replyTo?.targetId === previous.id ||
        previous.senderId !== item.msg.senderId && /[?？]$/.test(previous.text.trim()) && item.msg.text.length < 100) };
  }), height - headerH - footerH);
  if (params.measureOnly) return cursorY + headerH + footerH + 24;

  // Compute authentic WhatsApp single-tick (✓) message IDs when endingType === "blocked"
  const blockedSingleTickIds = new Set<string>();
  if (session.endingType === "blocked") {
    for (let idx = session.messages.length - 1; idx >= 0; idx--) {
      const m = session.messages[idx];
      if (m.type !== "chat") continue;
      if (m.senderId === session.povParticipantId || m.isMe) {
        blockedSingleTickIds.add(m.id);
      } else {
        break;
      }
    }
    if (blockedSingleTickIds.size === 0) {
      for (let idx = session.messages.length - 1; idx >= 0; idx--) {
        const m = session.messages[idx];
        if (m.type === "chat" && (m.senderId === session.povParticipantId || m.isMe)) {
          blockedSingleTickIds.add(m.id);
          break;
        }
      }
    }
  }
  const isBlockedStateActive =
    session.endingType === "blocked" &&
    (showEndingOverlay ||
      messages.some((m) => blockedSingleTickIds.has(m.id)));

  // Viewport scroll offset
  const viewportH = height - headerH - footerH;
  const targetScrollOffset = Math.max(0, cursorY - viewportH + 18);
  const scrollOffset =
    typeof smoothScrollY === "number" ? smoothScrollY : targetScrollOffset;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, headerH, width, viewportH);
  ctx.clip();

  // Draw Part Badge if present
  if (partBadge) {
    const py = headerH + 12 - scrollOffset;
    if (py > headerH - 20) {
      ctx.fillStyle = accentColor;
      drawRoundedRect(ctx, width / 2 - 45, py, 90, 22, 11);
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.font = `700 11px ${WHATSAPP_FONT_STACK}`;
      ctx.textAlign = "center";
      ctx.fillText(partBadge, width / 2, py + 15);
      ctx.textAlign = "left";
    }
  }

  // Draw messages
  items.forEach((item, idx) => {
    const isLast = idx === items.length - 1;
    const arrival = isLast ? 1 - (1 - popProgress) ** 3 : 1;
    const animOffset = (1 - arrival) * 10;
    const drawY = headerH + item.y - scrollOffset + animOffset;

    if (drawY + item.h < headerH - 30 || drawY > height - footerH + 30) return;

    ctx.save();
    if (arrival < 1) ctx.globalAlpha = arrival;

    const { msg, w, h, lines, showSender, hasReply, isFirst } = item;

    if (msg.type === "system") {
      ctx.font = `500 11.5px ${WHATSAPP_FONT_STACK}`;
      ctx.fillStyle = sysBg;
      drawRoundedRect(ctx, (width - w) / 2, drawY, w, h, 8);
      ctx.fill();
      ctx.fillStyle = sysText;
      ctx.textAlign = "center";
      lines.forEach((line, index) => ctx.fillText(line, width / 2, drawY + 15 + index * 14));
      ctx.textAlign = "left";
      ctx.restore();
      return;
    }

    const avatarOffset = session.isGroup && !msg.isMe ? 30 : 0;
    if (avatarOffset && isFirst) {
      const person = people.get(msg.senderId);
      if (person)
        drawCanvasParticipantLogo(ctx, paddingX + 10, drawY + 12, 11, person);
    }
    const bx = msg.isMe ? width - paddingX - w : paddingX + avatarOffset;
    if (arrival < 1) ctx.translate((msg.isMe ? 5 : -5) * (1 - arrival), 0);

    const bRadius =
      platform === "imessage" ? 16 : platform === "instagram" || platform === "messenger" ? 18 : 8;

    if (msg.isMe && platform === "instagram") {
      const grad = ctx.createLinearGradient(bx, drawY, bx + w, drawY + h);
      grad.addColorStop(0, "#833ab4");
      grad.addColorStop(0.55, "#fd1d1d");
      grad.addColorStop(1, "#fcb045");
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = msg.isMe ? bubbleOut : bubbleIn;
    }

    drawRoundedRect(ctx, bx, drawY, w, h, bRadius);
    ctx.fill();

    if (isFirst && platform === "whatsapp") {
      drawBubbleTail(
        ctx,
        msg.isMe ? bx + w : bx,
        drawY,
        msg.isMe,
        msg.isMe ? bubbleOut : bubbleIn,
      );
    }

    const curTextMain = msg.isMe ? textMainOut : textMainIn;
    const curTextTime = msg.isMe ? textTimeOut : textTimeIn;

    if (msg.reactions?.length) {
      ctx.fillStyle = bubbleIn;
      drawRoundedRect(
        ctx,
        bx + 5,
        drawY + h - 1,
        msg.reactions.length * 20 + 10,
        20,
        10,
      );
      ctx.fill();
      ctx.font = `13px ${WHATSAPP_FONT_STACK}`;
      ctx.fillStyle = textMainIn;
      ctx.fillText(msg.reactions.join(" "), bx + 10, drawY + h + 13);
    }

    let innerY = drawY + 17;
    if (showSender) {
      const color = people.get(msg.senderId)?.color || msg.color;
      ctx.fillStyle = look ? readableChatAccent(color, bubbleIn, accentColor) : color || accentColor;
      ctx.font = `600 12.5px ${WHATSAPP_FONT_STACK}`;
      ctx.fillText(fitText(ctx, people.get(msg.senderId)?.name || msg.senderName, w - 20), bx + 10, innerY);
      innerY += 18;
    }

    if (msg.forwarded) {
      ctx.font = `italic 11px ${WHATSAPP_FONT_STACK}`;
      ctx.fillStyle = curTextTime;
      ctx.fillText("» Forwarded", bx + 10, innerY);
      innerY += 16;
    }
    if (hasReply && msg.replyTo) {
      const rx = bx + 6;
      const ry = innerY - 12;
      const rw = w - 12;
      ctx.fillStyle = look?.quote ??
        (msg.isMe && (platform === "imessage" || platform === "instagram" || platform === "messenger")
          ? "rgba(255,255,255,0.18)"
          : darkMode
            ? "rgba(0,0,0,0.22)"
            : msg.isMe
              ? "rgba(0,0,0,0.06)"
              : "#f0f2f5");
      drawRoundedRect(ctx, rx, ry, rw, 36, 6);
      ctx.fill();
      ctx.fillStyle = look ? readableChatAccent(msg.replyTo.color, msg.isMe ? bubbleOut : bubbleIn, accentColor) :
        msg.isMe && (platform === "imessage" || platform === "instagram" || platform === "messenger")
          ? "#ffffff"
          : msg.replyTo.color || accentColor;
      drawRoundedRect(ctx, rx, ry, 4, 36, 2);
      ctx.fill();
      ctx.font = `600 11.5px ${WHATSAPP_FONT_STACK}`;
      ctx.fillText(
        fitText(ctx, msg.replyTo.senderName || "Message", rw - 16),
        rx + 10,
        ry + 14,
      );
      ctx.fillStyle = curTextTime;
      ctx.font = `400 11.5px ${WHATSAPP_FONT_STACK}`;
      const preview = fitText(ctx, msg.replyTo.text.replace(/\s+/g, " "), rw - 15);
      ctx.fillText(preview, rx + 10, ry + 29);
      innerY += 44;
    }

    if (msg.mediaType === "image" && msg.mediaUrl) {
      const ix = bx + 6;
      const iy = innerY - 11;
      const iw = w - 12;
      const ih = item.imageHeight ?? 114;
      const cachedImg = messageImageCache.get(msg.mediaUrl);
      ctx.save();
      drawRoundedRect(ctx, ix, iy, iw, ih, 6);
      ctx.clip();
      if (cachedImg) {
        const factor = Math.min(iw / cachedImg.naturalWidth, ih / cachedImg.naturalHeight);
        const dw = cachedImg.naturalWidth * factor;
        const dh = cachedImg.naturalHeight * factor;
        ctx.fillStyle = look?.quote || "rgba(0,0,0,.08)";
        ctx.fillRect(ix, iy, iw, ih);
        ctx.drawImage(
          cachedImg,
          ix + (iw - dw) / 2,
          iy + (ih - dh) / 2,
          dw,
          dh,
        );
      } else {
        ctx.fillStyle = "#334155";
        ctx.fillRect(ix, iy, iw, ih);
      }
      ctx.restore();
      innerY += ih + 8;
    }

    if (msg.mediaType === "snake-selfie") {
      const sx = bx + 6;
      const sy = innerY - 11;
      const sw = w - 12;
      const sh = 114;
      ctx.save();
      drawRoundedRect(ctx, sx, sy, sw, sh, 6);
      ctx.clip();
      ctx.fillStyle = "#2b2017";
      ctx.fillRect(sx, sy, sw, sh);
      ctx.fillStyle = "#a8743a";
      ctx.beginPath();
      ctx.ellipse(sx + sw / 2, sy + 78, sw * 0.36, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#c59352";
      ctx.beginPath();
      ctx.arc(sx + sw / 2, sy + 42, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#f59e0b";
      ctx.beginPath();
      ctx.arc(sx + sw / 2 - 8, sy + 40, 3.8, 0, Math.PI * 2);
      ctx.arc(sx + sw / 2 + 8, sy + 40, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ef4444";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx + sw / 2, sy + 60);
      ctx.lineTo(sx + sw / 2, sy + 72);
      ctx.lineTo(sx + sw / 2 - 4, sy + 77);
      ctx.moveTo(sx + sw / 2, sy + 72);
      ctx.lineTo(sx + sw / 2 + 4, sy + 77);
      ctx.stroke();
      ctx.restore();
      innerY += 122;
    }

    if (msg.mediaType === "voice-note") {
      const vx = bx + 10;
      const vy = innerY - 8;
      const isPlayingThisVn = activeVoiceMsgId === msg.id;
      const fillRatio = isPlayingThisVn ? activeVoiceProgress : 0;

      ctx.fillStyle =
        msg.isMe && (platform === "imessage" || platform === "instagram" || platform === "messenger")
          ? "#ffffff"
          : accentColor;
      ctx.beginPath();
      ctx.arc(vx + 15, vy + 17, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle =
        msg.isMe && (platform === "imessage" || platform === "instagram" || platform === "messenger")
          ? accentColor
          : look?.header ?? "#ffffff";

      if (isPlayingThisVn) {
        // Pause bars icon while actively speaking
        ctx.fillRect(vx + 11, vy + 11, 3, 12);
        ctx.fillRect(vx + 16, vy + 11, 3, 12);
      } else {
        ctx.beginPath();
        ctx.moveTo(vx + 12, vy + 11);
        ctx.lineTo(vx + 21, vy + 17);
        ctx.lineTo(vx + 12, vy + 23);
        ctx.closePath();
        ctx.fill();
      }

      const bars =
        msg.voiceWaveform ||
        computeEmotionWaveform(msg.text, msg.voiceEmotion || "normal", 24);
      const renderedBars = bars.slice(0, 24);
      renderedBars.forEach((amp, bIdx) => {
        const ratio = (bIdx + 0.5) / renderedBars.length;
        const nearPlayhead = isPlayingThisVn && Math.abs(ratio - fillRatio) < 0.13;
        const pulse = nearPlayhead ? 1 + 0.18 * Math.sin(fillRatio * (msg.voiceDurationSec || 7) * 17 + bIdx) : 1;
        const barH = Math.max(5, Math.round(amp * 20 * pulse));
        const activeBar = ratio <= fillRatio;
        ctx.fillStyle = activeBar
          ? msg.isMe && (platform === "imessage" || platform === "instagram" || platform === "messenger")
            ? "#ffffff"
            : accentColor
          : msg.isMe && (platform === "imessage" || platform === "instagram" || platform === "messenger")
            ? "rgba(255,255,255,0.4)"
            : look?.muted ?? "#94a3b8";
        drawRoundedRect(
          ctx,
          vx + 38 + bIdx * 4.8,
          vy + 14 - barH / 2,
          2.6,
          barH,
          1.3,
        );
        ctx.fill();
      });
      if (isPlayingThisVn) {
        ctx.fillStyle = accentColor;
        drawRoundedRect(ctx, vx + 37 + fillRatio * renderedBars.length * 4.8, vy + 2, 2, 24, 1);
        ctx.fill();
      }

      const totalDur = msg.voiceDurationSec || 7;
      const dispSec = isPlayingThisVn
        ? activeVoiceProgress * totalDur
        : totalDur;
      ctx.fillStyle = curTextTime;
      ctx.font = `600 9.5px ${WHATSAPP_FONT_STACK}`;
      ctx.fillText(
        voiceClock(dispSec),
        vx + 38,
        vy + 34,
      );
      innerY += 48;
    }

    ctx.fillStyle = curTextMain;
    ctx.font = `400 14px ${WHATSAPP_FONT_STACK}`;
    lines.forEach((line) => {
      ctx.fillText(line, bx + 10, innerY);
      innerY += 19;
    });

    // Time & ticks
    const isBlockedSingleTick =
      session.endingType === "blocked" && blockedSingleTickIds.has(msg.id);
    ctx.fillStyle = curTextTime;
    ctx.font = `400 10.5px ${WHATSAPP_FONT_STACK}`;
    ctx.textAlign = "right";
    ctx.fillText(
      (look ? messageClock(msg.time) : msg.time) || "12:00",
      bx + w - (msg.isMe ? (isBlockedSingleTick ? 20 : 26) : 9),
      drawY + h - 7,
    );
    if (msg.isMe && platform !== "discord") {
      if (platform === "instagram" || platform === "messenger") {
        if (!isBlockedSingleTick && msg.id === messages.at(-1)?.id) ctx.fillText("Seen", bx + w - 7, drawY + h - 7);
      } else if (platform === "imessage") {
        if (!isBlockedSingleTick) {
          ctx.font = `600 9px ${WHATSAPP_FONT_STACK}`;
          ctx.fillText("Read", bx + w - 7, drawY + h - 7);
        }
      } else if (isBlockedSingleTick) {
        ctx.fillStyle = curTextTime;
        ctx.fillText("✓", bx + w - 7, drawY + h - 7);
      } else {
        ctx.fillStyle = (look?.receipt || "#53bdeb");
        ctx.fillText("✓✓", bx + w - 7, drawY + h - 7);
      }
    }
    ctx.textAlign = "left";
    ctx.restore();
  });

  // Typing indicator bubble
  if (typingMsg) {
    const ty = headerH + cursorY - 40 - scrollOffset;
    const tx = paddingX + (session.isGroup ? 36 : 0);
    if (session.isGroup) {
      drawCanvasParticipantLogo(ctx, paddingX + 14, ty + 14, 14, {
        name: typingMsg.senderName,
        badge: typingMsg.badge,
        color: typingMsg.color,
      });
    }
    ctx.fillStyle = bubbleIn;
    drawRoundedRect(ctx, tx, ty, 62, 30, 12);
    ctx.fill();
    if (platform === "whatsapp") {
      drawBubbleTail(ctx, tx, ty, false, bubbleIn);
    }
    ctx.fillStyle = "#8696a0";
    for (let d = 0; d < 3; d++) {
      ctx.beginPath();
      ctx.arc(tx + 19 + d * 12, ty + 15, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const contactPerson =
    session.participants.find((p) => p.id !== session.povParticipantId) ||
    session.participants[0];

  // Inline Ending Banners on Canvas (Authentic WhatsApp: no fake 'You have been blocked' banner!)
  if (showEndingOverlay && session.endingType !== "none") {
    const ey = headerH + cursorY - 38 - scrollOffset;
    if (session.endingType === "left-group") {
      ctx.fillStyle = sysBg;
      drawRoundedRect(ctx, width / 2 - 90, ey, 180, 24, 8);
      ctx.fill();
      ctx.fillStyle = sysText;
      ctx.font = `500 11.5px ${WHATSAPP_FONT_STACK}`;
      ctx.textAlign = "center";
      ctx.fillText(
        `${contactPerson?.name || "Participant"} left`,
        width / 2,
        ey + 16,
      );
      ctx.textAlign = "left";
    } else if (session.endingType === "to-be-continued") {
      ctx.fillStyle = "#111827";
      drawRoundedRect(ctx, 28, ey, width - 56, 30, 8);
      ctx.fill();
      ctx.fillStyle = "#fbbf24";
      ctx.font = `800 11.5px ${WHATSAPP_FONT_STACK}`;
      ctx.textAlign = "center";
      ctx.fillText(
        `TO BE CONTINUED IN PART ${(session.partNumber || 1) + 1}…`,
        width / 2,
        ey + 19,
      );
      ctx.textAlign = "left";
    }
  }

  ctx.restore();

  // ---- HEADER ----
  ctx.fillStyle = headerBg;
  ctx.fillRect(0, 0, width, headerH);
  if (look) {
    ctx.globalAlpha = .38;
    ctx.fillStyle = look.accent;
    ctx.fillRect(0, headerH - 2, width, 2);
    ctx.globalAlpha = 1;
  }

  if (viewMode === "mobile") {
    ctx.fillStyle = headerBg;
    ctx.fillRect(0, 0, width, 26);
    ctx.fillStyle = headerText;
    ctx.font = `600 11.5px ${WHATSAPP_FONT_STACK}`;
    ctx.fillText(messages.at(-1)?.time || session.messages[0]?.time || "09:41", 18, 17);
    drawIcon(
      ctx,
      "M2 20v-4m5 4v-8m5 8V8m5 12V4",
      width - 67,
      6,
      15,
      headerText,
    );
    drawIcon(
      ctx,
      "M2 8.8a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0m-11 3a5 5 0 0 1 8 0M12 19h.01",
      width - 48,
      5,
      16,
      headerText,
    );
    drawIcon(
      ctx,
      "M2 7h17v10H2zM22 10v4M5 10v4m3-4v4m3-4v4m3-4v4",
      width - 27,
      5,
      20,
      showEndingOverlay && session.endingType === "low-battery"
        ? "#ef4444"
        : headerText,
    );
  }

  const hY = viewMode === "mobile" ? 56 : 33;
  drawIcon(ctx, "M19 12H5m7-7-7 7 7 7", 10, hY - 10, 20, headerText);
  const avatarX = 49;
  if (session.isGroup) {
    ctx.fillStyle = look?.group ?? "#dfe5e7";
    ctx.beginPath();
    ctx.arc(avatarX, hY, 17, 0, Math.PI * 2);
    ctx.fill();
    drawIcon(
      ctx,
      "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M16 3a4 4 0 0 1 0 8m6 10v-2a4 4 0 0 0-3-3.87M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
      avatarX - 12,
      hY - 12,
      24,
      "#ffffff",
    );
  } else if (isBlockedStateActive) {
    // Authentic WhatsApp Blocked Contact Silhouette Avatar
    ctx.fillStyle = "#dfe5e7";
    ctx.beginPath();
    ctx.arc(avatarX, hY, 17, 0, Math.PI * 2);
    ctx.fill();
    drawIcon(
      ctx,
      "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8",
      avatarX - 10,
      hY - 10,
      20,
      "#ffffff",
    );
  } else if (contactPerson) {
    drawCanvasParticipantLogo(ctx, avatarX, hY, 17, contactPerson);
  }
  ctx.fillStyle = headerText;
  ctx.font = `600 14px ${WHATSAPP_FONT_STACK}`;
  const dispTitle =
    platform === "discord"
      ? `# ${session.title.toLowerCase().replace(/\s+/g, "-")}`
      : session.title;
  ctx.fillText(fitText(ctx, dispTitle, width - 165), 74, hY - 3);
  ctx.fillStyle = typingMsg ? accentColor : headerSub;
  ctx.font = `400 11px ${WHATSAPP_FONT_STACK}`;
  const subtitle =
    !session.isGroup && isBlockedStateActive
      ? ""
      : typingMsg
        ? `${session.isGroup ? typingMsg.senderName + " " : ""}${typingMsg.mediaType === "voice-note" ? "recording audio…" : "typing…"}`
        : !session.isGroup &&
            showEndingOverlay &&
            session.endingType === "ghosted"
          ? `last seen today at ${messages.at(-1)?.time || "14:25"}`
          : look ? conversationSubtitle(session) : session.subtitle || "online";
  if (subtitle) {
    ctx.fillText(fitText(ctx, subtitle, width - 165), 74, hY + 13);
  }
  drawIcon(
    ctx,
    "M23 7l-7 5 7 5V7M3 5h11a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2",
    width - 78,
    hY - 9,
    19,
    headerText,
  );
  drawIcon(
    ctx,
    look && session.isGroup ? "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M16 3a4 4 0 0 1 0 8m6 10v-2a4 4 0 0 0-3-3.87M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0" :
    "M22 16.9v3a2 2 0 0 1-2.2 2 20 20 0 0 1-8.7-3.1 20 20 0 0 1-6-6 20 20 0 0 1-3.1-8.7A2 2 0 0 1 4 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8 10a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.7 2",
    width - 48,
    hY - 8,
    17,
    headerText,
  );
  ctx.fillStyle = headerText;
  for (const dy of [-6, 0, 6]) {
    ctx.beginPath();
    ctx.arc(width - 14, hY + dy, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---- AUTO-EXPANDING FOOTER COMPOSER ----
  const footY = height - footerH;
  ctx.fillStyle = darkMode
    ? "#202c33"
    : viewMode === "mobile"
      ? bgChat
      : "#f0f2f5";
  ctx.fillRect(0, footY, width, footerH);

  ctx.fillStyle = darkMode ? "#2a3942" : "#ffffff";
  drawRoundedRect(ctx, 14, footY + 10, width - 74, composerH, 20);
  ctx.fill();

  ctx.fillStyle = composerText ? textMainIn : "#8696a0";
  ctx.font = `400 13.5px ${WHATSAPP_FONT_STACK}`;

  let compY = footY + 31;
  composerLines.slice(0, 5).forEach((line) => {
    ctx.fillText(line, 50, compY);
    compY += 18;
  });

  // Mic/Send Button
  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.arc(width - 32, footY + composerH / 2 + 10, 20, 0, Math.PI * 2);
  ctx.fill();
  drawIcon(
    ctx,
    composerText
      ? "M22 2 9 15m13-13-7 20-6-7-7-6z"
      : "M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8",
    width - 43,
    footY + composerH / 2,
    22,
    "#fff",
  );
  drawIcon(
    ctx,
    "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01",
    22,
    footY + 20,
    20,
    textTimeIn,
  );

  // Full-Stage Ending Overlays (Low Battery 1% Modal & Incoming Call Screen)
  if (showEndingOverlay && session.endingType === "low-battery") {
    ctx.save();
    ctx.fillStyle = "rgba(0, 0, 0, 0.58)";
    ctx.fillRect(0, 0, width, height);
    const mw = 250;
    const mh = 138;
    const mx = (width - mw) / 2;
    const my = (height - mh) / 2;
    ctx.fillStyle = darkMode ? "#1e1e22" : "#f8f8fa";
    drawRoundedRect(ctx, mx, my, mw, mh, 16);
    ctx.fill();
    ctx.fillStyle = "#ef4444";
    ctx.beginPath();
    ctx.arc(width / 2, my + 32, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 12px ${WHATSAPP_FONT_STACK}`;
    ctx.textAlign = "center";
    ctx.fillText("1%", width / 2, my + 36);
    ctx.fillStyle = darkMode ? "#ffffff" : "#111827";
    ctx.font = `700 14px ${WHATSAPP_FONT_STACK}`;
    ctx.fillText("Low Battery", width / 2, my + 68);
    ctx.fillStyle = "#6b7280";
    ctx.font = `400 11.5px ${WHATSAPP_FONT_STACK}`;
    ctx.fillText("1% of battery remaining", width / 2, my + 86);
    ctx.strokeStyle = "rgba(128,128,128,0.25)";
    ctx.beginPath();
    ctx.moveTo(mx, my + 102);
    ctx.lineTo(mx + mw, my + 102);
    ctx.stroke();
    ctx.fillStyle = "#007aff";
    ctx.font = `600 12px ${WHATSAPP_FONT_STACK}`;
    ctx.fillText("Close", mx + mw * 0.25, my + 123);
    ctx.fillText("Low Power Mode", mx + mw * 0.72, my + 123);
    ctx.restore();
  } else if (showEndingOverlay && session.endingType === "incoming-call") {
    ctx.save();
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#34d399";
    ctx.font = `700 11px ${WHATSAPP_FONT_STACK}`;
    ctx.textAlign = "center";
    ctx.fillText("INCOMING AUDIO CALL…", width / 2, 110);
    ctx.fillStyle = "#ffffff";
    ctx.font = `700 22px ${WHATSAPP_FONT_STACK}`;
    const caller =
      session.endingCallerName || contactPerson?.name || "Caller";
    ctx.fillText(caller, width / 2, 145);
    if (contactPerson) {
      drawCanvasParticipantLogo(ctx, width / 2, height / 2 - 20, 48, contactPerson);
    }
    // Decline & Accept circles
    ctx.fillStyle = "#ef4444";
    ctx.beginPath();
    ctx.arc(width / 2 - 64, height - 120, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#22c55e";
    ctx.beginPath();
    ctx.arc(width / 2 + 64, height - 120, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = `600 11px ${WHATSAPP_FONT_STACK}`;
    ctx.fillText("Decline", width / 2 - 64, height - 76);
    ctx.fillText("Accept", width / 2 + 64, height - 76);
    ctx.restore();
  }

  // 3-Second Scroll-Stopping Hook Banner Overlay
  if (hookText?.trim() && hookOpacity > 0.01) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, hookOpacity));
    ctx.font = `800 13.5px ${WHATSAPP_FONT_STACK}`;
    const maxHookW = width - 48;
    const hookLines = wrapCanvasText(ctx, hookText.trim(), maxHookW - 28).slice(0, 3);
    const boxH = hookLines.length * 18 + 18;
    const boxW = Math.min(
      maxHookW,
      Math.max(...hookLines.map((l) => ctx.measureText(l).width), 120) + 28,
    );
    const bx = (width - boxW) / 2;
    const by = headerH + 14;

    ctx.shadowColor = "rgba(0, 0, 0, 0.35)";
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
    drawRoundedRect(ctx, bx, by, boxW, boxH, 12);
    ctx.fill();
    ctx.shadowColor = "transparent";

    ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
    ctx.lineWidth = 1;
    drawRoundedRect(ctx, bx, by, boxW, boxH, 12);
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    hookLines.forEach((line, idx) => {
      ctx.fillText(line, width / 2, by + 21 + idx * 18);
    });
    ctx.restore();
  }

  // Live Voice-Note Karaoke Captions (for muted TikTok/Reels/Shorts viewers)
  if (voiceCaptions && activeVoiceMsgId) {
    const activeMsg = messages.find((m) => m.id === activeVoiceMsgId);
    const transcript = (activeMsg?.voiceTranscript || activeMsg?.text || "").trim();
    if (transcript) {
      ctx.save();
      const words = transcript.split(/\s+/).filter(Boolean);
      const activeWordIdx = Math.min(
        words.length - 1,
        Math.floor(Math.max(0, Math.min(0.999, activeVoiceProgress)) * words.length),
      );
      // Show a crisp 6-word rolling window around the active word
      const windowSize = 6;
      const windowStart = Math.floor(activeWordIdx / windowSize) * windowSize;
      const chunkWords = words.slice(windowStart, windowStart + windowSize);
      const chunkText = chunkWords.join(" ");

      ctx.font = `700 13px ${WHATSAPP_FONT_STACK}`;
      const capLines = wrapCanvasText(ctx, chunkText, width - 64).slice(0, 2);
      const capH = capLines.length * 18 + 20;
      const capW = Math.min(
        width - 32,
        Math.max(...capLines.map((l) => ctx.measureText(l).width), 100) + 28,
      );
      const cx = (width - capW) / 2;
      const cy = height - footerH - capH - 12;

      ctx.fillStyle = "rgba(9, 13, 22, 0.86)";
      drawRoundedRect(ctx, cx, cy, capW, capH, 11);
      ctx.fill();
      ctx.strokeStyle = "rgba(37, 211, 102, 0.45)";
      ctx.lineWidth = 1;
      drawRoundedRect(ctx, cx, cy, capW, capH, 11);
      ctx.stroke();

      ctx.textAlign = "center";
      capLines.forEach((line, idx) => {
        ctx.fillStyle = idx === 0 ? "#fde047" : "#ffffff";
        ctx.fillText(line, width / 2, cy + 21 + idx * 18);
      });
      ctx.restore();
    }
  }

  // Subtle top progress bar in full-bleed mode
  if (typeof progressRatio === "number" && progressRatio > 0) {
    ctx.save();
    ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
    ctx.fillRect(0, 0, width, 3);
    ctx.fillStyle = "#25D366";
    ctx.fillRect(0, 0, Math.max(0, Math.min(1, progressRatio)) * width, 3);
    ctx.restore();
  }

  // Optional Subtle Ending Watermark Tag
  if (showWatermark && showEndingOverlay) {
    ctx.save();
    const tag = "Made with LvnChat";
    ctx.font = `700 10.5px ${WHATSAPP_FONT_STACK}`;
    const tw = ctx.measureText(tag).width + 20;
    const tx = (width - tw) / 2;
    const ty = height - footerH - 34;
    ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
    drawRoundedRect(ctx, tx, ty, tw, 24, 12);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    ctx.textAlign = "center";
    ctx.fillText(tag, width / 2, ty + 15.5);
    ctx.restore();
  }

  return cursorY + headerH + footerH + 24;
}

// ============================================================================
// EXPORT TO VIDEO FUNCTION (Audio-Mastered, Selective Range & 60FPS)
// ============================================================================

export function videoFrameSize(viewMode: "mobile" | "desktop", aspectRatio: ExportRangeOptions["aspectRatio"]) {
  const width = viewMode === "mobile" ? 420 : 820;
  const ratio = aspectRatio === "1:1" ? 1 : aspectRatio === "16:9" ? 16 / 9 : 9 / 16;
  return { width, height: width / ratio, ratio };
}

export async function prepareVideoArtwork(session: ChatSession, messages: ChatMessage[]) {
  await Promise.all([wallpaperSettings(session, false).pattern && loadWallpaper(), loadCustomWallpaper(session), preloadParticipantAvatars(session.participants), preloadMessageImages(messages)]);
}

export interface SynthesizedVoicePatch {
  id: string;
  voiceAudioUrl: string;
  voiceDurationSec: number;
  voiceWaveform: number[];
}

export function exportChatVideo(
  session: ChatSession,
  options: ExportRangeOptions,
  onProgress?: (pct: number, statusText?: string) => void,
) {
  return renderChatVideo([{
    session, start: options.startIndex ?? 0, end: options.endIndex ?? session.messages.length,
  }], options, onProgress);
}

export function exportEpisodeVideo(
  clips: Pick<import("./episode").EpisodeClip, "session" | "start" | "end">[],
  options: Omit<ExportRangeOptions, "startIndex" | "endIndex">,
  onProgress?: (pct: number, statusText?: string) => void,
) {
  return renderChatVideo(clips, options, onProgress);
}

async function renderChatVideo(
  clips: { session: ChatSession; start: number; end: number }[],
  options: Omit<ExportRangeOptions, "startIndex" | "endIndex">,
  onProgress?: (pct: number, statusText?: string) => void,
): Promise<{ blob: Blob; extension: "mp4" | "webm"; synthesizedVoices: SynthesizedVoicePatch[] }> {
  const {
    partLabel,
    hookText,
    voiceCaptions = false,
    framing = "full-bleed",
    watermark = false,
    signal,
    fps = 30,
    viewMode = "mobile",
    darkMode = false,
    includeAudio = true,
  } = options;

  const checkAborted = () => {
    if (signal?.aborted) {
      throw new Error("Export cancelled.");
    }
  };

  const scenes = clips.map(({ session, start, end }, index) => {
    const prefix = clips.length > 1 ? `episode-${index}-` : "";
    const messages = session.messages.slice(start, Math.min(end, session.messages.length)).map(message => ({
      ...message, id: prefix + message.id, isMe: message.senderId === session.povParticipantId,
      replyTo: prefix && message.replyTo?.targetId ? { ...message.replyTo, targetId: prefix + message.replyTo.targetId } : message.replyTo,
    }));
    return { session, messages, reachesEnding: end >= session.messages.length };
  });
  if (!scenes.length || scenes.some(scene => !scene.messages.length)) throw new Error("Select at least one message per scene to export.");
  checkAborted();
  await Promise.all(scenes.map(scene => prepareVideoArtwork(scene.session, scene.messages)));
  checkAborted();
  const entries = scenes.flatMap(scene => scene.messages.map(message => ({ message, session: scene.session })));

  const audioSampleRate = 48000;
  const voiceBuffers = new Map<string, AudioBuffer>();
  const synthesizedVoices: SynthesizedVoicePatch[] = [];
  const decoder = includeAudio ? new OfflineAudioContext(1, 1, audioSampleRate) : null;

  // Pre-synthesize any voice notes in the export range if audio is enabled
  if (includeAudio) {
    for (let i = 0; i < entries.length; i++) {
      checkAborted();
      const { message: m, session } = entries[i];
      if (m.mediaType === "voice-note" && !m.voiceAudioUrl) {
        onProgress?.(
          Math.round((i / entries.length) * 15),
          `Synthesizing ${m.senderName}'s voice note…`,
        );
        const sender =
          session.participants.find((p) => p.id === m.senderId) ||
          session.participants[0];
        if (sender) {
          try {
            const profile = resolveCharacterVoiceProfile(sender, session.title);
            const res = await synthesizeCharacterVoiceNote({
              text: m.voiceTranscript || m.text || "Listen to me right now!",
              participant: sender,
              emotion: m.voiceEmotion || profile.defaultEmotion || "shouting",
              storyContextHint: session.title,
            });
            m.voiceAudioUrl = res.audioDataUrl;
            m.voiceDurationSec = res.durationSec;
            m.voiceWaveform = res.waveform;
            if (clips.length === 1) synthesizedVoices.push({
              id: m.id,
              voiceAudioUrl: res.audioDataUrl,
              voiceDurationSec: res.durationSec,
              voiceWaveform: res.waveform,
            });
          } catch (error) {
            throw new Error(`Could not synthesize ${m.senderName}'s voice note. Export without audio or configure a working voice provider.`, { cause: error });
          }
        }
      }
      if (m.mediaType === "voice-note" && decoder) {
        try {
          if (!m.voiceAudioUrl) throw new Error("No voice audio is available.");
          const response = await fetch(m.voiceAudioUrl);
          if (!response.ok) throw new Error("Voice audio could not be loaded.");
          const buffer = await decoder.decodeAudioData(await response.arrayBuffer());
          voiceBuffers.set(m.id, buffer);
          m.voiceDurationSec = buffer.duration;
        } catch (error) {
          throw new Error(`Could not load ${m.senderName}'s voice note. Export without audio or replace the recording.`, { cause: error });
        }
      }
    }
  }

  const {
    AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output,
    WebMOutputFormat, canEncodeAudio, canEncodeVideo,
  } = await import("mediabunny");
  const { width, height, ratio } = videoFrameSize(viewMode, options.aspectRatio);
  const shortSide = options.resolution || 1080;
  const canvas = document.createElement("canvas");
  // Keep dimensions even for 4:2:0 encoders, including 2160p portrait.
  canvas.width = ratio >= 1 ? 2 * Math.round(shortSide * ratio / 2) : shortSide;
  canvas.height = ratio <= 1 ? 2 * Math.round(shortSide / ratio / 2) : shortSide;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Could not initialize the video canvas.");
  ctx.scale(canvas.width / width, canvas.height / height);

  const bitrate = shortSide === 2160 ? 16_000_000 : 8_000_000;
  const videoOptions = { width: canvas.width, height: canvas.height, frameRate: fps, bitrate };
  const audioOptions = { numberOfChannels: 1, sampleRate: audioSampleRate, bitrate: 128_000 };
  const candidates = [
    { extension: "mp4", video: "avc", audio: "aac", mime: 'video/mp4; codecs="avc1.42001f, mp4a.40.2"' },
    { extension: "webm", video: "vp9", audio: "opus", mime: 'video/webm; codecs="vp9, opus"' },
    { extension: "webm", video: "vp8", audio: "opus", mime: 'video/webm; codecs="vp8, opus"' },
  ] as const;
  const player = document.createElement("video");
  let encoding: (typeof candidates)[number] | undefined;
  for (const candidate of candidates) {
    if (
      player.canPlayType(includeAudio ? candidate.mime : candidate.mime.replace(/, [^"]+/, "")) &&
      await canEncodeVideo(candidate.video, videoOptions) &&
      (!includeAudio || await canEncodeAudio(candidate.audio, audioOptions))
    ) {
      encoding = candidate;
      break;
    }
  }
  if (!encoding) throw new Error("This browser has no compatible encoder for these export settings.");

  const target = new BufferTarget();
  const output = new Output({
    format: encoding.extension === "mp4" ? new Mp4OutputFormat() : new WebMOutputFormat(),
    target,
  });
  const video = new CanvasSource(canvas, { codec: encoding.video, bitrate });
  output.addVideoTrack(video, { frameRate: fps });
  const audio = includeAudio ? new AudioBufferSource({
    codec: encoding.audio,
    bitrate: audioOptions.bitrate,
  }) : null;
  if (audio) output.addAudioTrack(audio);

  const frameMs = 1000 / fps;
  const popFrames = Math.ceil(170 / frameMs);
  let frameCount = 0;
  const scenesWithTiming = scenes.map(scene => {
    let nextFrame = frameCount;
    let lastVoiceEnd = 0;
    const timeline = scene.messages.map((message, index) => {
      const timing = createMessageTimeline(scene.messages[index - 1] ?? null, message, index);
      const start = nextFrame;
      const delivery = start + Math.max(1, Math.ceil(timing.totalMs / frameMs));
      nextFrame = delivery + popFrames;
      const voice = voiceBuffers.get(message.id);
      const voiceDuration = voice?.duration ?? (timing.schedule.voicePlayMs ?? 0) / 1000;
      if (voiceDuration) lastVoiceEnd = Math.max(lastVoiceEnd, delivery + Math.ceil(voiceDuration * fps));
      return { message, timing, start, delivery, voiceDuration };
    });
    const endingFrame = Math.max(nextFrame, lastVoiceEnd);
    frameCount = endingFrame + Math.ceil(1.8 * fps);
    return { ...scene, timeline, nextFrame, endingFrame, end: frameCount };
  });
  let shown: ChatMessage[] = [];
  let currentSession = scenes[0].session;
  const frameParams = {
    ctx,
    width,
    height,
    viewMode,
    darkMode,
    partBadge: partLabel,
    hookText,
    voiceCaptions,
    framing,
    showWatermark: watermark,
  };
  let activeVoice: { id: string; start: number; duration: number } | undefined;

  try {
    checkAborted();
    await output.start();
    let rendered = 0;
    for (const scene of scenesWithTiming) {
      currentSession = scene.session;
      shown = [];
      activeVoice = undefined;
      for (const { message, timing, start, delivery, voiceDuration } of scene.timeline) {
        checkAborted();
        for (let frame = start; frame < delivery; frame++) {
          if ((frame & 7) === 0) checkAborted();
          const state = sampleMessageTimeline(timing, (frame - start) * frameMs);
          await addFrame(frame, state.typing ? message : null, state.composerText);
        }
        shown.push(message);
        if (voiceDuration) activeVoice = { id: message.id, start: delivery, duration: voiceDuration };
        for (let step = 0; step < popFrames; step++) {
          await addFrame(delivery + step, null, "", (step + 1) / popFrames);
        }
        rendered++;
        onProgress?.(Math.round(rendered / entries.length * 85), `Rendering message ${rendered} of ${entries.length}…`);
      }
      for (let frame = scene.nextFrame; frame < scene.end; frame++) {
        if ((frame & 7) === 0) checkAborted();
        await addFrame(frame, null, "", undefined, scene.reachesEnding && frame >= scene.endingFrame);
      }
    }
    video.close();

    if (audio) {
      checkAborted();
      onProgress?.(90, "Mixing audio…");
      const mix = new OfflineAudioContext(1, Math.ceil(frameCount / fps * audioSampleRate), audioSampleRate);
      for (const { session, timeline, reachesEnding, endingFrame } of scenesWithTiming) {
        for (const { message, delivery } of timeline) {
          const time = delivery / fps;
          const kind = message.type !== "chat" ? "system" : message.isMe ? "outgoing" : "incoming";
          scheduleSoundEffect(mix, platformMessageSound(session.platform || "whatsapp", kind), time);
          if (message.sfx) scheduleSoundEffect(mix, message.sfx, time);
          const voice = voiceBuffers.get(message.id);
          if (voice) {
            const source = mix.createBufferSource();
            source.buffer = voice;
            const gain = mix.createGain();
            gain.gain.value = 0.95;
            source.connect(gain).connect(mix.destination);
            source.start(time);
          }
        }
        if (reachesEnding) {
          const time = endingFrame / fps;
          if (session.endingType === "low-battery") scheduleSoundEffect(mix, "low-battery-tone", time);
          else if (session.endingType === "incoming-call") scheduleSoundEffect(mix, "ringtone-pulse", time);
          else if (session.endingType === "blocked" || session.endingType === "to-be-continued") scheduleSoundEffect(mix, "vine-boom", time);
        }
      }
      await audio.add(await mix.startRendering());
      audio.close();
    }

    checkAborted();
    onProgress?.(98, "Finalizing video…");
    await output.finalize();
    if (!target.buffer?.byteLength) throw new Error("The browser produced an empty recording.");
    return {
      blob: new Blob([target.buffer], { type: await output.getMimeType() }),
      extension: encoding.extension,
      synthesizedVoices,
    };
  } catch (error) {
    await output.cancel().catch(() => undefined);
    throw error;
  }

  async function addFrame(
    frame: number,
    typingMsg: ChatMessage | null,
    composerText: string,
    popProgress?: number,
    showEndingOverlay = false,
  ) {
    const voiceProgress = activeVoice ? (frame - activeVoice.start) / fps / activeVoice.duration : 0;
    if (voiceProgress >= 1) activeVoice = undefined;
    const sec = frame / fps;
    const hookOpacity =
      !hookText?.trim()
        ? 0
        : sec < 2.6
          ? 1
          : sec < 3.1
            ? Math.max(0, 1 - (sec - 2.6) / 0.5)
            : 0;
    renderCanvasFrame({
      ...frameParams,
      session: currentSession,
      messages: shown,
      typingMsg,
      composerText,
      popProgress,
      showEndingOverlay,
      hookOpacity,
      progressRatio: frameCount > 1 ? frame / (frameCount - 1) : 1,
      activeVoiceMsgId: activeVoice?.id,
      activeVoiceProgress: activeVoice ? voiceProgress : 0,
    });
    await video.add(frame / fps, 1 / fps);
  }
}

// ============================================================================
// TIKTOK PHOTO MODE / INSTAGRAM CAROUSEL SLIDE DECK EXPORTER (4:5 1080x1350)
// ============================================================================

export interface CarouselSlide {
  index: number;
  filename: string;
  dataUrl: string;
  label: string;
}

export async function exportChatCarousel(
  session: ChatSession,
  options: {
    startIndex: number;
    endIndex: number;
    darkMode: boolean;
    hookText?: string;
    partLabel?: string;
    framing?: "full-bleed" | "phone-glass";
    watermark?: boolean;
    messagesPerSlide?: number;
  },
): Promise<CarouselSlide[]> {
  const {
    startIndex,
    endIndex,
    darkMode,
    hookText,
    partLabel,
    framing = "phone-glass",
    watermark = false,
    messagesPerSlide = 4,
  } = options;

  const slice = session.messages
    .slice(startIndex, Math.min(endIndex, session.messages.length))
    .map((m) => ({ ...m, isMe: m.senderId === session.povParticipantId }));

  if (!slice.length) throw new Error("Select at least one message to export.");
  await prepareVideoArtwork(session, slice);

  // 4:5 portrait ratio (1080x1350) — optimal for TikTok Photo Mode & Instagram Carousels
  const logicalW = 432;
  const logicalH = 540;
  const scale = 2.5; // 1080 x 1350
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(logicalW * scale);
  canvas.height = Math.round(logicalH * scale);
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Could not initialize carousel canvas.");

  const slug = session.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

  const chunkCount = Math.max(1, Math.ceil(slice.length / messagesPerSlide));
  const slides: CarouselSlide[] = [];

  for (let i = 0; i < chunkCount; i++) {
    const end = Math.min(slice.length, (i + 1) * messagesPerSlide);
    const visibleUpTo = slice.slice(0, end);
    const isFirst = i === 0;
    const isLast = i === chunkCount - 1;

    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    renderCanvasFrame({
      ctx,
      width: logicalW,
      height: logicalH,
      session,
      messages: visibleUpTo,
      typingMsg: null,
      composerText: "",
      viewMode: "mobile",
      darkMode,
      partBadge: partLabel || `${i + 1} / ${chunkCount}`,
      hookText: isFirst ? hookText || session.title : undefined,
      hookOpacity: isFirst ? 1 : 0,
      framing,
      progressRatio: (i + 1) / chunkCount,
      showEndingOverlay: isLast && endIndex >= session.messages.length,
      showWatermark: watermark && isLast,
    });

    // Subtle swipe cue on non-final slides
    if (!isLast) {
      ctx.save();
      const pill = `Swipe ${i + 1}/${chunkCount} →`;
      ctx.font = `700 10px ${WHATSAPP_FONT_STACK}`;
      const pw = ctx.measureText(pill).width + 16;
      const px = logicalW - pw - 14;
      const py = logicalH - 28;
      ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
      drawRoundedRect(ctx, px, py, pw, 20, 10);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.fillText(pill, px + pw / 2, py + 13.5);
      ctx.restore();
    }

    slides.push({
      index: i + 1,
      filename: `${slug || "lvnchat"}-slide-${String(i + 1).padStart(2, "0")}.png`,
      dataUrl: canvas.toDataURL("image/png"),
      label: isFirst
        ? `Slide 1 (Hook)`
        : isLast
          ? `Slide ${i + 1} (Ending)`
          : `Slide ${i + 1}`,
    });
  }

  return slides;
}

export function generateViralCaptionPack(
  session: ChatSession,
  hookText?: string,
): string {
  const platformTag =
    session.platform === "imessage"
      ? "#imessage #textstory"
      : session.platform === "messenger" ? "#messenger #chatstory" : session.platform === "instagram"
        ? "#instagramdm #dmstory"
        : session.platform === "discord"
          ? "#discord #discordmemes"
          : "#whatsapp #whatsappchat #textstory";
  const hook = (hookText || `Wait till the end of "${session.title}" 😭`).trim();
  const cta =
    session.endingType === "to-be-continued" || session.partNumber > 1
      ? "Comment 'PART 2' if you need the next episode 👇"
      : "Who was wrong here? Drop your verdict below 👇";
  const extraTags = (session.tags || [])
    .slice(0, 3)
    .map((t) => `#${t.replace(/[^a-z0-9]/gi, "").toLowerCase()}`)
    .filter((t) => t.length > 1)
    .join(" ");
  return `${hook}\n\n${cta}\n\n${platformTag} #chatstory #fyp #viral #storytime ${extraTags}`.trim();
}

export async function exportChatPng(
  session: ChatSession,
  viewMode: "mobile" | "desktop",
  darkMode: boolean,
  resolution: 1080 | 2160 = 1080,
): Promise<void> {
  await prepareVideoArtwork(session, session.messages);
  const width = viewMode === "mobile" ? 420 : 820;
  let height = 760;
  const scale = resolution / width;

  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);

  renderCanvasFrame({
    ctx,
    width,
    height,
    session,
    messages: session.messages,
    typingMsg: null,
    composerText: "",
    viewMode,
    darkMode,
    showEndingOverlay: true,
  });

  height = Math.ceil(
    renderCanvasFrame({
      ctx,
      width,
      height,
      session,
      messages: session.messages,
      typingMsg: null,
      composerText: "",
      viewMode,
      darkMode,
      showEndingOverlay: true,
    }),
  );
  canvas.height = height * scale;
  ctx.scale(scale, scale);
  renderCanvasFrame({
    ctx,
    width,
    height,
    session,
    messages: session.messages,
    typingMsg: null,
    composerText: "",
    viewMode,
    darkMode,
    showEndingOverlay: true,
  });
  const dataUrl = canvas.toDataURL("image/png");
  const a = document.createElement("a");
  const slug = session.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  a.download = `${slug || "lvnchat"}-${viewMode}.png`;
  a.href = dataUrl;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
