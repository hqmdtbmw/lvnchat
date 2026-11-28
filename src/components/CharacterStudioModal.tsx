import { CommonsImages } from "./CommonsImages";
import React, { useState, useEffect } from "react";
import { Modal } from "./Modal";
import {
  X,
  Search,
  Globe,
  Sparkles,
  Upload,
  Mic,
  Volume2,
  Check,
  Loader2,
  Sliders,
} from "lucide-react";
import type {
  Participant,
  CharacterVoiceProfile,
  VoiceAccent,
  VoiceEmotion,
} from "../types/chat";
import {
  searchLocalBrands,
  searchWebVectorIcons,
  fetchWebSvgAsDataUrl,
  autoResolveParticipantBrand,
  ensureBrandCatalogLoaded,
  type BrandEntry,
  type WebSvgSearchResult,
} from "../core/brandRegistry";
import { BrandAvatar } from "../core/brandLogoEngine";
import {
  CURATED_VOICE_ACTORS,
  VOICE_ACCENT_META,
  VOICE_EMOTION_META,
  resolveCharacterVoiceProfile,
  registerCharacterVoiceProfile,
  fetchElevenLabsUserVoices,
  synthesizeCharacterVoiceNote,
  speakWithBrowserFallbackIfNeeded,
  type ElevenLabsRemoteVoice,
} from "../core/voiceEngine";

interface CharacterStudioModalProps {
  isOpen: boolean;
  initialTab?: "brand" | "voice";
  participant: Participant | null;
  storyTitle?: string;
  onClose: () => void;
  onSaveParticipant: (updated: Participant) => void;
  onToast: (msg: string) => void;
}

