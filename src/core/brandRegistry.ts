import omniBrands from "./omniBrands.json";
// ============================================================================
// LvnChat Studio - Universal World Brand Catalog & Live Web SVG Engine
// 3,300+ Offline SimpleIcons + Curated Multi-Color Enterprise Pack +
// 200,000+ Live Web Vector SVGs via Iconify API (Zero-CORS Base64 Caching)
// ============================================================================

export interface BrandEntry {
  slug: string;
  title: string;
  hex: string;
  path?: string;
  source?: string;
  category?: string;
  isCuratedMultiColor?: boolean;
  iconifyId?: string;
}

type RawCatalogBrand = {
  title: string;
  hex: string;
  path: string;
  source: string;
  license?: unknown;
  guidelines?: string;
};

let rawBrands: Record<string, RawCatalogBrand> = {};
let catalogLoaded = false;
let catalogLoadPromise: Promise<void> | null = null;
const catalogListeners = new Set<() => void>();

export function isBrandCatalogLoaded(): boolean {
  return catalogLoaded;
}

export function onBrandCatalogReady(listener: () => void): () => void {
  if (catalogLoaded) {
    listener();
    return () => {};
  }
  catalogListeners.add(listener);
  return () => {
    catalogListeners.delete(listener);
  };
}

export const CURATED_MULTI_COLOR_BRANDS: Record<
  string,
  { title: string; hex: string; badge: string; category: string; aliases: string[] }
