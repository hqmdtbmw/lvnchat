import { chatLook } from "./chatLook";
import type { ChatSession } from "../types/chat";

export const wallpaperTile = "/chat-illustrations.svg";
export const defaultPatternStrength = 0.23;
export const minPatternScale = 0.7;
export const maxPatternScale = 1.4;

export type WallpaperOptions = Pick<ChatSession, "platform" | "wallpaperStyle" | "wallpaperColor" | "wallpaperImage" | "wallpaperStrength" | "wallpaperScale" | "wallpaperBrightness">;

function bounded(value: number | undefined, fallback: number, low: number, high: number) {
  return value === undefined || !Number.isFinite(value) ? fallback : Math.max(low, Math.min(high, value));
}

export function wallpaperSettings(session: WallpaperOptions, dark: boolean, view: "mobile" | "desktop" = "mobile") {
  const platform = session.platform ?? "whatsapp";
  const custom = Boolean(session.wallpaperImage);
  const mode = session.wallpaperStyle;
  const pattern = !custom && (mode === "light" || mode === "dark" || (!mode && platform === "whatsapp"));
  const darkPattern = mode === "dark" || (!mode && dark);
  const size = bounded(session.wallpaperScale, 1, minPatternScale, maxPatternScale);
  const scale = size * (view === "mobile" ? .74 : .96);
  return {
    pattern,
    color: session.wallpaperColor || (pattern ? chatLook(darkPattern, view).background : undefined),
    strength: bounded(session.wallpaperStrength, defaultPatternStrength, 0, 1),
    brightness: bounded(session.wallpaperBrightness, 1, 0.3, 1.3),
    ink: darkPattern ? view === "desktop" ? "#626965" : "#6b7a80" : "#b19c7e",
    scale,
    size,
    width: 512 * scale,
    height: 420 * scale,
  };
}

export function wallpaperPatternStyle(wall: ReturnType<typeof wallpaperSettings>, thumbnail = false) {
  const ratio = thumbnail ? .48 : 1;
  return {
    backgroundColor: wall.ink,
    maskImage: `url(${wallpaperTile})`,
    maskRepeat: "repeat",
    maskPosition: "top left",
    maskSize: `${wall.width * ratio}px ${wall.height * ratio}px`,
    opacity: wall.strength,
  };
}
