// ============================================================================
// LvnChat Studio - Zero-CORS Dynamic Brand & Organization Vector Logo Engine
// Supports:
//  1. Custom Image / Live Web Vector SVG Data URLs (Iconify 200k+ / Uploads)
//  2. Bespoke Multi-Color Enterprise, Tech & Nigerian/Global Vector SVGs
//  3. 3,300+ Offline SimpleIcons Vector Catalog with Auto-Luminance Contrast
//  4. Procedural Corporate Monograms (Fallback)
// ============================================================================

import { useEffect, useState } from "react";
import type { Participant } from "../types/chat";
import {
  ensureBrandCatalogLoaded,
  isBrandCatalogLoaded,
  onBrandCatalogReady,
  resolveBrand,
  findOmniBrand,
} from "./brandRegistry";

/**
 * Calculates relative luminance of a 6-digit hex color (0.0 = black, 1.0 = white)
 * so we never render white-on-white or yellow-on-white logos.
 */
function getHexLuminance(hexColor: string): number {
  const clean = hexColor.replace("#", "").trim();
  if (clean.length !== 6) return 0.2;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Deterministic hash for any arbitrary company or participant name to generate
 * an authoritative corporate color palette and geometric emblem shape.
 */
export function getBrandPalette(name: string): {
  bg: string;
  accent: string;
  shape: "circle" | "square" | "hexagon";
} {
  const corporatePalettes = [
    { bg: "#003366", accent: "#FFCC00", shape: "square" as const },
    { bg: "#0F172A", accent: "#38BDF8", shape: "hexagon" as const },
    { bg: "#1E3A8A", accent: "#60A5FA", shape: "circle" as const },
    { bg: "#831843", accent: "#F472B6", shape: "circle" as const },
    { bg: "#064E3B", accent: "#34D399", shape: "hexagon" as const },
    { bg: "#701A75", accent: "#E879F9", shape: "circle" as const },
    { bg: "#7C2D12", accent: "#FB923C", shape: "square" as const },
    { bg: "#18181B", accent: "#E4E4E7", shape: "hexagon" as const },
    { bg: "#1E293B", accent: "#A855F7", shape: "square" as const },
    { bg: "#0284C7", accent: "#FFFFFF", shape: "circle" as const },
  ];

  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 37 + name.charCodeAt(i)) % 997;
  }
  return corporatePalettes[Math.abs(hash) % corporatePalettes.length];
}

// ============================================================================
// REACT SVG COMPONENT FOR UI STAGE & CAST EDITOR
// ============================================================================

interface BrandAvatarProps {
  participant:
    | Participant
    | {
        name: string;
        badge?: string;
        color?: string;
        avatarKey?: string;
        avatarDataUrl?: string;
      };
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function BrandAvatar({
  participant,
  size = "sm",
  className = "",
}: BrandAvatarProps) {
  const [, setCatalogVersion] = useState(0);
  useEffect(() => {
    if (isBrandCatalogLoaded()) return;
    return onBrandCatalogReady(() => setCatalogVersion((v) => v + 1));
  }, []);

  const record = findOmniBrand(participant.avatarKey, participant.name);
  const [remote, setRemote] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    let active = true;
    if (record && !participant.avatarDataUrl) void loadBrandImage(record).then(image => { if (active) setRemote(image); });
    return () => { active = false; };
  }, [record, participant.avatarDataUrl]);
  const imageUrl = participant.avatarDataUrl || (remote && record && brandImages.get(record.domain) === remote ? remote.src : undefined);
  const dim =
    size === "sm" ? "w-7 h-7" : size === "md" ? "w-9 h-9" : "w-11 h-11";

  // 1. Custom User Photo or Web-Fetched Vector SVG Data URL
  if (imageUrl) {
    return (
      <span
        className={`${dim} rounded-full bg-white flex items-center justify-center overflow-hidden shrink-0 select-none shadow-xs border border-black/10 ${className}`}
      >
        <img
          src={imageUrl}
          alt={participant.name}
          className="w-full h-full object-contain p-0.5"
        />
      </span>
    );
  }

  // 3. 3,300+ Offline SimpleIcons Catalog (Auto-Luminance Contrast)
  const brand = resolveBrand(participant.avatarKey, participant.name);
  if (brand) {
    const lum = getHexLuminance(brand.hex);
    const bgFill = lum > 0.72 ? "#0F172A" : `#${brand.hex}`;
    const fgFill = lum > 0.72 ? `#${brand.hex}` : "#FFFFFF";
    return (
      <svg
        viewBox="0 0 36 36"
        role="img"
        aria-label={brand.title}
        className={`${dim} rounded-full shrink-0 select-none shadow-xs ${className}`}
      >
        <circle cx="18" cy="18" r="18" fill={bgFill} />
        <path
          d={brand.path}
          transform="translate(7.5 7.5) scale(0.875)"
          fill={fgFill}
        />
      </svg>
    );
  }

  // 4. Procedural Corporate Vector Monogram for Any Arbitrary Person / Organization
  const palette = getBrandPalette(participant.name);
  const initials = (
    participant.badge ||
    participant.name
      .replace(/[^\p{L}\p{N}\s]/gu, "")
      .trim()
      .slice(0, 2) ||
    "?"
  ).toUpperCase();

  return (
    <div
      className={`${dim} rounded-full flex items-center justify-center text-white text-[10.5px] font-bold tracking-tight shadow-xs select-none shrink-0 border border-white/20 ${className}`}
      style={{
        backgroundColor: participant.color || palette.bg,
        backgroundImage: `linear-gradient(135deg, ${participant.color || palette.bg} 0%, ${palette.accent}33 100%)`,
      }}
    >
      <span>{initials}</span>
    </div>
  );
}