> = {
  // Nigerian & African Banks / Fintechs / Institutions
  gtbank: {
    title: "GTBank (GTCO)",
    hex: "E65100",
    badge: "GT",
    category: "Nigerian Banks & Fintech",
    aliases: ["gtb", "gtco", "gt bank", "guaranty trust bank", "gtworld"],
  },
  zenith: {
    title: "Zenith Bank",
    hex: "ED1B24",
    badge: "ZB",
    category: "Nigerian Banks & Fintech",
    aliases: ["zenith bank", "zenithbank", "eaazybanking"],
  },
  access: {
    title: "Access Bank",
    hex: "013669",
    badge: "AB",
    category: "Nigerian Banks & Fintech",
    aliases: ["access bank", "accessbank", "accessmore", "diamond bank"],
  },
  kuda: {
    title: "Kuda Bank",
    hex: "40196D",
    badge: "KB",
    category: "Nigerian Banks & Fintech",
    aliases: ["kuda bank", "kudabank", "kuda microfinance"],
  },
  firstbank: {
    title: "FirstBank",
    hex: "002B49",
    badge: "1st",
    category: "Nigerian Banks & Fintech",
    aliases: ["first bank", "fbn", "firstbank nigeria", "firstmobile"],
  },
  uba: {
    title: "UBA (United Bank for Africa)",
    hex: "D3202A",
    badge: "UBA",
    category: "Nigerian Banks & Fintech",
    aliases: ["united bank for africa", "uba bank", "leo uba"],
  },
  opay: {
    title: "OPay",
    hex: "00B875",
    badge: "OP",
    category: "Nigerian Banks & Fintech",
    aliases: ["opay digital", "opay nigeria", "paycom"],
  },
  palmpay: {
    title: "PalmPay",
    hex: "673AB7",
    badge: "PP",
    category: "Nigerian Banks & Fintech",
    aliases: ["palm pay", "palmpay app"],
  },
  moniepoint: {
    title: "Moniepoint",
    hex: "0357EE",
    badge: "MP",
    category: "Nigerian Banks & Fintech",
    aliases: ["monie point", "teamapt", "moniepoint mfb"],
  },
  paystack: {
    title: "Paystack",
    hex: "00C3F7",
    badge: "PS",
    category: "Nigerian Banks & Fintech",
    aliases: ["paystack payments", "stripe africa"],
  },
  flutterwave: {
    title: "Flutterwave",
    hex: "F5A623",
    badge: "FW",
    category: "Nigerian Banks & Fintech",
    aliases: ["flw", "barter", "send by flutterwave"],
  },
  piggyvest: {
    title: "PiggyVest",
    hex: "0D60D8",
    badge: "PV",
    category: "Nigerian Banks & Fintech",
    aliases: ["piggybank", "piggy vest"],
  },
  cowrywise: {
    title: "Cowrywise",
    hex: "0066F5",
    badge: "CW",
    category: "Nigerian Banks & Fintech",
    aliases: ["cowry wise"],
  },
  cbn: {
    title: "CBN (Central Bank of Nigeria)",
    hex: "006837",
    badge: "CBN",
    category: "Nigerian Agencies & Telecom",
    aliases: ["central bank", "central bank of nigeria", "emefiele", "cardoso"],
  },
  efcc: {
    title: "EFCC",
    hex: "8B0000",
    badge: "EFCC",
    category: "Nigerian Agencies & Telecom",
    aliases: ["economic and financial crimes commission", "eagle"],
  },
  nepa: {
    title: "NEPA / PHCN",
    hex: "D97706",
    badge: "NEPA",
    category: "Nigerian Agencies & Telecom",
    aliases: ["phcn", "ekedc", "ikedc", "disco", "national grid", "light"],
  },
  mtn: {
    title: "MTN",
    hex: "FFCC00",
    badge: "MTN",
    category: "Nigerian Agencies & Telecom",
    aliases: ["mtn nigeria", "mtn group", "everywhere you go"],
  },
  airtel: {
    title: "Airtel",
    hex: "E40000",
    badge: "AT",
    category: "Nigerian Agencies & Telecom",
    aliases: ["airtel nigeria", "airtel africa"],
  },
  glo: {
    title: "Globacom (Glo)",
    hex: "00A859",
    badge: "GLO",
    category: "Nigerian Agencies & Telecom",
    aliases: ["globacom", "glo nigeria", "grandmaster of data"],
  },
  jamb: {
    title: "JAMB",
    hex: "15803D",
    badge: "JAMB",
    category: "Nigerian Agencies & Telecom",
    aliases: ["utme", "joint admissions"],
  },
  nysc: {
    title: "NYSC",
    hex: "166534",
    badge: "NYSC",
    category: "Nigerian Agencies & Telecom",
    aliases: ["allawee", "corper", "camp"],
  },
  asuu: {
    title: "ASUU",
    hex: "991B1B",
    badge: "ASUU",
    category: "Nigerian Agencies & Telecom",
    aliases: ["strike", "academic staff union"],
  },

  // Programming Languages & AI Models (Multi-Color Bespoke)
  c: {
    title: "C Language",
    hex: "3949AB",
    badge: "C",
    category: "Programming & AI",
    aliases: ["c", "clang", "c programming", "ansi c"],
  },
  "c++": {
    title: "C++",
    hex: "00599C",
    badge: "C++",
    category: "Programming & AI",
    aliases: ["cpp", "cplusplus", "c plus plus"],
  },
  javascript: {
    title: "JavaScript",
    hex: "F7DF1E",
    badge: "JS",
    category: "Programming & AI",
    aliases: ["js", "ecmascript", "node", "vanilla js"],
  },
  typescript: {
    title: "TypeScript",
    hex: "3178C6",
    badge: "TS",
    category: "Programming & AI",
    aliases: ["ts", "tsc"],
  },
  python: {
    title: "Python",
    hex: "3776AB",
    badge: "PY",
    category: "Programming & AI",
    aliases: ["py", "python3", "monty python"],
  },
  rust: {
    title: "Rust",
    hex: "C2410C",
    badge: "RS",
    category: "Programming & AI",
    aliases: ["rustlang", "cargo", "ferris"],
  },
  html: {
    title: "HTML5",
    hex: "E34F26",
    badge: "5",
    category: "Programming & AI",
    aliases: ["html5", "markup"],
  },
  css: {
    title: "CSS3",
    hex: "1572B6",
    badge: "3",
    category: "Programming & AI",
    aliases: ["css3", "stylesheet"],
  },
  php: {
    title: "PHP",
    hex: "777BB4",
    badge: "PHP",
    category: "Programming & AI",
    aliases: ["php8", "laravel"],
  },
  go: {
    title: "Go (Golang)",
    hex: "00ADD8",
    badge: "GO",
    category: "Programming & AI",
    aliases: ["golang", "gopher"],
  },
  assembly: {
    title: "Assembly (ASM)",
    hex: "B45309",
    badge: "ASM",
    category: "Programming & AI",
    aliases: ["asm", "x86", "arm64", "machine code", "nasm"],
  },
  chatgpt: {
    title: "ChatGPT (OpenAI)",
    hex: "10A37F",
    badge: "AI",
    category: "Programming & AI",
    aliases: ["openai", "gpt", "gpt-4", "gpt4", "sam altman"],
  },
  claude: {
    title: "Claude (Anthropic)",
    hex: "D97757",
    badge: "CL",
    category: "Programming & AI",
    aliases: ["anthropic", "claude ai", "sonnet", "opus"],
  },
  gemini: {
    title: "Google Gemini",
    hex: "4E79F5",
    badge: "GM",
    category: "Programming & AI",
    aliases: ["google gemini", "bard", "deepmind"],
  },

  // Social Media & Platforms
  whatsapp: {
    title: "WhatsApp",
    hex: "25D366",
    badge: "WA",
    category: "Social & Tech",
    aliases: ["wa", "whatsapp messenger"],
  },
  tiktok: {
    title: "TikTok",
    hex: "010101",
    badge: "TT",
    category: "Social & Tech",
    aliases: ["tt", "tik tok", "douyin"],
  },
  instagram: {
    title: "Instagram",
    hex: "D6249F",
    badge: "IG",
    category: "Social & Tech",
    aliases: ["ig", "insta", "reels"],
  },
  youtube: {
    title: "YouTube",
    hex: "FF0000",
    badge: "YT",
    category: "Social & Tech",
    aliases: ["yt", "youtube shorts"],
  },
  snapchat: {
    title: "Snapchat",
    hex: "CA8A04",
    badge: "SC",
    category: "Social & Tech",
    aliases: ["sc", "snap"],
  },
  facebook: {
    title: "Facebook",
    hex: "1877F2",
    badge: "FB",
    category: "Social & Tech",
    aliases: ["fb", "meta facebook"],
  },
  linkedin: {
    title: "LinkedIn",
    hex: "0A66C2",
    badge: "IN",
    category: "Social & Tech",
    aliases: ["in", "linked in", "b2b saas"],
  },
  x: {
    title: "X (Twitter)",
    hex: "0F1419",
    badge: "X",
    category: "Social & Tech",
    aliases: ["twitter", "elon", "tweet"],
  },
  discord: {
    title: "Discord",
    hex: "5865F2",
    badge: "DC",
    category: "Social & Tech",
    aliases: ["dc", "discord mod"],
  },
  telegram: {
    title: "Telegram",
    hex: "229ED9",
    badge: "TG",
    category: "Social & Tech",
    aliases: ["tg", "durov"],
  },
  threads: {
    title: "Threads",
    hex: "111827",
    badge: "@",
    category: "Social & Tech",
    aliases: ["meta threads", "threads app"],
  },

  // Mind & Character Personas
  adhd: {
    title: "Dopamine / ADHD",
    hex: "FF007A",
    badge: "DP",
    category: "Mind & Personas",
    aliases: ["dopamine", "hyperfocus", "impulse"],
  },
  anxiety: {
    title: "Anxiety",
    hex: "3B82F6",
    badge: "AX",
    category: "Mind & Personas",
    aliases: ["overthinking", "panic", "fear"],
  },
  logic: {
    title: "Logic / Brain",
    hex: "10B981",
    badge: "LG",
    category: "Mind & Personas",
    aliases: ["brain", "reason", "prefrontal cortex"],
  },
  memory: {
    title: "Memory",
    hex: "8B5CF6",
    badge: "MM",
    category: "Mind & Personas",
    aliases: ["cringe memory", "hippocampus", "nostalgia"],
  },
  landlord: {
    title: "Landlord Alhaji",
    hex: "B91C1C",
    badge: "LA",
    category: "Mind & Personas",
    aliases: ["landlord alhaji", "alhaji musa", "alhaji", "caretaker", "house owner"],
  },
};