export function CharacterStudioModal({
  isOpen,
  initialTab = "brand",
  participant,
  storyTitle = "",
  onClose,
  onSaveParticipant,
  onToast,
}: CharacterStudioModalProps) {
  const [activeTab, setActiveTab] = useState<"brand" | "voice">(initialTab);
  const [query, setQuery] = useState("");
  const [localMatches, setLocalMatches] = useState<BrandEntry[]>([]);
  const [webMatches, setWebMatches] = useState<WebSvgSearchResult[]>([]);
  const [searchingWeb, setSearchingWeb] = useState(false);
  const [fetchingIconId, setFetchingIconId] = useState<string | null>(null);
  const [avatarFeedback, setAvatarFeedback] = useState("");
  const [autoResolving, setAutoResolving] = useState(false);

  // Voice tuning state
  const [voiceProfile, setVoiceProfile] = useState<CharacterVoiceProfile>(() =>
    participant
      ? resolveCharacterVoiceProfile(participant, storyTitle)
      : {
          accent: "nigerian-lagos",
          defaultEmotion: "normal",
          stability: 0.4,
          similarityBoost: 0.8,
          styleExaggeration: 0.75,
          speed: 1.0,
          pitchShift: 0,
        },
  );
  const [personality, setPersonality] = useState(participant?.personality || "");
  const [remoteVoices, setRemoteVoices] = useState<ElevenLabsRemoteVoice[]>([]);
  const [showPhotos, setShowPhotos] = useState(false);
  const [auditionText, setAuditionText] = useState("");
  const [isAuditioning, setIsAuditioning] = useState(false);

  useEffect(() => {
    if (isOpen && participant) {
      setActiveTab(initialTab);
      setQuery(participant.name === "You" ? "" : participant.name);
      setPersonality(participant.personality || "");
      const resolved = resolveCharacterVoiceProfile(participant, storyTitle);
      setVoiceProfile(resolved);
      setAuditionText(`Hi, this is ${participant.name}. Can you hear me clearly?`);
      void fetchElevenLabsUserVoices().then(setRemoteVoices);
    }
  }, [isOpen, participant, initialTab, storyTitle]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLocalMatches(searchLocalBrands(query, 36));
    void ensureBrandCatalogLoaded().then(() => {
      if (active) setLocalMatches(searchLocalBrands(query, 36));
    });

    if (!query.trim()) {
      setWebMatches([]);
      return () => {
        active = false;
      };
    }

    const timer = setTimeout(async () => {
      setSearchingWeb(true);
      const webRes = await searchWebVectorIcons(query, 24);
      if (active) {
        setWebMatches(webRes);
        setSearchingWeb(false);
      }
    }, 260);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, isOpen]);

  if (!isOpen || !participant) return null;

  const handleSelectLocalBrand = (b: BrandEntry) => {
    const hexColor = b.hex.startsWith("#") ? b.hex : `#${b.hex}`;
    onSaveParticipant({
      ...participant,
      avatarType: "procedural-logo",
      avatarKey: b.slug,
      avatarDataUrl: undefined,
      color: hexColor,
    });
    onToast(`Assigned ${b.title} vector logo to ${participant.name}!`);
    onClose();
  };

  const handleSelectWebSvg = async (item: WebSvgSearchResult) => {
    setFetchingIconId(item.iconifyId);
    const dataUrl = await fetchWebSvgAsDataUrl(item.iconifyId);
    setFetchingIconId(null);
    if (!dataUrl) {
      onToast("Could not download SVG from web. Try another icon.");
      return;
    }
    onSaveParticipant({
      ...participant,
      avatarType: "web-svg",
      avatarKey: item.iconifyId,
      avatarDataUrl: dataUrl,
    });
    onToast(`Fetched live vector SVG (${item.title}) for ${participant.name}!`);
    onClose();
  };

  const handleAutoDetectBrand = async () => {
    setAvatarFeedback("");
    setAutoResolving(true);
    const resolved = await autoResolveParticipantBrand({
      name: query.trim() || participant.name,
      avatarKey: query.trim() || participant.avatarKey,
      color: participant.color,
    }, true);
    setAutoResolving(false);
    if (!resolved.matched) {
      setAvatarFeedback("No matching brand found. Try a different name, upload a photo, or search Commons.");
      return;
    }
    onSaveParticipant({
      ...participant,
      avatarType: resolved.avatarDataUrl ? "web-svg" : "procedural-logo",
      avatarKey: resolved.avatarKey,
      avatarDataUrl: resolved.avatarDataUrl,
      color: resolved.color || participant.color,
      badge: resolved.badge || participant.badge,
    });
    onToast(`Updated avatar selection for ${participant.name}.`);
    onClose();
  };

  const handleCustomUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      onSaveParticipant({
        ...participant,
        avatarType: "custom-image",
        avatarDataUrl: String(reader.result),
      });
      onToast(`Uploaded an avatar for ${participant.name}!`);
      onClose();
    };
    reader.onerror = () => onToast("Could not open that image.");
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleAuditionVoice = async () => {
    if (isAuditioning) return;
    setIsAuditioning(true);
    try {
      const tempParticipant: Participant = {
        ...participant,
        voiceProfile,
      };
      const res = await synthesizeCharacterVoiceNote({
        text: auditionText || `Hello from ${participant.name}!`,
        participant: tempParticipant,
        emotion: voiceProfile.defaultEmotion,
        storyContextHint: storyTitle,
      });

      const audio = new Audio(res.audioDataUrl);
      audio.playbackRate =
        res.engineUsed === "procedural-synth" ? 1 : voiceProfile.speed || 1;
      void audio.play();
      if (res.engineUsed === "procedural-synth") {
        speakWithBrowserFallbackIfNeeded(
          auditionText,
          voiceProfile,
          voiceProfile.defaultEmotion,
        );
      }
      onToast(
        `Playing ${participant.name}'s voice (${VOICE_EMOTION_META[voiceProfile.defaultEmotion].label} · ${VOICE_ACCENT_META[voiceProfile.accent].label})`,
      );
    } catch (error) {
      onToast(error instanceof Error ? error.message : "Could not play voice preview.");
    } finally {
      setIsAuditioning(false);
    }
  };

  const handleSaveVoiceAndPersona = () => {
    registerCharacterVoiceProfile(participant.name, voiceProfile);
    if (participant.avatarKey) {
      registerCharacterVoiceProfile(participant.avatarKey, voiceProfile);
    }
    onSaveParticipant({
      ...participant,
      personality,
      voiceProfile,
    });
    onToast(
      `Registered ${participant.name}'s voice (${VOICE_ACCENT_META[voiceProfile.accent].label} · ${VOICE_EMOTION_META[voiceProfile.defaultEmotion].label})!`,
    );
    onClose();
  };

  return (
    <Modal className="wide-dialog" onClose={onClose} label={`Configure ${participant.name}`}>
      <div className="dialog-content">
        <button
          aria-label="Close dialog"
          onClick={onClose}
          className="dialog-close"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="flex items-center gap-3.5 mb-5">
          <BrandAvatar participant={participant} size="lg" />
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span>{participant.name}</span>
              <span
                className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white"
                style={{ backgroundColor: participant.color }}
              >
                {participant.badge || participant.name.slice(0, 2).toUpperCase()}
              </span>
            </h3>
            <p className="text-xs text-slate-500">
              Cast settings
            </p>
          </div>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-[var(--surface-radius)] mb-5">
          <button
            type="button"
            onClick={() => setActiveTab("brand")}
            className={`flex items-center justify-center gap-2 py-2.5 rounded-[var(--detail-radius)] text-xs font-bold transition-all cursor-pointer ${
              activeTab === "brand"
                ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <Globe className="w-4 h-4 text-[#008069]" />
            <span>Avatar</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("voice")}
            className={`flex items-center justify-center gap-2 py-2.5 rounded-[var(--detail-radius)] text-xs font-bold transition-all cursor-pointer ${
              activeTab === "voice"
                ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <Mic className="w-4 h-4 text-[#008069]" />
            <span>Voice</span>
          </button>
        </div>

        {activeTab === "brand" ? (
          <div className="space-y-4">
            {/* Search & Action Bar */}
            <div className="flex flex-wrap gap-2">
              <div className="relative flex-1 min-w-[150px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search brands, icons or photos"
                  className="w-full pl-9 pr-3 py-2.5 rounded-[var(--detail-radius)] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#008069]"
                />
              </div>
              <button
                type="button"
                onClick={handleAutoDetectBrand}
                disabled={autoResolving}
                className="px-3.5 py-2.5 rounded-[var(--detail-radius)] bg-[#008069] hover:bg-[#006e5a] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                {autoResolving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>Match name</span>
              </button>
              <label className="avatar-upload secondary-button">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload photo</span>
                <input
                  type="file"
                  accept="image/*,.svg"
                  onChange={handleCustomUpload}
                  aria-label="Upload avatar image"
                />
              </label>
            </div>

            <button type="button" className="secondary-button" aria-expanded={showPhotos} onClick={() => setShowPhotos(!showPhotos)}>Search photos on Commons</button>
            {avatarFeedback && <p className="generation-error" role="status">{avatarFeedback}</p>}
            {showPhotos && <CommonsImages query={query} onChoose={url => { onSaveParticipant({ ...participant, avatarDataUrl: url, avatarType: "custom-image" }); onClose(); }} />}
            {/* 1. Built-In Curated & 3,300+ Offline SimpleIcons */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Brand catalog ({localMatches.length} matches)
                </span>
                <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                  
                </span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-48 overflow-y-auto p-1">
                {localMatches.map((b) => (
                  <button
                    key={b.slug}
                    type="button"
                    onClick={() => handleSelectLocalBrand(b)}
                    className="flex items-center gap-2 p-2 rounded-[var(--detail-radius)] border border-slate-200/80 dark:border-slate-800 hover:border-[#008069] hover:bg-[#008069]/5 text-left transition-all cursor-pointer"
                  >
                    <BrandAvatar
                      participant={{
                        name: b.title,
                        avatarKey: b.slug,
                        color: b.hex.startsWith("#") ? b.hex : `#${b.hex}`,
                      }}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {b.title}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {b.category}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Live Internet SVG Search (200,000+ Vector Logos via Iconify) */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-[#008069]" />
                  <span>
                    Online icons
                  </span>
                </span>
                {searchingWeb && (
                  <span className="text-[11px] text-slate-400 flex items-center gap-1">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    Searching web...
                  </span>
                )}
              </div>

              {webMatches.length > 0 ? (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-52 overflow-y-auto p-1">
                  {webMatches.map((item) => (
                    <button
                      key={item.iconifyId}
                      type="button"
                      disabled={fetchingIconId === item.iconifyId}
                      onClick={() => handleSelectWebSvg(item)}
                      className="flex items-center gap-2 p-2 rounded-[var(--detail-radius)] border border-slate-200/80 dark:border-slate-800 hover:border-[#008069] hover:bg-[#008069]/5 text-left transition-all cursor-pointer"
                    >
                      <span className="w-7 h-7 rounded-full bg-white border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden p-1">
                        {fetchingIconId === item.iconifyId ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#008069]" />
                        ) : (
                          <img
                            src={item.previewUrl}
                            alt={item.title}
                            className="w-full h-full object-contain"
                          />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {item.title}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {item.prefix}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="p-4 rounded-[var(--surface-radius)] bg-slate-50 dark:bg-slate-800/50 text-center text-xs text-slate-500">
                  Type any company, football club, university, tool, or emoji
                  name above to browse 200,000+ live internet vector SVGs.
                </div>
              )}
            </div>
          </div>
        ) : (
          /* ================================================================
             VOICE, ACCENT & EMOTION REGISTRY TAB
             ================================================================ */
          <div className="space-y-4">
            {/* Character Personality / Continuity Note */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Character Personality & Continuity Persona
              </label>
              <input
                type="text"
                value={personality}
                onChange={(e) => setPersonality(e.target.value)}
                placeholder="e.g. Wicked Lagos landlord who charges ₦45,000 for breathing oxygen..."
                className="w-full px-3.5 py-2 rounded-[var(--detail-radius)] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100"
              />
            </div>

            {/* 1. Voice Actor Preset / ElevenLabs Voice Selection */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Voice Actor & ElevenLabs Voice ID
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto p-0.5">
                {CURATED_VOICE_ACTORS.map((actor) => {
                  const isSel = voiceProfile.elevenLabsVoiceId === actor.id;
                  return (
                    <button
                      key={actor.id}
                      type="button"
                      onClick={() =>
                        setVoiceProfile((prev) => ({
                          ...prev,
                          elevenLabsVoiceId: actor.id,
                          elevenLabsVoiceName: actor.name,
                          geminiVoiceName: actor.geminiVoice,
                          accent: actor.accent,
                          defaultEmotion:
                            actor.defaultProfile.defaultEmotion ||
                            prev.defaultEmotion,
                          stability:
                            actor.defaultProfile.stability ?? prev.stability,
                          styleExaggeration:
                            actor.defaultProfile.styleExaggeration ??
                            prev.styleExaggeration,
                          speed: actor.defaultProfile.speed ?? prev.speed,
                          pitchShift:
                            actor.defaultProfile.pitchShift ?? prev.pitchShift,
                        }))
                      }
                      className={`p-2.5 rounded-[var(--detail-radius)] border text-left transition-all cursor-pointer ${
                        isSel
                          ? "border-[#008069] bg-[#008069]/10 ring-1 ring-[#008069]"
                          : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                          {actor.name}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                          {VOICE_ACCENT_META[actor.accent].flag}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 mt-0.5 line-clamp-1">
                        {actor.description}
                      </p>
                    </button>
                  );
                })}
                {remoteVoices.map((rv) => {
                  const isSel = voiceProfile.elevenLabsVoiceId === rv.voice_id;
                  return (
                    <button
                      key={rv.voice_id}
                      type="button"
                      onClick={() =>
                        setVoiceProfile((prev) => ({
                          ...prev,
                          elevenLabsVoiceId: rv.voice_id,
                          elevenLabsVoiceName: rv.name,
                        }))
                      }
                      className={`p-2.5 rounded-[var(--detail-radius)] border text-left transition-all cursor-pointer ${
                        isSel
                          ? "border-[#008069] bg-[#008069]/10 ring-1 ring-[#008069]"
                          : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
                      }`}
                    >
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                        {rv.name} (My ElevenLabs)
                      </div>
                      <p className="text-[10px] text-slate-500">
                        {rv.category || "Custom ElevenLabs Voice"}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Accent & Default Emotion Selectors */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Cultural Accent & Cadence
                </label>
                <div className="grid grid-cols-1 gap-1.5 max-h-36 overflow-y-auto pr-1">
                  {(
                    Object.entries(VOICE_ACCENT_META) as Array<
                      [VoiceAccent, (typeof VOICE_ACCENT_META)[VoiceAccent]]
                    >
                  ).map(([accKey, meta]) => (
                    <button
                      key={accKey}
                      type="button"
                      onClick={() =>
                        setVoiceProfile((prev) => ({ ...prev, accent: accKey }))
                      }
                      className={`flex items-center justify-between px-3 py-1.5 rounded-[var(--detail-radius)] border text-xs font-semibold cursor-pointer ${
                        voiceProfile.accent === accKey
                          ? "border-[#008069] bg-[#008069]/10 text-[#008069]"
                          : "border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                      }`}
                    >
                      <span>
                        {meta.flag} {meta.label}
                      </span>
                      {voiceProfile.accent === accKey && (
                        <Check className="w-3.5 h-3.5" />
                      )}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Default Emotional Delivery
                </label>
                <div className="grid grid-cols-1 gap-1.5 max-h-36 overflow-y-auto pr-1">
                  {(
                    Object.entries(VOICE_EMOTION_META) as Array<
                      [VoiceEmotion, (typeof VOICE_EMOTION_META)[VoiceEmotion]]
                    >
                  ).map(([emoKey, meta]) => (
                    <button
                      key={emoKey}
                      type="button"
                      onClick={() =>
                        setVoiceProfile((prev) => ({
                          ...prev,
                          defaultEmotion: emoKey,
                          stability: meta.stability,
                          styleExaggeration: meta.style,
                        }))
                      }
                      className={`flex items-center justify-between px-3 py-1.5 rounded-[var(--detail-radius)] border text-xs font-semibold cursor-pointer ${
                        voiceProfile.defaultEmotion === emoKey
                          ? "border-[#008069] bg-[#008069]/10 text-[#008069]"
                          : "border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                      }`}
                    >
                      <span>
                        {meta.emoji} {meta.label}
                      </span>
                      {voiceProfile.defaultEmotion === emoKey && (
                        <Check className="w-3.5 h-3.5" />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 3. Fine-Tuning Sliders */}
            <div className="p-3.5 rounded-[var(--surface-radius)] bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 space-y-3">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <Sliders className="w-3.5 h-3.5 text-[#008069]" />
                <span>Vocal Prosody Fine-Tuning</span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <div className="flex justify-between font-semibold text-slate-700 dark:text-slate-300">
                    <span>Emotional Wildness</span>
                    <span>
                      {Math.round((1 - voiceProfile.stability) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0.1"
                    max="0.9"
                    step="0.05"
                    value={Number((1 - voiceProfile.stability).toFixed(2))}
                    onChange={(e) =>
                      setVoiceProfile((prev) => ({
                        ...prev,
                        stability: Number((1 - +e.target.value).toFixed(2)),
                      }))
                    }
                    className="w-full accent-[#008069]"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex justify-between font-semibold text-slate-700 dark:text-slate-300">
                    <span>Sarcasm & Drama Style</span>
                    <span>
                      {Math.round(voiceProfile.styleExaggeration * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0.2"
                    max="1.0"
                    step="0.05"
                    value={voiceProfile.styleExaggeration}
                    onChange={(e) =>
                      setVoiceProfile((prev) => ({
                        ...prev,
                        styleExaggeration: +e.target.value,
                      }))
                    }
                    className="w-full accent-[#008069]"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex justify-between font-semibold text-slate-700 dark:text-slate-300">
                    <span>Speaking Speed</span>
                    <span>{voiceProfile.speed}×</span>
                  </div>
                  <input
                    type="range"
                    min="0.75"
                    max="1.35"
                    step="0.05"
                    value={voiceProfile.speed}
                    onChange={(e) =>
                      setVoiceProfile((prev) => ({
                        ...prev,
                        speed: +e.target.value,
                      }))
                    }
                    className="w-full accent-[#008069]"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex justify-between font-semibold text-slate-700 dark:text-slate-300">
                    <span>Pitch Shift</span>
                    <span>
                      {voiceProfile.pitchShift > 0
                        ? `+${voiceProfile.pitchShift}`
                        : voiceProfile.pitchShift}{" "}
                      st
                    </span>
                  </div>
                  <input
                    type="range"
                    min="-5"
                    max="5"
                    step="1"
                    value={voiceProfile.pitchShift}
                    onChange={(e) =>
                      setVoiceProfile((prev) => ({
                        ...prev,
                        pitchShift: +e.target.value,
                      }))
                    }
                    className="w-full accent-[#008069]"
                  />
                </label>
              </div>
            </div>

            {/* 4. Live Voice Audition Box */}
            <div className="flex gap-2">
              <input
                type="text"
                value={auditionText}
                onChange={(e) => setAuditionText(e.target.value)}
                placeholder="Type a test phrase to audition this character's voice..."
                className="flex-1 px-3 py-2 rounded-[var(--detail-radius)] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={handleAuditionVoice}
                disabled={isAuditioning}
                className="px-3.5 py-2 rounded-[var(--detail-radius)] bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                {isAuditioning ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
                <span>Test Voice</span>
              </button>
            </div>

            {/* Save & Register CTA */}
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2.5 px-4 rounded-[var(--detail-radius)] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveVoiceAndPersona}
                className="flex-1 py-2.5 px-4 rounded-[var(--detail-radius)] bg-[#008069] hover:bg-[#006e5a] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>Register Character Voice & Persona</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