// ============================================================================
// CANVAS VECTOR & IMAGE DRAWING ENGINE (Zero-CORS, Works in PNG & Video Export)
// ============================================================================

const brandImages = new Map<string, HTMLImageElement>();
const pendingBrands = new Map<string, Promise<HTMLImageElement | null>>();
function loadBrandImage(record: NonNullable<ReturnType<typeof findOmniBrand>>) {
  const cached = brandImages.get(record.domain);
  if (cached) return Promise.resolve(cached);
  const pending = pendingBrands.get(record.domain);
  if (pending) return pending;
  const request = (async () => {
    let offlineImage: HTMLImageElement | null = null;
    try {
      const snapshot = await fetch("/data/brand-images/" + record.domain + ".json");
      if (snapshot.ok) {
        const { dataUrl, refreshedAt } = await snapshot.json();
        if (typeof dataUrl === "string" && dataUrl.startsWith("data:image/")) {
          const image = new Image();
          image.src = dataUrl;
          await image.decode();
          brandImages.set(record.domain, image);
          if (Date.now() - refreshedAt < 30 * 86400000) return image;
          offlineImage = image;
        }
      }
    } catch { /* Fetch current artwork when a local snapshot is unavailable. */ }
    for (const url of record.urls) {
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(3500), credentials: "omit" });
        if (!response.ok) continue;
        const blob = await response.blob();
        if (!blob.type.startsWith("image/")) continue;
        const image = new Image();
        image.src = URL.createObjectURL(blob);
        try { await image.decode(); } catch { URL.revokeObjectURL(image.src); continue; }
        brandImages.set(record.domain, image);
        return image;
      } catch { /* Try the next catalog source. */ }
    }
    return offlineImage;
  })().finally(() => pendingBrands.delete(record.domain));
  pendingBrands.set(record.domain, request);
  return request;
}

const canvasAvatarImageCache = new Map<string, HTMLImageElement>();

/**
 * Pre-decodes all custom uploaded or web-fetched SVG `avatarDataUrl` images
 * so synchronous 60fps canvas rendering can draw them immediately.
 */
export async function preloadParticipantAvatars(
  participants: Array<{ name: string; avatarKey?: string; avatarDataUrl?: string }>,
): Promise<void> {
  await ensureBrandCatalogLoaded();
  const promises = participants
    .map((p) => p.avatarDataUrl)
    .filter((url): url is string => Boolean(url && !canvasAvatarImageCache.has(url)))
    .map(
      (url) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.crossOrigin = "anonymous";
          img.onload = () => {
            canvasAvatarImageCache.set(url, img);
            resolve();
          };
          img.onerror = () => resolve();
          img.src = url;
        }),
    );
  await Promise.all([...promises, ...participants.map(person => {
    const record = findOmniBrand(person.avatarKey, person.name);
    return !person.avatarDataUrl && record ? loadBrandImage(record) : undefined;
  })]);
}

export function drawCanvasParticipantLogo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  participant: {
    name: string;
    badge?: string;
    color?: string;
    avatarKey?: string;
    avatarDataUrl?: string;
  },
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  // 1. Custom Image or Web-Fetched Vector SVG Data URL
  const record = findOmniBrand(participant.avatarKey, participant.name);
  const image = participant.avatarDataUrl
    ? canvasAvatarImageCache.get(participant.avatarDataUrl)
    : record && brandImages.get(record.domain);
  if (image) {
    const scale = (r * 1.8) / Math.max(image.naturalWidth, image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    ctx.fillStyle = "#fff";
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.drawImage(image, cx - width / 2, cy - height / 2, width, height);
    ctx.restore();
    return;
  }

  // 3. 3,300+ Offline SimpleIcons Vector Path Rendering
  const brand = resolveBrand(participant.avatarKey, participant.name);
  if (brand) {
    const lum = getHexLuminance(brand.hex);
    ctx.fillStyle = lum > 0.72 ? "#0F172A" : `#${brand.hex}`;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.translate(cx - r * 0.62, cy - r * 0.62);
    ctx.scale((r * 1.24) / 24, (r * 1.24) / 24);
    ctx.fillStyle = lum > 0.72 ? `#${brand.hex}` : "#FFFFFF";
    ctx.fill(new Path2D(brand.path));
    ctx.restore();
    return;
  }

  // 4. Procedural Corporate Monogram Fallback
  const palette = getBrandPalette(participant.name);
  const bColor = participant.color || palette.bg;
  ctx.fillStyle = bColor;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.beginPath();
  ctx.arc(cx + r * 0.3, cy - r * 0.3, r * 0.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#FFFFFF";
  ctx.font = `700 ${Math.round(r * 0.72)}px sans-serif`;
  ctx.textAlign = "center";
  const label = (
    participant.badge || participant.name.slice(0, 2)
  ).toUpperCase();
  ctx.fillText(label, cx, cy + r * 0.26);

  ctx.restore();
  ctx.textAlign = "left";
}