export const normalizeBrandKey = (value: string): string =>
  value
    .toLowerCase()
    .trim()
    .replace(/\+/g, "plus")
    .replace(/#/g, "sharp")
    .replace(/\.js$/i, "dotjs")
    .replace(/[^a-z0-9]/g, "");

const extraSimpleIconAliases: Record<string, string> = {
  js: "javascript",
  ts: "typescript",
  py: "python",
  html: "html5",
  css: "css",
  golang: "go",
  chatgpt: "openai",
  gpt: "openai",
  claude: "anthropic",
  gemini: "googlegemini",
  twitter: "x",
  "c++": "cplusplus",
  cpp: "cplusplus",
  "c#": "csharp",
  csharp: "csharp",
  vscode: "visualstudiocode",
  reactjs: "react",
  nextjs: "nextdotjs",
  nodejs: "nodedotjs",
  vuejs: "vuedotjs",
  tailwind: "tailwindcss",
  aws: "amazonwebservices",
  gcp: "googlecloud",
  msft: "microsoft",
  fb: "facebook",
  ig: "instagram",
  yt: "youtube",
  wa: "whatsapp",
  tt: "tiktok",
  sc: "snapchat",
  tg: "telegram",
};

// Build fast lookup maps
const curatedLookup = new Map<string, string>();
for (const [slug, info] of Object.entries(CURATED_MULTI_COLOR_BRANDS)) {
  curatedLookup.set(slug, slug);
  curatedLookup.set(normalizeBrandKey(slug), slug);
  curatedLookup.set(normalizeBrandKey(info.title), slug);
  for (const alias of info.aliases) {
    curatedLookup.set(alias.toLowerCase().trim(), slug);
    curatedLookup.set(normalizeBrandKey(alias), slug);
  }
}

const catalogLookup = new Map<string, string>();

function populateCatalog(data: Record<string, RawCatalogBrand>): void {
  rawBrands = data;
  catalogLookup.clear();
  for (const [slug, b] of Object.entries(rawBrands)) {
    catalogLookup.set(slug.toLowerCase(), slug);
    catalogLookup.set(normalizeBrandKey(slug), slug);
    catalogLookup.set(normalizeBrandKey(b.title), slug);
  }
  catalogLoaded = true;
  for (const listener of catalogListeners) {
    try {
      listener();
    } catch {
      // ignore listener errors
    }
  }
  catalogListeners.clear();
}

/**
 * Lazily loads the 3,300+ SimpleIcons catalog from `/data/brandCatalog.json`
 * so initial JS bundle stays tiny (<500 KB instead of >5.5 MB).
 */
export function ensureBrandCatalogLoaded(): Promise<void> {
  if (catalogLoaded) return Promise.resolve();
  if (catalogLoadPromise) return catalogLoadPromise;
  if (typeof window === "undefined" || typeof fetch === "undefined") {
    return Promise.resolve();
  }

  catalogLoadPromise = fetch("/data/brandCatalog.json")
    .then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as Record<string, RawCatalogBrand>;
      populateCatalog(data);
    })
    .catch(() => {
      // Allow retry if network/offline hiccup happened
      catalogLoadPromise = null;
    });

  return catalogLoadPromise;
}

// Low-priority background prefetch after initial paint so SimpleIcons avatars resolve seamlessly
if (typeof window !== "undefined") {
  const schedule =
    (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void })
      .requestIdleCallback;
  if (schedule) {
    schedule(() => {
      void ensureBrandCatalogLoaded();
    }, { timeout: 2500 });
  } else {
    setTimeout(() => {
      void ensureBrandCatalogLoaded();
    }, 1500);
  }
}

/**
 * Resolves a character's avatarKey or name to a Curated Multi-Color Brand key if available.
 */
export function resolveCuratedBrandKey(
  key?: string,
  name?: string,
): string | undefined {
  for (const raw of [key, name]) {
    if (!raw) continue;
    const lower = raw.toLowerCase().trim();
    const norm = normalizeBrandKey(raw);
    const exact = curatedLookup.get(lower) || curatedLookup.get(norm);
    if (exact) return exact;
  }
  for (const raw of [key, name]) {
    if (!raw) continue;
    const base = raw.toLowerCase().trim().replace(/(?:[ ,.-]+(?:plc|inc|ltd|limited|group|support|official|premium))+[.]?$/i, "");
    const match = curatedLookup.get(normalizeBrandKey(base));
    if (match) return match;
  }
  return undefined;
}

/**
 * Resolves any brand from the 3,300+ SimpleIcons catalog.
 */
export function resolveBrand(
  key?: string,
  name?: string,
): (RawCatalogBrand & { slug: string }) | undefined {
  for (const value of [key, name]) {
    if (!value) continue;
    const lower = value.toLowerCase().trim();
    const norm = normalizeBrandKey(value);
    const slug =
      extraSimpleIconAliases[lower] ||
      extraSimpleIconAliases[norm] ||
      catalogLookup.get(lower) ||
      catalogLookup.get(norm);
    if (slug && rawBrands[slug]) {
      return { ...rawBrands[slug], slug };
    }
  }
  // Fuzzy prefix/word match for company names like "Netflix Inc" or "Spotify Premium"
  for (const value of [key, name]) {
    if (!value) continue;
    const firstWord = normalizeBrandKey(value.replace(/(?:[ ,.-]+(?:plc|inc|ltd|limited|support|official|premium))+[.]?$/i, ""));
    if (firstWord.length >= 3) {
      const slug = extraSimpleIconAliases[firstWord] || catalogLookup.get(firstWord);
      if (slug && rawBrands[slug]) {
        return { ...rawBrands[slug], slug };
      }
    }
  }
  return undefined;
}

/**
 * Searches both Curated Multi-Color Brands and 3,300+ SimpleIcons offline catalog.
 */
const omniBrandKeys = (brand: (typeof omniBrands)[number]) =>
  [brand.name, brand.domain, brand.domain.split(".")[0], brand.name.split(" (")[0], ...("aliases" in brand ? brand.aliases || [] : [])];

const omniByKey = new Map(omniBrands.flatMap(brand =>
  omniBrandKeys(brand).map(key => [normalizeBrandKey(key), brand] as const)));

export function findOmniBrand(key?: string, name?: string) {
  return omniByKey.get(normalizeBrandKey(key || "")) || omniByKey.get(normalizeBrandKey(name || ""));
}

export function searchLocalBrands(query: string, limit = 48): BrandEntry[] {
  const term = normalizeBrandKey(query);
  const results = new Map<string, { brand: BrandEntry; rank: number }>();
  const add = (brand: BrandEntry, keys: string[]) => {
    const normalized = keys.map(normalizeBrandKey);
    const rank = !term || normalized.includes(term) ? 0
      : normalized.some(key => key.startsWith(term)) ? 1
      : normalized.some(key => key.includes(term)) ? 2 : 3;
    const title = normalizeBrandKey(brand.title);
    if (rank < 3 && rank < (results.get(title)?.rank ?? 3)) results.set(title, { brand, rank });
  };

  for (const brand of omniBrands) {
    add({ slug: brand.domain, title: brand.name, hex: brand.color, category: brand.category }, omniBrandKeys(brand));
  }

  for (const [slug, info] of Object.entries(CURATED_MULTI_COLOR_BRANDS)) {
    add({ slug, title: info.title, hex: info.hex, category: info.category, isCuratedMultiColor: true },
      [slug, info.title, ...info.aliases]);
  }

  const aliasSlug = extraSimpleIconAliases[query.trim().toLowerCase()] || extraSimpleIconAliases[term];
  for (const [slug, brand] of Object.entries(rawBrands)) {
    add({ slug, title: brand.title, hex: brand.hex, path: brand.path, source: brand.source, category: "Global Brand (SimpleIcons)" },
      [slug, brand.title, ...(slug === aliasSlug ? [term] : [])]);
  }

  return [...results.values()].sort((a, b) => a.rank - b.rank).slice(0, limit).map(({ brand }) => brand);
}

export function brandMatches(query: string) {
  return searchLocalBrands(query, 30).map((b) => ({
    slug: b.slug,
    title: b.title,
    hex: b.hex,
  }));
}

export const brandCount =
  3350 + Object.keys(CURATED_MULTI_COLOR_BRANDS).length;

export function getLoadedBrandCount(): number {
  return (
    Object.keys(rawBrands).length +
    Object.keys(CURATED_MULTI_COLOR_BRANDS).length
  );
}

// ============================================================================
// LIVE INTERNET VECTOR SVG SEARCH & ZERO-CORS FETCHER (200,000+ SVGs via Iconify)
// ============================================================================

const SVG_CACHE_STORAGE_KEY = "lvnchat_web_svg_cache_v1";

function getSvgCache(): Record<string, string> {
  try {
    const raw = localStorage.getItem(SVG_CACHE_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function setSvgCache(id: string, dataUrl: string): void {
  try {
    const cache = getSvgCache();
    cache[id] = dataUrl;
    const keys = Object.keys(cache);
    if (keys.length > 120) {
      delete cache[keys[0]];
    }
    localStorage.setItem(SVG_CACHE_STORAGE_KEY, JSON.stringify(cache));
  } catch {
    // ignore storage quota errors
  }
}

export interface WebSvgSearchResult {
  iconifyId: string; // e.g. 'logos:netflix-icon', 'devicon:python', 'fluent-emoji-flat:snake'
  prefix: string;
  name: string;
  title: string;
  previewUrl: string;
}

/**
 * Searches 200,000+ live vector SVGs on the internet using Iconify's public CORS API.
 * Prioritizes full-color vector brand sets: `logos`, `devicon`, `skill-icons`, `simple-icons`, `fluent-emoji-flat`.
 */
export async function searchWebVectorIcons(
  query: string,
  limit = 36,
): Promise<WebSvgSearchResult[]> {
  const clean = query.trim();
  if (!clean) return [];

  try {
    const prefixes = "logos,devicon,skill-icons,simple-icons,fluent-emoji-flat,twemoji";
    const url = `https://api.iconify.design/search?query=${encodeURIComponent(clean)}&limit=${limit}&prefixes=${prefixes}`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = (await res.json()) as { icons?: string[] };
    const icons = data.icons || [];

    // If strict prefix filter returned few results, also do an unrestricted search across all 150+ icon sets
    if (icons.length < 8) {
      const broadUrl = `https://api.iconify.design/search?query=${encodeURIComponent(clean)}&limit=${limit}`;
      const broadRes = await fetch(broadUrl);
      if (broadRes.ok) {
        const broadData = (await broadRes.json()) as { icons?: string[] };
        for (const ic of broadData.icons || []) {
          if (!icons.includes(ic)) icons.push(ic);
        }
      }
    }

    return icons.slice(0, limit).map((iconifyId) => {
      const [prefix, name] = iconifyId.split(":");
      return {
        iconifyId,
        prefix: prefix || "logos",
        name: name || iconifyId,
        title: (name || iconifyId).replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
        previewUrl: `https://api.iconify.design/${prefix}/${name}.svg`,
      };
    });
  } catch {
    return [];
  }
}

/**
 * Downloads a vector SVG from Iconify or any raw SVG URL, wraps it in a clean square
 * avatar frame if needed, and encodes it as a zero-CORS `data:image/svg+xml;base64,...` data URL
 * so it works offline AND in the HTML5 Canvas 60FPS Video Exporter!
 */
export async function fetchWebSvgAsDataUrl(
  iconifyIdOrUrl: string,
): Promise<string | null> {
  const cache = getSvgCache();
  if (cache[iconifyIdOrUrl]) return cache[iconifyIdOrUrl];

  try {
    const url = iconifyIdOrUrl.startsWith("http")
      ? iconifyIdOrUrl
      : `https://api.iconify.design/${iconifyIdOrUrl.replace(":", "/")}.svg`;

    const res = await fetch(url);
    if (!res.ok) return null;
    const svgText = await res.text();
    if (!svgText.includes("<svg")) return null;

    const encoded = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svgText)))}`;
    setSvgCache(iconifyIdOrUrl, encoded);
    return encoded;
  } catch {
    return null;
  }
}

/**
 * AI Skill Helper: Automatically resolves the best brand logo for a participant.
 * 1. Checks Curated Multi-Color Enterprise/Skit Brands.
 * 2. Checks 3,300+ Offline SimpleIcons Catalog.
 * 3. If not found locally, queries Iconify Web Vector API for full-color brand/emoji SVG
 *    and caches it as `avatarDataUrl`.
 */
export async function autoResolveParticipantBrand(participant: {
  name: string;
  avatarKey?: string;
  brandDomain?: string;
  avatarDataUrl?: string;
  color?: string;
}, allowWebLookup = false): Promise<{
  avatarKey: string;
  matched?: boolean;
  avatarDataUrl?: string;
  color?: string;
  badge?: string;
}> {
  if (participant.avatarDataUrl) {
    return {
      avatarKey: participant.avatarKey || participant.name.toLowerCase(),
      avatarDataUrl: participant.avatarDataUrl,
      matched: true,
      color: participant.color,
    };
  }

  const original = findOmniBrand(participant.brandDomain || participant.avatarKey, participant.name);
  if (original) return { avatarKey: original.domain, color: original.color, matched: true };

  // 1. Check Curated Multi-Color Brands
  const curatedKey = resolveCuratedBrandKey(participant.avatarKey, participant.name);
  if (curatedKey && CURATED_MULTI_COLOR_BRANDS[curatedKey]) {
    const info = CURATED_MULTI_COLOR_BRANDS[curatedKey];
    return {
      avatarKey: curatedKey,
      matched: true,
      color: `#${info.hex}`,
      badge: info.badge,
    };
  }

  // 2. Check 3,300+ Offline SimpleIcons Catalog (lazy-loaded on demand)
  await ensureBrandCatalogLoaded();
  const localBrand = resolveBrand(participant.avatarKey, participant.name);
  if (localBrand) {
    return {
      avatarKey: localBrand.slug,
      matched: true,
      color: `#${localBrand.hex}`,
    };
  }

  // Unknown fictional characters must not block chat creation on an unrelated icon search.
  // The icon picker still supports explicit web searches.
  if (!allowWebLookup) return { avatarKey: participant.avatarKey || participant.name.toLowerCase(), color: participant.color };

  // 3. If avatarKey is already an Iconify ID like 'logos:netflix-icon'
  if (participant.avatarKey && participant.avatarKey.includes(":")) {
    const dataUrl = await fetchWebSvgAsDataUrl(participant.avatarKey);
    if (dataUrl) {
      return {
        avatarKey: participant.avatarKey,
        avatarDataUrl: dataUrl,
        matched: true,
        color: participant.color,
      };
    }
  }

  // 4. Live Internet Vector Search via Iconify for any unknown brand/character
  const query = (participant.brandDomain || participant.avatarKey || participant.name)
    .replace(/\.(com|ng|org|io|ai|co|net)$/i, "")
    .trim();

  if (query.length >= 2 && query.toLowerCase() !== "you") {
    const webMatches = await searchWebVectorIcons(query, 6);
    const best = webMatches.find(item => [item.title, item.iconifyId.split(":")[1]].some(value => normalizeBrandKey(value || "") === normalizeBrandKey(query)));

    if (best) {
      const dataUrl = await fetchWebSvgAsDataUrl(best.iconifyId);
      if (dataUrl) {
        return {
          avatarKey: best.iconifyId,
          matched: true,
          avatarDataUrl: dataUrl,
          color: participant.color,
        };
      }
    }
  }

  return {
    avatarKey: participant.avatarKey || participant.name.toLowerCase(),
    color: participant.color,
  };
}
