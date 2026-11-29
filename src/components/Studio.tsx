import { reviseScript } from "../core/reviseScript";
import { Modal, WorkspaceDialog } from "./Modal";
import { PreviewFrame } from "./PreviewFrame";
import { CharacterStudioModal } from "./CharacterStudioModal";
import { CharacterVaultPanel } from "./studio/CharacterVaultPanel";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ScriptNavigator } from "./ScriptNavigator";
import { SceneTools, type SceneTool } from "./SceneTools";
import { SceneRehearsal } from "./SceneRehearsal";
import type { SceneRange } from "../core/rehearsal";
import { applySceneRewrite } from "../core/sceneEditing";
import {
  Plus,
  ClipboardCheck,
  Clapperboard,
  Forward,
  Search,
  Settings2,
  Download,
  Upload,
  MessageSquare,
  Users,
  SlidersHorizontal,
  Play,
  Pause,
  RotateCcw,
  Repeat2,
  Volume2,
  VolumeX,
  Smartphone,
  Monitor,
  Trash2,
  ChevronUp,
  ChevronDown,
  X,
  FolderOpen,
  Undo2,
  Redo2,
  Loader2,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  LayoutGrid,
  Pencil,
  Eye,
  Copy,
  Check,
  FileText,
  Wand2,
  Mic,
  Globe,
  Sparkles,
  Image as ImageIcon,
} from "lucide-react";
import type {
  ChatSession,
  ChatMessage,
  Participant,
  VoiceEmotion,
  PlatformSkinType,
  EndingType,
  SoundEffectType,
} from "../types/chat";
import {
  exportChatToJson,
  importChatFromJsonFile,
} from "../core/storageService";
import { BrandAvatar } from "../core/brandLogoEngine";
import { autoResolveParticipantBrand } from "../core/brandRegistry";
import {
  computeEmotionWaveform,
  resolveCharacterVoiceProfile,
  speakWithBrowserFallbackIfNeeded,
  synthesizeCharacterVoiceNote,
  VOICE_EMOTION_META,
} from "../core/voiceEngine";
import { playSoundEffect, SOUND_EFFECT_META } from "../core/audioEngine";
import { buildContinuityMemoryFromChain, punchUpMessage, type StoryDirection } from "../core/geminiService";
import { VIRAL_PREMISE_TEMPLATES } from "../presets/viralTemplates";
import { Select } from "./Select";
import { StoryLengthControl, StoryPartsRibbon } from "./StoryPartsRibbon";
import type { PartOptions } from "../core/storyParts";
import { maxPatternScale, minPatternScale, wallpaperPatternStyle, wallpaperSettings } from "../core/wallpaper";

type Props = {
  session: ChatSession;
  sessions: ChatSession[];
  onDemo: () => Promise<boolean>;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onUpdate: (s: ChatSession, keepPlayback?: boolean) => void;
  onImport: (s: ChatSession) => void;
  onGenerate: (
    prompt: string,
    genre: string,
    messageCount: number,
    chatType: "auto" | "direct" | "group",
    includeVoiceNotes?: boolean,
    direction?: StoryDirection,
    plannedParts?: number,
  ) => Promise<boolean>;
  onSequel: (directorNote?: string | PartOptions) => Promise<boolean>;
  onInject: (name: string) => void;
  onReturnToOriginal: (id: string, start: number) => void;
  onRepair: (chat: ChatSession, index: number, text: string) => Promise<void>;
  onPartOrder: (ids: string[]) => Promise<void>;
  onExportParts: () => void;
  onDraftThread: () => Promise<void>;
  onTakeOver: () => void;
  generating: boolean;
  generationError?: string;
  sequelGenerating: boolean;
  onExport: () => void;
  onEpisodes: () => void;
  onForward: (message: ChatMessage) => void;
  onImage: (message?: ChatMessage) => void;
  onSettings: () => void;
  onToast: (s: string) => void;
  viewMode: "mobile" | "desktop";
  setViewMode: (v: "mobile" | "desktop") => void;
  darkMode: boolean;
  setDarkMode: (v: boolean) => void;
  playing: boolean;
  onPlay: () => void;
  onRestart: () => void;
  loop: SceneRange | null;
  onLoop: (range: SceneRange) => void;
  onStopLoop: () => void;
  visibleCount: number;
  onSeek: (n: number) => void;
  onPlayFrom: (n: number) => void;
  onBranch: (messageId: string) => void;
  speed: number;
  setSpeed: (n: number) => void;
  sound: boolean;
  setSound: (v: boolean) => void;
  liveReplies: boolean;
  setLiveReplies: (v: boolean) => void;
  preview: (commit: (messages: ChatMessage[]) => void, openWallpaper: () => void) => ReactNode;
};

type EditHistory = {
  current: ChatSession;
  past: ChatSession[];
  future: ChatSession[];
};

export function Studio(p: Props) {
  const [tab, setTab] = useState<"script" | "characters" | "appearance">(
    "script",
  );
  const [library, setLibrary] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileView, setMobileView] = useState<"edit" | "preview">("edit");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("recent");
  const [prompt, setPrompt] = useState("");
  const [genre, setGenre] = useState("comedy");
  const [length, setLength] = useState(24);
  const [plannedParts, setPlannedParts] = useState(1);
  const [createMode, setCreateMode] = useState<"generate" | "blank">("generate");
  const [tone, setTone] = useState<NonNullable<StoryDirection["tone"]>>("natural");
  const [storyPlatform, setStoryPlatform] = useState<"auto" | PlatformSkinType>("auto");
  const [createStep, setCreateStep] = useState<1 | 2 | 3>(1);
  const [creatingBlank, setCreatingBlank] = useState(false);
  const creatingStory = p.generating || creatingBlank;
  const [chatType, setChatType] = useState<"auto" | "direct" | "group">("auto");
  const [includeVoiceNotes, setIncludeVoiceNotes] = useState(false);
  const [blankTitle, setBlankTitle] = useState("");
  const [blankCast, setBlankCast] = useState("You, Alex");
  const blankNames = blankCast.split(",").map(value => value.trim()).filter(Boolean);
  const uniqueBlankNames = new Set(blankNames.map(value => value.toLocaleLowerCase())).size === blankNames.length;
  const blankCastValid = uniqueBlankNames && blankNames.length <= 8
    && (chatType === "direct" ? blankNames.length === 2 : blankNames.length >= (chatType === "group" ? 3 : 2));
  const [name, setName] = useState("");
  const [addingChar, setAddingChar] = useState(false);
  const [autoMatchingCast, setAutoMatchingCast] = useState(false);
  const [history, setHistory] = useState<EditHistory | null>(null);
  const [navigatorStoryId, setNavigatorStoryId] = useState<string | null>(null);
  const messageFields = useRef(new Map<string, HTMLTextAreaElement>());
  const pendingFocus = useRef<{ storyId: string; messageId: string } | null>(null);
  const editGroup = useRef<string | null>(null);
  const wallpaperDialog = useRef<HTMLDialogElement>(null);
  const profileDialog = useRef<HTMLDialogElement>(null);
  const [workspaceName, setWorkspaceName] = useState(() => localStorage.getItem("lvnchat_workspace_name") || "Your workspace");
  const importDialog = useRef<HTMLDialogElement>(null);
  const [rehearsal, setRehearsal] = useState<{ storyId: string; line?: number; range?: { start: number; end: number } } | null>(null);
  const [sceneTool, setSceneTool] = useState<{ storyId: string; tool: SceneTool; line?: number } | null>(null);
  const [openMenu, setOpenMenu] = useState<"project" | "script" | null>(null);
  const [workspaceContext, setWorkspaceContext] = useState<"transcript" | "cast" | "workspace" | "preview" | null>(null);
  const [optionsId, setOptionsId] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const deleteDialog = useRef<HTMLDialogElement>(null);

  // Character Studio Modal (Brand SVG Vault + Voice & Accent Registry)
  const [studioParticipantId, setStudioParticipantId] = useState<string | null>(
    null,
  );
  const [studioModalTab, setStudioModalTab] = useState<"brand" | "voice">(
    "brand",
  );

  // Voice Note Synthesis State
  const [synthesizingMsgId, setSynthesizingMsgId] = useState<string | null>(
    null,
  );
  const [punchingMsgId, setPunchingMsgId] = useState<string | null>(null);

  // Continuity Memory & Sequel Director Input
  const [sequelDirectorNote, setSequelDirectorNote] = useState("");
  const [newCanonFact, setNewCanonFact] = useState("");

  const s = p.session;
  const wall = wallpaperSettings(s, p.darkMode, p.viewMode);
  const continuity = buildContinuityMemoryFromChain(s, p.sessions);

  const latestSession = useRef(s);
  const focusMessage = (id: string) => {
    const field = messageFields.current.get(id);
    field?.focus({ preventScroll: true });
    field?.closest(".message-card")?.scrollIntoView({ block: "nearest" });
  };

  useLayoutEffect(() => {
    latestSession.current = s;
    const target = pendingFocus.current;
    if (target?.storyId === s.id) focusMessage(target.messageId);
    pendingFocus.current = null;
  }, [s]);

  const showRehearsal = (line?: number, range?: { start: number; end: number }) => {
    setRehearsal({ storyId: s.id, line, range });
    setMobileView("preview");
  };
  const rehearsalOpen = rehearsal?.storyId === s.id;

  const activeHistory = history?.current === s ? history : null;
  const update = (next: ChatSession, group?: string, keepPlayback = false) => {
    if (latestSession.current !== s) {
      p.onToast("The story changed before this edit finished. Try again.");
      return;
    }
    const current = { ...next, messages: next.messages === s.messages ? s.messages : reviseScript(s.messages, next.messages), updatedAt: Date.now() };
    const past = activeHistory?.past ?? [];
    setHistory({
      current,
      past: activeHistory && group && editGroup.current === group
        ? past
        : [...past.slice(-49), s],
      future: [],
    });
    editGroup.current = group ?? null;
    p.onUpdate(current, keepPlayback);
  };

  const restoreEdit = (direction: "undo" | "redo") => {
    if (!activeHistory) return;
    const { past, future } = activeHistory;
    const target = (direction === "undo" ? past : future).at(-1);
    if (!target) return;
    const current = { ...target, updatedAt: Date.now() };
    editGroup.current = null;
    setHistory({
      current,
      past: direction === "undo" ? past.slice(0, -1) : [...past, s],
      future: direction === "undo" ? [...future, s] : future.slice(0, -1),
    });
    p.onUpdate(current);
  };

  const handlePunchUp = async (msg: ChatMessage) => {
    if (punchingMsgId) return;
    setPunchingMsgId(msg.id);
    try {
      const rewritten = await punchUpMessage(s, msg.id, "funnier");
      edit(msg.id, {
        text: rewritten,
        ...(msg.mediaType === "voice-note"
          ? { voiceTranscript: rewritten, voiceAudioUrl: undefined }
          : {}),
      });
      p.onToast("Punched up line with AI!");
    } catch (error) {
      p.onToast(
        error instanceof Error
          ? error.message
          : "Could not punch up this line.",
      );
    } finally {
      setPunchingMsgId(null);
    }
  };

  const edit = (id: string, patch: Partial<ChatMessage>, group?: string) =>
    update({
      ...s,
      messages: s.messages.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    }, group);

  const choose = (id: string) => {
    setDrawer(false);
    p.onSelect(id);
    setLibrary(false);
    setHistory(null);
    setMobileView("edit");
  };

  const people = s.participants.map((person) => ({
    value: person.id,
    label: person.name,
  }));

  const addMessage = (asVoiceNote = false, asSystem = false, index = s.messages.length) => {
    const person =
      s.participants.find((x) => x.id === s.povParticipantId) ||
      s.participants[0];
    if (!person) return;
    const id = crypto.randomUUID();
    const time = s.messages[index - 1]?.time || s.messages[index]?.time || "12:00";
    const emotion = person.voiceProfile?.defaultEmotion || "shouting";
    const message: ChatMessage = asSystem
      ? {
          id,
          type: "system",
          senderId: "sys",
          senderName: "System",
          text: `${person.name} joined the group`,
          time,
          isMe: false,
        }
      : {
          id,
          type: "chat",
          senderId: person.id,
          senderName: person.name,
          text: "",
          time,
          isMe: person.id === s.povParticipantId,
          color: person.color,
          badge: person.badge,
          mediaType: asVoiceNote ? "voice-note" : undefined,
          voiceEmotion: asVoiceNote ? emotion : undefined,
          voiceDurationSec: asVoiceNote ? 7 : undefined,
          voiceWaveform: asVoiceNote ? computeEmotionWaveform("", emotion, 28) : undefined,
        };
    pendingFocus.current = { storyId: s.id, messageId: id };
    update({
      ...s,
      messages: [...s.messages.slice(0, index), message, ...s.messages.slice(index)],
    });
  };

  // Global Studio Keyboard Shortcuts (Cmd/Ctrl+F, Cmd/Ctrl+E, Cmd/Ctrl+Z/Shift+Z, Space)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const inDialog = target?.closest("dialog[open]");
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "f") {
        if (inDialog && navigatorStoryId !== s.id) return;
        event.preventDefault();
        setLibrary(false);
        setMobileView("edit");
        setTab("script");
        setNavigatorStoryId((prev) => (prev === s.id ? null : s.id));
        return;
      }
      if (inDialog || event.defaultPrevented) return;
      if (event.key === "Enter" && event.shiftKey && (event.metaKey || event.ctrlKey)) {
        if (event.repeat || document.querySelector(".recording-view")) return;
        event.preventDefault();
        setLibrary(false);
        setMobileView("edit");
        setTab("script");
        addMessage();
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "e") {
        event.preventDefault();
        p.onExport();
        return;
      }
      if (!isTyping && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        restoreEdit(event.shiftKey ? "redo" : "undo");
        return;
      }
      if (!isTyping && !target?.closest("button, summary, a") && event.code === "Space") {
        event.preventDefault();
        p.onPlay();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const [creatingVoices, setCreatingVoices] = useState(false);
  const currentScript = useRef(s);
  useLayoutEffect(() => { currentScript.current = s; }, [s]);

  const createVoiceNotes = async () => {
    const candidates = s.messages
      .filter(message => message.type === "chat" && message.text.trim() &&
        (!message.mediaType || (message.mediaType === "voice-note" && !message.voiceAudioUrl)))
      .sort((a, b) => Number(b.mediaType === "voice-note") - Number(a.mediaType === "voice-note") ||
        b.text.length - a.text.length)
      .slice(0, 2);
    if (!candidates.length) { p.onToast("Add a line of dialogue to generate audio."); return; }
    setCreatingVoices(true);
    const completed = new Map<string, Partial<ChatMessage>>();
    let failure = "";
    try {
      for (const line of candidates) {
        if (currentScript.current.id !== s.id) break;
        const person = s.participants.find(member => member.id === line.senderId);
        if (!person) continue;
        const clip = await synthesizeCharacterVoiceNote({
          participant: person, text: line.text, emotion: line.voiceEmotion, storyContextHint: s.title,
        });
        completed.set(line.id, { mediaType: "voice-note", voiceAudioUrl: clip.audioDataUrl,
          voiceTranscript: clip.transcript, voiceEmotion: clip.emotion,
          voiceWaveform: clip.waveform, voiceDurationSec: clip.durationSec });
      }
    } catch (error) {
      failure = error instanceof Error ? error.message : "Voice synthesis failed.";
    } finally {
      setCreatingVoices(false);
    }
    const latest = currentScript.current;
    if (latest.id !== s.id) return;
    let saved = 0;
    const messages = latest.messages.map(line => {
      const audio = completed.get(line.id);
      const original = candidates.find(candidate => candidate.id === line.id);
      if (!audio || !original || line.text !== original.text || line.senderId !== original.senderId ||
          line.voiceEmotion !== original.voiceEmotion || line.mediaType !== original.mediaType ||
          line.voiceAudioUrl !== original.voiceAudioUrl) return line;
      saved++;
      return { ...line, ...audio };
    });
    if (saved) update({ ...latest, messages });
    p.onToast([saved ? `Created ${saved} voice note${saved === 1 ? "" : "s"}.` : "", failure].filter(Boolean).join(" ") || "The selected lines changed. Generate audio again.");
  };

  const handleSynthesizeSingleMessageVn = async (m: ChatMessage) => {
    const sender =
      s.participants.find((person) => person.id === m.senderId) ||
      s.participants[0];
    if (!sender) return;
    setSynthesizingMsgId(m.id);
    try {
      const emotion =
        m.voiceEmotion || sender.voiceProfile?.defaultEmotion || "normal";
      const res = await synthesizeCharacterVoiceNote({
        text: m.text.trim() || m.voiceTranscript || "",
        participant: sender,
        emotion,
        storyContextHint: s.title,
      });
      edit(m.id, {
        mediaType: "voice-note",
        voiceAudioUrl: res.audioDataUrl,
        voiceDurationSec: res.durationSec,
        voiceWaveform: res.waveform,
        voiceEmotion: res.emotion,
        voiceTranscript: res.transcript,
      });
      const audio = new Audio(res.audioDataUrl);
      void audio.play();
      if (res.engineUsed === "procedural-synth") {
        const profile = resolveCharacterVoiceProfile(sender, s.title);
        speakWithBrowserFallbackIfNeeded(res.transcript, profile, res.emotion);
      }
      p.onToast(
        `Synthesized ${sender.name}'s voice note (${VOICE_EMOTION_META[res.emotion].label})!`,
      );
    } catch (error) {
      p.onToast(error instanceof Error ? error.message : "Could not synthesize voice note.");
    } finally {
      setSynthesizingMsgId(null);
    }
  };

  const handleAutoMatchAllCastLogosAndVoices = async () => {
    setAutoMatchingCast(true);
    try {
      const upgradedParticipants = await Promise.all(
        s.participants.map(async (person) => {
          const brandResolved = await autoResolveParticipantBrand({
            name: person.name,
            avatarKey: person.avatarKey,
            brandDomain: person.brandDomain,
            avatarDataUrl: person.avatarDataUrl,
            color: person.color,
          }, true);
          const voiceProfile = resolveCharacterVoiceProfile(
            {
              name: person.name,
              personality: person.personality,
              avatarKey: brandResolved.avatarKey,
              voiceProfile: person.voiceProfile,
            },
            s.title,
          );
          return {
            ...person,
            avatarType: brandResolved.avatarDataUrl
              ? ("web-svg" as const)
              : person.avatarType,
            avatarKey: brandResolved.avatarKey,
            avatarDataUrl: brandResolved.avatarDataUrl || person.avatarDataUrl,
            color: brandResolved.color || person.color,
            badge: brandResolved.badge || person.badge,
            voiceProfile,
          };
        }),
      );
      update({
        ...s,
        participants: upgradedParticipants,
      });
      p.onToast(
        `AI matched brand logos & voice profiles for all ${upgradedParticipants.length} characters!`,
      );
    } finally {
      setAutoMatchingCast(false);
    }
  };

  const move = (i: number, by: number) => {
    const messages = [...s.messages];
    [messages[i], messages[i + by]] = [messages[i + by], messages[i]];
    update({ ...s, messages });
  };

  const blank = async () => {
    const id = crypto.randomUUID(),
      now = Date.now();
    const castNames = blankNames;
    const palette = [
      "#16856b",
      "#7864b5",
      "#e65100",
      "#2563eb",
      "#dc2626",
      "#0891b2",
    ];
    const resolvedCast: Participant[] = await Promise.all(
      castNames.map(async (cName, idx) => {
        const brand = await autoResolveParticipantBrand({
          name: cName,
          avatarKey: cName.toLowerCase(),
          color: palette[idx % palette.length],
        });
        return {
          id: idx === 0 ? "me" : `char-${idx}`,
          name: cName,
          badge: (brand.badge || cName.slice(0, 2)).toUpperCase(),
          color: brand.color || palette[idx % palette.length],
          avatarType: brand.avatarDataUrl ? "web-svg" : "procedural-logo",
          avatarKey: brand.avatarKey,
          avatarDataUrl: brand.avatarDataUrl,
          voiceProfile: resolveCharacterVoiceProfile(
            { name: cName, avatarKey: brand.avatarKey },
            blankTitle,
          ),
        };
      }),
    );

    const isGroupChat =
      chatType === "group" || (chatType !== "direct" && resolvedCast.length > 2);

    p.onImport({
      id,
      title:
        blankTitle.trim() ||
        (isGroupChat
          ? `${resolvedCast.map((c) => c.name).join(", ")}`
          : resolvedCast[1]?.name || "Untitled story"),
      subtitle: isGroupChat
        ? resolvedCast.map((c) => c.name).join(", ")
        : "online",
      platform: storyPlatform === "auto" ? "whatsapp" : storyPlatform,
      isGroup: isGroupChat,
      povParticipantId: resolvedCast[0].id,
      participants: resolvedCast,
      messages: [],
      endingType: "none",
      partNumber: 1,
      createdAt: now,
      updatedAt: now,
    });
    dialog.current?.close();
    setLibrary(false);
    setTab("script");
    setMobileView("edit");
    setHistory(null);
    setBlankTitle("");
  };

  const duplicate = () => {
    const copy = {
      ...s,
      id: crypto.randomUUID(),
      title: `${s.title} (copy)`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    p.onImport(copy);
    setHistory(null);
    p.onToast("Story duplicated.");
  };

  const projects = [...p.sessions]
    .filter((x) =>
      `${x.title} ${x.participants.map((c) => c.name).join(" ")}`
        .toLowerCase()
        .includes(search.toLowerCase()),
    )
    .sort((a, b) =>
      sort === "name"
        ? a.title.localeCompare(b.title)
        : b.updatedAt - a.updatedAt,
    );



  // Preserve all emojis and symbols in story titles!
  const cleanTitle = (value: string) => value.trim();

  const changeCreateStep = (step: 1 | 2 | 3) => {
    setCreateStep(step);
    requestAnimationFrame(() => {
      const sheet = dialog.current;
      sheet?.querySelector(".wizard-body")?.scrollTo(0, 0);
      sheet?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
    });
  };

  const openCreate = () => {
    setPrompt("");
    setBlankTitle("");
    setCreateStep(1);
    setStoryPlatform("auto");
    setTone("natural");
    dialog.current?.showModal();
  };

  const studioParticipant =
    s.participants.find((person) => person.id === studioParticipantId) || null;

  // Find related parts in this series (Parent or Sequels)
  const relatedSeriesParts = p.sessions.filter(
    (item) =>
      item.id !== s.id &&
      (item.id === s.parentChatId ||
        item.parentChatId === s.id ||
        (s.parentChatId && item.parentChatId === s.parentChatId)),
  );

  return (
    <div
      onContextMenu={event => {
        event.preventDefault();
        const target = event.target as HTMLElement;
        if (target.closest("dialog")) return;
        const messageId = target.closest<HTMLElement>(".message-card")?.dataset.messageId;
        if (messageId) {
          setOptionsId(messageId);
          return;
        }
        setWorkspaceContext(target.closest(".script-panel")
          ? tab === "characters" ? "cast" : "transcript"
          : target.closest(".preview-panel") ? "preview" : "workspace");
      }}
      className={`studio ${collapsed ? "rail-collapsed" : ""} ${library ? "show-library" : ""} ${drawer ? "drawer-open" : ""} mobile-${mobileView}`}
    >
      {workspaceContext && (
        <Modal label="Workspace actions" className="action-dialog" onClose={() => setWorkspaceContext(null)}>
          <div className="dialog-menu">
            <header>
              <h2>{workspaceContext === "transcript" ? "Transcript actions" : workspaceContext === "cast" ? "Cast actions" : workspaceContext === "preview" ? "Preview actions" : "Workspace actions"}</h2>
              <button type="button" className="dialog-close" aria-label="Close workspace actions" onClick={() => setWorkspaceContext(null)}><X size={18} /></button>
            </header>
            {workspaceContext === "transcript" && (
              <>
                <button onClick={() => { setWorkspaceContext(null); setTab("script"); addMessage(); }}><Plus size={16} /> Add message</button>
                <button onClick={() => { setWorkspaceContext(null); setTab("script"); addMessage(true); }}><Mic size={16} /> Add voice note</button>
                <button onClick={() => { setWorkspaceContext(null); setTab("script"); setNavigatorStoryId(s.id); }}><Search size={16} /> Find in script</button>
              </>
            )}
            {workspaceContext === "cast" && (
              <>
                <button onClick={() => {
                  setWorkspaceContext(null);
                  requestAnimationFrame(() => document.querySelector<HTMLInputElement>(".add-character input")?.focus());
                }}><Users size={16} /> Add character</button>
                <button onClick={() => { setWorkspaceContext(null); setStudioParticipantId(s.povParticipantId); setStudioModalTab("brand"); }}><ImageIcon size={16} /> Change phone owner's avatar</button>
              </>
            )}
            {workspaceContext === "preview" && (
              <>
                <button onClick={() => { setWorkspaceContext(null); p.onPlay(); }}><Play size={16} /> {p.playing ? "Pause preview" : "Play preview"}</button>
                <button onClick={() => { setWorkspaceContext(null); wallpaperDialog.current?.showModal(); }}><ImageIcon size={16} /> Change wallpaper</button>
              </>
            )}
            {workspaceContext === "workspace" && (
              <>
                <button onClick={() => { setWorkspaceContext(null); openCreate(); }}><Plus size={16} /> Make a story</button>
                <button onClick={() => { setWorkspaceContext(null); setLibrary(true); }}><FolderOpen size={16} /> My stories</button>
              </>
            )}
          </div>
        </Modal>
      )}
      <button
        className="drawer-backdrop"
        aria-label="Close workspace menu"
        onClick={() => setDrawer(false)}
      />
      <WorkspaceDialog className="profile-dialog" ref={profileDialog} aria-label="Workspace profile">
        <form method="dialog" className="profile-form" onSubmit={event => { const value = String(new FormData(event.currentTarget).get("name") || "").trim() || "Your workspace"; localStorage.setItem("lvnchat_workspace_name", value); setWorkspaceName(value); }}>
          <h2>Workspace profile</h2><label>Display name<input name="name" defaultValue={workspaceName} maxLength={40} required /></label>
          <div><button type="button" onClick={() => profileDialog.current?.close()}>Cancel</button><button className="primary-button">Save profile</button></div>
        </form>
      </WorkspaceDialog>
      <aside className="project-rail">
        <button
          className="drawer-close icon-button"
          aria-label="Close menu"
          onClick={() => setDrawer(false)}
        >
          <X size={19} />
        </button>
        <div className="rail-brand">
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              setLibrary(true);
            }}
            className="wordmark"
          >
            <span className="brand-symbol">
              <img src="/lvnchat.svg" width={35} height={35} alt="" />
            </span>
            <span>
              lvnchat<span className="brand-period">.</span>
            </span>
          </a>
          <button
            className="icon-button collapse-button"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? (
              <PanelLeftOpen size={17} />
            ) : (
              <PanelLeftClose size={17} />
            )}
          </button>
        </div>
        <button className="primary-button new-project" onClick={openCreate}>
          <Plus size={18} />
          <span>New story</span>
        </button>
        <nav className="main-nav" aria-label="Workspace">
          <button
            className={library ? "selected" : ""}
            onClick={() => {
              setLibrary(true);
              setDrawer(false);
            }}
            title="My stories"
          >
            <FolderOpen size={19} />
            <span>My stories</span>
            <small>{p.sessions.length}</small>
          </button>
          <button
            className={!library ? "selected" : ""}
            onClick={() => {
              setLibrary(false);
              setMobileView("edit");
              setDrawer(false);
            }}
            title="Story editor"
          >
            <Pencil size={18} />
            <span>Story editor</span>
          </button>
        </nav>
        <button
          className="mobile-edit-link secondary-button"
          onClick={() => {
            setLibrary(false);
            setMobileView("preview");
            setDrawer(false);
          }}
        >
          <Eye size={17} />
          Preview story
        </button>
        <div className="rail-bottom">
          <button
            onClick={() => importDialog.current?.showModal()}
            title="Import story"
          >
            <Upload size={18} />
            <span>Import story</span>
          </button>
          <button onClick={p.onSettings} title="AI & ElevenLabs Settings">
            <Settings2 size={18} />
            <span>Provider settings</span>
          </button>
          <button className="workspace-profile" onClick={() => profileDialog.current?.showModal()} title="Workspace profile">
            <span>{workspaceName.slice(0, 1).toUpperCase()}</span>
            <div>
              {workspaceName}
              <small>Local studio</small>
            </div>
          </button>
          <nav className="rail-site-links" aria-label="LvnChat information"><a href="/help">Help</a><a href="/privacy">Privacy</a><a href="/account">Account</a></nav>
        </div>
      </aside>
      <div className="studio-main">
        <header className="studio-topbar">
          <button
            className="mobile-menu-button icon-button"
            aria-label="Open workspace menu"
            onClick={() => setDrawer(true)}
          >
            <PanelLeftOpen size={21} />
          </button>
          <div className="breadcrumb">
            <span>Workspace</span>
            <span>/</span>
            <strong>{library ? "My stories" : "Story editor"}</strong>
          </div>
          <div className="top-actions">
            <button type="button" className="icon-button episode-launch" aria-label="Open episode studio" title="Episode studio" onClick={() => {
              setDrawer(false);
              setLibrary(false);
              p.onEpisodes();
            }}>
              <Clapperboard size={18} />
            </button>
            {!library && (
              <>
                <span className="local-status">
                  <Check size={14} /> Local project
                </span>
                <button type="button" className="icon-button" aria-label="Project actions" aria-haspopup="dialog" onClick={() => setOpenMenu("project")}>
                  <MoreHorizontal size={20} />
                </button>
                {openMenu === "project" && (
                  <Modal label="Project actions" onClose={() => setOpenMenu(null)} className="action-dialog">
                    <div className="dialog-menu">
                      <header>
                        <h2>Project actions</h2>
                        <button type="button" className="dialog-close" aria-label="Close project actions" onClick={() => setOpenMenu(null)}><X size={18} /></button>
                      </header>
                      <button onClick={() => { setOpenMenu(null); duplicate(); }}><Copy size={16} />Duplicate story</button>
                      <button onClick={() => { setOpenMenu(null); exportChatToJson(s); }}><Download size={16} />Download backup</button>
                      <button onClick={() => { setOpenMenu(null); importDialog.current?.showModal(); }}><Upload size={16} />Import story</button>
                      <button disabled={p.sessions.length < 2} className="danger-text"
                        onClick={() => { setOpenMenu(null); deleteDialog.current?.showModal(); }}>
                        <Trash2 size={16} />Delete story
                      </button>
                    </div>
                  </Modal>
                )}
                <button className="primary-button" onClick={p.onExport}>
                  <Download size={17} />
                  <span>Export</span>
                </button>
              </>
            )}
          </div>
        </header>
        {!library && <StoryPartsRibbon onRepair={p.onRepair} visibleCount={p.visibleCount} chats={p.sessions} active={s} busy={p.sequelGenerating} error={p.generationError || ""}
          onReturn={p.onReturnToOriginal} onSelect={p.onSelect} onCreate={p.onSequel} onOrder={p.onPartOrder} onDraftThread={p.onDraftThread} onExportParts={p.onExportParts} />}
        {library ? (
          <main className="library-view">
            <div className="library-heading">
              <div>
                <span className="section-kicker">YOUR WORKSPACE</span>
                <h1>Story library</h1>
                <p>
                  Open a story to edit its script or rehearse playback.
                </p>
              </div>
              <button className="primary-button" onClick={openCreate}>
                <Plus size={18} />
                New story
              </button>
            </div>
            <div className="library-toolbar">
              <label className="search-field">
                <Search size={18} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search stories or characters"
                  aria-label="Search stories"
                />
                {search && (
                  <button
                    onClick={() => setSearch("")}
                    aria-label="Clear search"
                  >
                    <X size={15} />
                  </button>
                )}
              </label>
              <Select
                label="Sort stories"
                value={sort}
                onChange={setSort}
                options={[
                  { value: "recent", label: "Recently edited" },
                  { value: "name", label: "Name, A–Z" },
                ]}
              />
            </div>
            <div className="library-count">
              {projects.length} {projects.length === 1 ? "story" : "stories"}
            </div>
            <div className="story-grid">
              {projects.map((item, i) => (
                <button
                  className="story-card"
                  key={item.id}
                  onClick={() => choose(item.id)}
                >
                  <div className={`story-cover tint-${i % 4}`}>
                    <span className="cover-label">
                      <MessageSquare size={14} />{" "}
                      {item.platform === "imessage"
                        ? "iMessage"
                        : item.platform === "messenger" ? "Messenger" : item.platform === "instagram"
                          ? "Instagram DM"
                          : item.platform === "discord"
                            ? "Discord"
                            : "WhatsApp"}
                    </span>
                    <div className="mini-conversation">
                      <span>
                        {item.messages.find((m) => m.type === "chat")?.text ||
                          "Your next great conversation…"}
                      </span>
                      <span>
                        {item.messages.filter((m) => m.type === "chat")[1]
                          ?.text || "Start writing your story."}
                        <Check size={12} />
                      </span>
                    </div>
                    <span className="part-tag">Part {item.partNumber}</span>
                  </div>
                  <div className="story-card-info">
                    <h2>{cleanTitle(item.title)}</h2>
                    <p>
                      {item.messages.length} messages<span>·</span>
                      {item.participants.length} characters
                    </p>
                    <div>
                      <span
                        className="cast-stack"
                        style={{ display: "inline-flex", gap: "4px" }}
                      >
                        {item.participants.slice(0, 4).map((person) => (
                          <BrandAvatar
                            key={person.id}
                            participant={person}
                            size="sm"
                          />
                        ))}
                      </span>
                      <small>Open story</small>
                    </div>
                  </div>
                </button>
              ))}
            </div>
            {!projects.length && (
              <div className="empty-state">
                <Search size={28} />
                <h3>No stories found</h3>
                <p>Try a different title or character name.</p>
                <button
                  className="secondary-button"
                  onClick={() => setSearch("")}
                >
                  Clear search
                </button>
              </div>
            )}
          </main>
        ) : (
          <>
            <div className="project-heading">
              <div>
                <div className="project-context">
                  <span className="platform-badge">
                    <MessageSquare size={13} />
                    {s.platform === "imessage"
                      ? "iMessage story"
                      : s.platform === "messenger" ? "Messenger story" : s.platform === "instagram"
                        ? "Instagram DM story"
                        : s.platform === "discord"
                          ? "Discord story"
                          : "WhatsApp story"}
                  </span>
                  <span>Part {s.partNumber}</span>
                </div>
                <input
                  className="project-title"
                  aria-label="Story title"
                  value={s.title}
                  onChange={(e) => update({ ...s, title: e.target.value }, "title")}
                  onBlur={() => { editGroup.current = null; }}
                />
              </div>
              <button
                className="secondary-button library-back"
                onClick={() => {
                  setLibrary(true);
                  setDrawer(false);
                }}
              >
                <LayoutGrid size={16} />
                My stories
              </button>
            </div>
            <main
              className={`editor-grid ${p.viewMode === "desktop" ? "wide-preview" : ""}`}
            >
              <section className="script-panel" aria-label="Story editor">
                <div
                  className="editor-tabs"
                  role="tablist"
                  aria-label="Editor sections"
                >
                  {(
                    [
                      { id: "script", label: "Transcript", icon: MessageSquare },
                      {
                        id: "characters",
                        label: "Cast & Voices",
                        icon: Users,
                      },
                      {
                        id: "appearance",
                        label: "Continuity & Style",
                        icon: SlidersHorizontal,
                      },
                    ] as const
                  ).map((t) => (
                    <button
                      role="tab"
                      aria-selected={tab === t.id}
                      key={t.id}
                      className={tab === t.id ? "active" : ""}
                      onClick={() => setTab(t.id)}
                    >
                      <t.icon size={16} />
                      {t.label}
                    </button>
                  ))}
                </div>
                <div className="panel-caption">
                  <span className="panel-meta">
                    {tab === "script"
                      ? `${s.messages.length} ${s.messages.length === 1 ? "message" : "messages"}`
                      : tab === "characters"
                        ? `${s.participants.length} ${s.participants.length === 1 ? "character" : "characters"}`
                        : `Episode ${s.partNumber || 1}`}
                  </span>
                  <div className="script-tools" role="group" aria-label="Editing tools">
                    {tab === "script" && (
                      <button
                        type="button"
                        className="icon-button"
                        aria-label="Find in script"
                        title="Find in script"
                        aria-haspopup="dialog"
                        aria-expanded={navigatorStoryId === s.id}
                        onClick={() => setNavigatorStoryId(navigatorStoryId === s.id ? null : s.id)}
                      >
                        <Search size={16} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="icon-button"
                      aria-label="Undo last edit"
                      title="Undo last edit"
                      disabled={!activeHistory?.past.length}
                      onClick={() => restoreEdit("undo")}
                    >
                      <Undo2 size={16} />
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label="Redo last edit"
                      title="Redo last edit"
                      disabled={!activeHistory?.future.length}
                      onClick={() => restoreEdit("redo")}
                    >
                      <Redo2 size={16} />
                    </button>
                    {tab === "script" && s.messages.length > 0 && (
                      <>
                        <button type="button" className="icon-button" aria-label="Script tools" aria-haspopup="dialog" title="Script tools" onClick={() => setOpenMenu("script")}>
                          <Wand2 size={16} />
                        </button>
                        {openMenu === "script" && (
                          <Modal label="Script tools" onClose={() => setOpenMenu(null)} className="action-dialog">
                            <div className="dialog-menu">
                              <header>
                                <h2>Script tools</h2>
                                <button type="button" className="dialog-close" aria-label="Close script tools" onClick={() => setOpenMenu(null)}><X size={18} /></button>
                              </header>
                              <button type="button" onClick={() => {
                                setOpenMenu(null);
                                setSceneTool({ storyId: s.id, tool: "review" });
                              }}><ClipboardCheck size={16} /> Review script</button>
                              <button type="button" onClick={() => {
                                setOpenMenu(null);
                                setSceneTool({ storyId: s.id, tool: "rewrite" });
                              }}><Wand2 size={16} /> Rewrite a scene</button>
                              <button type="button" onClick={() => {
                                setOpenMenu(null);
                                showRehearsal();
                              }}><Repeat2 size={16} /> Rehearse scene</button>
                              <button
                                type="button"
                                title="Generate audio for up to two dialogue lines"
                                onClick={() => {
                                  setOpenMenu(null);
                                  void createVoiceNotes();
                                }}
                                disabled={creatingVoices || !!synthesizingMsgId}
                              >
                                {creatingVoices ? <Loader2 size={13} className="spin" /> : <Mic size={13} />}
                                <span>{creatingVoices ? "Generating audio…" : "Create voice notes"}</span>
                              </button>
                              <button
                                type="button"
                                title="Automatically add Vine Boom, Bank Alert, and Heartbeat SFX to dramatic beats"
                                onClick={() => {
                                  setOpenMenu(null);
                                  let count = 0;
                                  update({
                                    ...s,
                                    messages: s.messages.map((msg, idx) => {
                                      if (msg.type !== "chat") return msg;
                                      const lower = msg.text.toLowerCase();
                                      let nextSfx: SoundEffectType | undefined =
                                        msg.sfx;
                                      if (
                                        /₦|\$|debit|transfer|fee|fine|salary|charge/.test(
                                          lower,
                                        )
                                      ) {
                                        nextSfx = "cash-alert";
                                        count++;
                                      } else if (
                                        idx === s.messages.length - 1 ||
                                        /!{2,}|what\?!|blocked|never|crash|fault/.test(
                                          lower,
                                        )
                                      ) {
                                        nextSfx = "vine-boom";
                                        count++;
                                      } else if (
                                        /anxiety|panic|deadline|2:1|3am|fear/.test(
                                          lower,
                                        )
                                      ) {
                                        nextSfx = "dramatic-heartbeat";
                                        count++;
                                      }
                                      return { ...msg, sfx: nextSfx };
                                    }),
                                  });
                                  playSoundEffect("vine-boom");
                                  p.onToast(
                                    `Tagged ${Math.max(1, count)} punchlines with viral Sound FX!`,
                                  );
                                }}
                              >
                                <Sparkles size={13} />
                                <span>Suggest sound effects</span>
                              </button>
                            </div>
                          </Modal>
                        )}
                      </>
                    )}
                  </div>
                </div>
                {tab === "script" && navigatorStoryId === s.id && (
                  <Modal label="Find in script" onClose={() => setNavigatorStoryId(null)}>
                    <ScriptNavigator
                      key={s.id}
                      session={s}
                      onClose={() => setNavigatorStoryId(null)}
                      onChoose={(id) => {
                        setNavigatorStoryId(null);
                        requestAnimationFrame(() => focusMessage(id));
                      }}
                    />
                  </Modal>
                )}
                {sceneTool?.storyId === s.id && (
                  <SceneTools
                    key={s.id}
                    story={s}
                    initialTool={sceneTool.tool}
                    line={sceneTool.line}
                    onRehearse={(start, end) => {
                      setSceneTool(null);
                      showRehearsal(undefined, { start, end });
                    }}
                    onClose={() => setSceneTool(null)}
                    onJump={(id) => {
                      setSceneTool(null);
                      requestAnimationFrame(() => focusMessage(id));
                    }}
                    onApply={(proposal, accepted) => {
                      if (latestSession.current !== s) return false;
                      const revised = applySceneRewrite(s, proposal, accepted);
                      if (!revised) return false;
                      update(revised);
                      setSceneTool(null);
                      p.onToast(`Applied ${accepted.size} ${accepted.size === 1 ? "change" : "changes"}.`);
                      return true;
                    }}
                  />
                )}
                <div key={tab} className="editor-content" role="tabpanel">
                  {tab === "script" && (
                    <>
                      {s.messages.map((m, i) => {
                        const speaker = s.participants.find(
                          (x) => x.id === m.senderId,
                        );
                        const isVn = m.mediaType === "voice-note";
                        const isImg = m.mediaType === "image";
                        const isSnake = m.mediaType === "snake-selfie";
                        const currentEmotion =
                          m.voiceEmotion ||
                          speaker?.voiceProfile?.defaultEmotion ||
                          "shouting";
                        const earlierChatMessages = s.messages
                          .slice(0, i)
                          .filter((prev) => prev.type === "chat");

                        return (
                          <article
                            key={m.id}
                            data-message-id={m.id}
                            className={`message-card ${m.senderId === s.povParticipantId ? "outgoing-card" : ""}`}
                          >
                            <div className="message-card-top">
                              <span className="message-number">
                                {String(i + 1).padStart(2, "0")}
                              </span>
                              {m.type === "chat" && speaker ? (
                                <BrandAvatar participant={speaker} size="sm" />
                              ) : (
                                <span
                                  className="speaker-dot"
                                  style={{ background: m.color || "#87958f" }}
                                />
                              )}
                              {m.type === "chat" ? (
                                <Select
                                  label={`Speaker for message ${i + 1}`}
                                  value={m.senderId}
                                  options={people}
                                  onChange={(id) => {
                                    const person = s.participants.find(
                                      (x) => x.id === id,
                                    )!;
                                    edit(m.id, {
                                      senderId: id,
                                      senderName: person.name,
                                      color: person.color,
                                      badge: person.badge,
                                      isMe: id === s.povParticipantId,
                                    });
                                  }}
                                />
                              ) : (
                                <span className="system-label">
                                  System message
                                </span>
                              )}
                              <span className="message-clock">{m.time}</span>
                              <button className="message-options-trigger" aria-label={`Options for message ${i + 1}`} aria-haspopup="dialog" onClick={() => setOptionsId(m.id)}><MoreHorizontal size={18} /></button>
                              {optionsId === m.id && <Modal label={`Message ${i + 1} options`} onClose={() => setOptionsId(null)}>
                                <div className="message-sheet">
                                  <header><h2>Message {i + 1}</h2><button aria-label="Close message options" onClick={() => setOptionsId(null)}><X size={18}/></button></header>
                                  <div className="message-sheet-fields">
                                  <label>
                                    Pause (sec)
                                    <input
                                      type="number"
                                      aria-label={`Pause before message ${i + 1}`}
                                      min="0"
                                      max="60"
                                      step="0.1"
                                      placeholder="Auto"
                                      value={
                                        m.delayBefore === undefined
                                          ? ""
                                          : m.delayBefore / 1000
                                      }
                                      onChange={(e) =>
                                        edit(m.id, {
                                          delayBefore:
                                            e.target.value === ""
                                              ? undefined
                                              : Math.max(
                                                  0,
                                                  Math.min(
                                                    60000,
                                                    +e.target.value * 1000,
                                                  ),
                                                ),
                                        })
                                      }
                                    />
                                  </label>
                                  <label>
                                    Time
                                    <input
                                      type="time"
                                      value={m.time}
                                      aria-label={`Time for message ${i + 1}`}
                                      onChange={(e) =>
                                        edit(m.id, { time: e.target.value })
                                      }
                                    />
                                  </label>
                                  {m.type === "chat" &&
                                    earlierChatMessages.length > 0 && (
                                      <label
                                        style={{
                                          flexDirection: "column",
                                          alignItems: "stretch",
                                          gap: "4px",
                                        }}
                                      >
                                        <span>Quote / Reply to</span>
                                        <Select
                                          label={`Quote earlier message for message ${i + 1}`}
                                          value={m.replyTo?.targetId || ""}
                                          options={[
                                            { value: "", label: "No quoted reply" },
                                            ...earlierChatMessages.map(prev => ({
                                              value: prev.id,
                                              label: `${prev.senderName}: ${prev.text.slice(0, 28)}`,
                                            })),
                                          ]}
                                          onChange={(tid) => {
                                            if (!tid) {
                                              edit(m.id, {
                                                replyTo: undefined,
                                              });
                                              return;
                                            }
                                            const target = s.messages.find(
                                              (prev) => prev.id === tid,
                                            );
                                            if (target) {
                                              edit(m.id, {
                                                replyTo: {
                                                  targetId: target.id,
                                                  senderName: target.senderName,
                                                  text: target.text,
                                                  color:
                                                    target.color || "#00a884",
                                                },
                                              });
                                            }
                                          }}
                                        />
                                      </label>
                                    )}
                                  <label>
                                    Forwarded
                                    <input
                                      type="checkbox"
                                      aria-label={`Forwarded message ${i + 1}`}
                                      checked={!!m.forwarded}
                                      onChange={(e) =>
                                        edit(m.id, {
                                          forwarded: e.target.checked,
                                        })
                                      }
                                    />
                                  </label>
                                  </div>
                                  <div className="message-sheet-actions">
                                    {m.type === "chat" && <button type="button" onClick={() => {
                                      setOptionsId(null);
                                      p.onForward(m);
                                    }}><Forward size={16} />Forward message</button>}
                                    {m.type === "chat" && !isVn && <button type="button" onClick={() => {
                                      setOptionsId(null);
                                      p.onImage(m);
                                    }}><ImageIcon size={16} />{isImg ? "Replace image" : "Add an image"}</button>}
                                    <button
                                      title="Insert a message below"
                                      aria-label={`Insert after message ${i + 1}`}
                                      onClick={() => {
                                        setOptionsId(null);
                                        addMessage(false, false, i + 1);
                                      }}
                                    >
                                      <Plus size={15} />
                                      Insert below
                                    </button>
                                    <button type="button" onClick={() => {
                                      setOptionsId(null);
                                      showRehearsal(i + 1);
                                    }}><Repeat2 size={16} /> Rehearse nearby</button>
                                    <button
                                      title="Play from here"
                                      aria-label={`Play from message ${i + 1}`}
                                      onClick={() => {
                                        setOptionsId(null);
                                        p.onPlayFrom(i);
                                        setMobileView("preview");
                                      }}
                                    >
                                      <Play size={15} />
                                      Play from here
                                    </button>
                                    <button
                                      title="Preview to here"
                                      aria-label={`Preview through message ${i + 1}`}
                                      onClick={() => {
                                        setOptionsId(null);
                                        p.onSeek(i + 1);
                                        setMobileView("preview");
                                      }}
                                    >
                                      <Eye size={16} />Preview to here
                                    </button>
                                    <button
                                      aria-label={`Branch after message ${i + 1}`}
                                      onClick={() => {
                                        setOptionsId(null);
                                        p.onBranch(s.messages[i].id);
                                      }}
                                    >
                                      <Plus size={15} />
                                      Branch from here
                                    </button>
                                  </div>
                                  <div className="message-sheet-actions">
                                    <button type="button" onClick={() => {
                                      setOptionsId(null);
                                      setSceneTool({ storyId: s.id, tool: "rewrite", line: i + 1 });
                                    }}><Wand2 size={15} /> Rewrite scene</button>
                                    <button
                                      title="Move up"
                                      aria-label={`Move message ${i + 1} up`}
                                      disabled={i === 0}
                                      onClick={() => move(i, -1)}
                                    >
                                      <ChevronUp size={16} />Move up
                                    </button>
                                    <button
                                      title="Move down"
                                      aria-label={`Move message ${i + 1} down`}
                                      disabled={i === s.messages.length - 1}
                                      onClick={() => move(i, 1)}
                                    >
                                      <ChevronDown size={16} />Move down
                                    </button>
                                    <button
                                      title="Punch up line with AI"
                                      aria-label={`Punch up message ${i + 1} with AI`}
                                      disabled={punchingMsgId === m.id}
                                      onClick={() => void handlePunchUp(m)}
                                    >
                                      {punchingMsgId === m.id ? (
                                        <Loader2 size={15} className="spin" />
                                      ) : (
                                        <Sparkles size={15} />
                                      )} Rewrite line
                                    </button>
                                    <button
                                      className="danger-text"
                                      title="Delete message"
                                      aria-label={`Delete message ${i + 1}`}
                                      onClick={() =>
                                        update({
                                          ...s,
                                          messages: s.messages.filter(
                                            (x) => x.id !== m.id,
                                          ),
                                        })
                                      }
                                    >
                                      <Trash2 size={16} />Delete
                                    </button>
                                  </div>
                                </div>
                              </Modal>}
                            </div>
                            {m.replyTo && (
                              <div className="editor-quote">
                                Replying to {m.replyTo.senderName}: “
                                {m.replyTo.text.slice(0, 45)}”
                              </div>
                            )}
                            {isImg && m.mediaUrl && (
                              <div className="editor-image-preview">
                                <img src={m.mediaUrl} alt="Attached media" />
                                <button
                                  type="button"
                                  onClick={() =>
                                    edit(m.id, {
                                      mediaType: undefined,
                                      mediaUrl: undefined,
                                    })
                                  }
                                >
                                  <X size={13} /> Remove photo
                                </button>
                              </div>
                            )}
                            <textarea
                              ref={(field) => {
                                if (field) messageFields.current.set(m.id, field);
                                else messageFields.current.delete(m.id);
                              }}
                              aria-label={`Message ${i + 1}`}
                              placeholder={
                                isVn
                                  ? "Write the spoken script for this voice note…"
                                  : isSnake
                                    ? "Optional caption for snake selfie…"
                                    : "Write a message…"
                              }
                              rows={Math.min(
                                5,
                                Math.max(2, Math.ceil(m.text.length / 40)),
                              )}
                              value={m.text}
                              onChange={(e) =>
                                edit(m.id, { text: e.target.value }, `message-${m.id}`)
                              }
                              onBlur={() => { editGroup.current = null; }}
                            />
                            {m.type === "chat" && (
                              <div className={`message-media-tools${isVn ? " voice-tools" : ""}`}>
                                <button
                                  type="button"
                                  className="vn-toggle-btn"
                                  aria-pressed={isVn}
                                  onClick={() =>
                                    edit(m.id, {
                                      mediaType: isVn
                                        ? undefined
                                        : "voice-note",
                                      voiceEmotion: currentEmotion,
                                      voiceDurationSec: m.voiceDurationSec || 7,
                                      voiceWaveform:
                                        m.voiceWaveform ||
                                        computeEmotionWaveform(
                                          m.text,
                                          currentEmotion,
                                        ),
                                    })
                                  }
                                >
                                  <Mic size={12} />
                                  <span>
                                    Voice note
                                  </span>
                                  
                                </button>

                                {isVn && (
                                  <>
                                    <Select
                                      label={`Voice emotion for message ${i + 1}`}
                                      value={currentEmotion}
                                      options={Object.entries(VOICE_EMOTION_META).map(([value, meta]) => ({
                                        value,
                                        label: meta.label,
                                      }))}
                                      onChange={(value) => {
                                        const nextEmo = value as VoiceEmotion;
                                        edit(m.id, {
                                          voiceEmotion: nextEmo,
                                          voiceAudioUrl: undefined,
                                          voiceWaveform: computeEmotionWaveform(m.text, nextEmo),
                                        });
                                      }}
                                    />

                                    <button
                                      type="button"
                                      className="vn-synth-btn"
                                      disabled={synthesizingMsgId === m.id}
                                      onClick={() =>
                                        handleSynthesizeSingleMessageVn(m)
                                      }
                                    >
                                      {synthesizingMsgId === m.id ? (
                                        <Loader2
                                          size={12}
                                          className="animate-spin"
                                        />
                                      ) : (
                                        <Volume2 size={12} />
                                      )}
                                      <span>
                                        {m.voiceAudioUrl
                                          ? "Re-synthesize"
                                          : "Synthesize"}
                                      </span>
                                    </button>
                                  </>
                                )}

                                {!isVn && m.type === "chat" && (
                                  <button type="button" className="vn-toggle-btn" onClick={() => p.onImage(m)}>
                                    <ImageIcon size={12} />
                                    <span>{isImg ? "Replace photo" : m.imageIdea ? "Review image idea" : "Photo"}</span>
                                  </button>
                                )}

                                <Select
                                  label={`Sound effect for message ${i + 1}`}
                                  value={m.sfx || "none"}
                                  options={Object.entries(SOUND_EFFECT_META).map(([value, meta]) => ({
                                    value,
                                    label: value === "none" ? "No SFX" : meta.label,
                                  }))}
                                  onChange={(value) => {
                                    const sfx = value as SoundEffectType;
                                    edit(m.id, { sfx: sfx === "none" ? undefined : sfx });
                                    if (sfx !== "none") playSoundEffect(sfx);
                                  }}
                                />
                              </div>
                            )}
                          </article>
                        );
                      })}
                      {!s.messages.length && (
                        <div className="empty-state">
                          <MessageSquare size={30} />
                          <h3>What happens first?</h3>
                          <p>
                            Add your first message or voice note to bring the
                            conversation to life.
                          </p>
                        </div>
                      )}
                    </>
                  )}
                  {tab === "characters" && (
                    <div className="settings-content">
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: "8px",
                          marginBottom: "10px",
                        }}
                      >
                        <p className="helper-copy" style={{ margin: 0 }}>
                          Select a character to change their avatar or voice.
                        </p>
                        <button
                          type="button"
                          className="secondary-button"
                          disabled={autoMatchingCast}
                          onClick={handleAutoMatchAllCastLogosAndVoices}
                          style={{
                            flexShrink: 0,
                            fontSize: "11.5px",
                            padding: "7px 11px",
                          }}
                        >
                          {autoMatchingCast ? (
                            <Loader2 size={14} className="spin" />
                          ) : (
                            <Sparkles size={14} />
                          )}
                          Match cast
                        </button>
                      </div>

                      {s.participants.map((person) => {

                        return (
                          <div
                            className="character-card-advanced"
                            key={person.id}
                          >
                            <div className="character-card-main">
                              <button
                                type="button"
                                className="character-avatar-trigger"
                                aria-label={`Change avatar for ${person.name}`}
                                onClick={() => {
                                  setStudioParticipantId(person.id);
                                  setStudioModalTab("brand");
                                }}
                              >
                                <BrandAvatar participant={person} size="md" />
                              </button>

                              <input
                                aria-label={`Name for ${person.name}`}
                                value={person.name}
                                onChange={(e) =>
                                  update({
                                    ...s,
                                    participants: s.participants.map((x) =>
                                      x.id === person.id
                                        ? { ...x, name: e.target.value }
                                        : x,
                                    ),
                                    messages: s.messages.map((m) =>
                                      m.senderId === person.id
                                        ? { ...m, senderName: e.target.value }
                                        : m,
                                    ),
                                  })
                                }
                              />

                              {person.id === s.povParticipantId && (
                                <span className="you-tag">POV</span>
                              )}
                            </div>

                            <div className="character-card-actions">
                              <button
                                type="button"
                                className="char-action-pill"
                                onClick={() => {
                                  setStudioParticipantId(person.id);
                                  setStudioModalTab("brand");
                                }}
                              >
                                <Globe size={12} />
                                <span>
                                  Avatar
                                </span>
                              </button>

                              <button
                                type="button"
                                className="char-action-pill"
                                onClick={() => {
                                  setStudioParticipantId(person.id);
                                  setStudioModalTab("voice");
                                }}
                              >
                                <Mic size={12} />
                                <span>
                                  Voice settings
                                </span>
                              </button>
                            </div>
                          </div>
                        );
                      })}

                      <form
                        className="add-character"
                        onSubmit={async (e) => {
                          e.preventDefault();
                          const rawName = name.trim();
                          if (!rawName || addingChar) return;
                          setAddingChar(true);
                          try {
                            const brandResolved =
                              await autoResolveParticipantBrand({
                                name: rawName,
                                avatarKey: rawName.toLowerCase(),
                                color: "#008069",
                              });
                            const voiceProfile = resolveCharacterVoiceProfile(
                              {
                                name: rawName,
                                avatarKey: brandResolved.avatarKey,
                              },
                              s.title,
                            );
                            const newChar: Participant = {
                              id: crypto.randomUUID(),
                              name: rawName,
                              badge: (
                                brandResolved.badge || rawName.slice(0, 2)
                              ).toUpperCase(),
                              color: brandResolved.color || "#008069",
                              avatarType: brandResolved.avatarDataUrl
                                ? "web-svg"
                                : "procedural-logo",
                              avatarKey: brandResolved.avatarKey,
                              avatarDataUrl: brandResolved.avatarDataUrl,
                              voiceProfile,
                            };
                            update({
                              ...s,
                              isGroup: s.participants.length >= 2,
                              participants: [...s.participants, newChar],
                            });
                            setName("");
                            p.onToast(`Added "${rawName}"${brandResolved.matched ? " with a matched brand avatar" : ""}.`);
                          } finally {
                            setAddingChar(false);
                          }
                        }}
                      >
                        <input
                          aria-label="New character or brand name"
                          placeholder="Character or brand name"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                        />
                        <button
                          type="submit"
                          className="icon-button"
                          disabled={!name.trim() || addingChar}
                          aria-label="Add character"
                        >
                          {addingChar ? (
                            <Loader2 size={17} className="spin" />
                          ) : (
                            <Plus size={18} />
                          )}
                        </button>
                      </form>

                      <CharacterVaultPanel
                        participants={s.participants}
                        onToast={p.onToast}
                        onAddFromVault={(vaultChar) => {
                          update({
                            ...s,
                            isGroup: s.participants.length >= 2,
                            participants: [...s.participants, vaultChar],
                          });
                          p.onToast(
                            `Added "${vaultChar.name}" from your Character Vault!`,
                          );
                        }}
                      />

                      <label className="field-label">
                        Phone owner
                        <Select
                          label="Phone owner"
                          value={s.povParticipantId}
                          options={people}
                          onChange={(id) =>
                            update({
                              ...s,
                              povParticipantId: id,
                              messages: s.messages.map((m) => ({
                                ...m,
                                isMe: m.senderId === id,
                              })),
                            })
                          }
                        />
                        <small>Their messages appear on the right.</small>
                      </label>
                      <label className="toggle-row">
                        <div>
                          Group conversation
                          <small>
                            Show names and brand logos above incoming messages.
                          </small>
                        </div>
                        <input
                          type="checkbox"
                          checked={s.isGroup}
                          onChange={(e) =>
                            update({ ...s, isGroup: e.target.checked })
                          }
                        />
                      </label>
                    </div>
                  )}
                  {tab === "appearance" && (
                    <div className="settings-content">
                      {/* 1. CONTINUITY MEMORY & SERIES BIBLE */}
                      <details className="continuity-bible-card" open><summary>Story continuity</summary>
                        {s.generation && <p style={{ fontSize: 11 }}>Generated by {s.generation.provider} / {s.generation.model} · {s.generation.inputTokens + s.generation.outputTokens} reported tokens{s.generation.repaired ? " · repaired output" : ""}</p>}
                        {s.scenarioBrief && <p style={{ fontSize: 12 }}>{s.scenarioBrief}</p>}

                        <p
                          style={{
                            fontSize: "11.5px",
                            color: "#4a6140",
                            margin: 0,
                            lineHeight: 1.5,
                          }}
                        >
                          {continuity.storyArcSummary}
                        </p>
                        {continuity.canonFacts.length > 0 && (
                          <ul className="continuity-fact-list">
                            {continuity.canonFacts.slice(-6).map((fact, idx) => (
                              <li key={idx}>{fact}</li>
                            ))}
                          </ul>
                        )}
                        <div style={{ display: "flex", gap: "6px" }}>
                          <input
                            type="text"
                            value={newCanonFact}
                            onChange={(e) => setNewCanonFact(e.target.value)}
                            placeholder="Add a fact to remember"
                            style={{
                              flex: 1,
                              padding: "6px 9px",
                              borderRadius: "8px",
                              border: "1px solid #d4e2c9",
                              fontSize: "11.5px",
                              background: "#fff",
                            }}
                          />
                          <button
                            type="button"
                            className="secondary-button"
                            style={{ fontSize: "11px", padding: "5px 10px" }}
                            onClick={() => {
                              if (!newCanonFact.trim()) return;
                              update({
                                ...s,
                                continuityMemory: {
                                  ...continuity,
                                  canonFacts: [
                                    ...continuity.canonFacts,
                                    newCanonFact.trim(),
                                  ],
                                },
                              });
                              setNewCanonFact("");
                              p.onToast("Added fact to Continuity Memory!");
                            }}
                          >
                            Lock Fact
                          </button>
                        </div>

                        {relatedSeriesParts.length > 0 && (
                          <div
                            style={{
                              display: "flex",
                              flexWrap: "wrap",
                              gap: "6px",
                              paddingTop: "4px",
                            }}
                          >
                            {relatedSeriesParts.map((rel) => (
                              <button
                                key={rel.id}
                                type="button"
                                className="char-action-pill"
                                onClick={() => choose(rel.id)}
                              >
                                Jump to Part {rel.partNumber}:{" "}
                                {rel.title.slice(0, 26)}
                              </button>
                            ))}
                          </div>
                        )}
                      </details>

                      {/* 2. SEQUEL GENERATOR WITH CONTINUITY DIRECTOR NOTE */}
                      <details className="next-part"><summary>Next episode</summary>
                        <h3>
                          Continue with Part {(s.partNumber || 1) + 1}
                        </h3>
                        <p>
                          Add a direction for the next episode.
                        </p>
                        <input
                          type="text"
                          value={sequelDirectorNote}
                          onChange={(e) =>
                            setSequelDirectorNote(e.target.value)
                          }
                          placeholder="What happens next?"
                          style={{
                            width: "100%",
                            padding: "8px 11px",
                            borderRadius: "9px",
                            border: "1px solid #d4e2c9",
                            fontSize: "12px",
                            background: "#fff",
                            marginBottom: "10px",
                          }}
                        />
                        <button
                          className="secondary-button"
                          disabled={p.sequelGenerating}
                          onClick={() => {
                            p.onSequel(sequelDirectorNote.trim());
                            setSequelDirectorNote("");
                          }}
                        >
                          {p.sequelGenerating ? (
                            <Loader2 className="spin" size={16} />
                          ) : (
                            <Plus size={16} />
                          )}
                          Create Part {(s.partNumber || 1) + 1}
                        </button>
                      </details>

                      <section className="appearance-fields"><h3>Chat appearance</h3>
                      <label className="field-label">
                        Chat platform
                        <Select
                          label="Chat platform"
                          value={s.platform || "whatsapp"}
                          onChange={(val) =>
                            update({
                              ...s,
                              platform: val as PlatformSkinType,
                            })
                          }
                          options={[
                            {
                              value: "whatsapp",
                              label: "WhatsApp",
                            },
                            {
                              value: "imessage",
                              label: "iMessage",
                            },
                            {
                              value: "messenger", label: "Messenger",
                            },
                            {
                              value: "instagram",
                              label: "Instagram Direct",
                            },
                            {
                              value: "discord",
                              label: "Discord",
                            },
                          ]}
                        />

                      </label>

                      {/* 4. CINEMATIC STORY ENDING ARCHETYPE */}
                      <label className="field-label">
                        Story ending climax
                        <Select
                          label="Story ending"
                          value={s.endingType || "none"}
                          onChange={(val) =>
                            update({
                              ...s,
                              endingType: val as EndingType,
                            })
                          }
                          options={[
                            {
                              value: "none",
                              label: "None (Natural Conversation Finale)",
                            },
                            {
                              value: "blocked",
                              label:
                                "✓ Blocked on WhatsApp (Single Grey Tick + Status & Avatar Vanish)",
                            },
                            {
                              value: "ghosted",
                              label:
                                "✓✓ Ghosted / Left on Read (Blue Ticks + Last Seen Silence)",
                            },
                            {
                              value: "left-group",
                              label: "🚪 Left Group System Pill",
                            },
                            {
                              value: "low-battery",
                              label: "🪫 1% Low Battery iOS Alert Modal",
                            },
                            {
                              value: "incoming-call",
                              label: "📞 Incoming Audio Call Interruption",
                            },
                            {
                              value: "to-be-continued",
                              label: "🎬 To Be Continued… Cliffhanger",
                            },
                          ]}
                        />
                        <small>
                          Displays automatically at the end of playback and in
                          exported videos.
                        </small>
                      </label>

                      <button className="wallpaper-swatch" onClick={() => wallpaperDialog.current?.showModal()}>
                        <span className="wallpaper-sample" style={{ backgroundColor: wall.color, backgroundImage: s.wallpaperImage ? `url(${JSON.stringify(s.wallpaperImage)})` : undefined }}>
                          {wall.pattern && <span className="wallpaper-sample-pattern" style={wallpaperPatternStyle(wall, true)} />}
                        </span>
                        Chat wallpaper
                      </button>
                      <label className="field-label">
                        Chat appearance
                        <div className="theme-choices">
                          <button
                            className={!p.darkMode ? "selected" : ""}
                            onClick={() => p.setDarkMode(false)}
                          >
                            <span className="theme-sample light-sample">
                              <i />
                              <i />
                            </span>
                            Light{!p.darkMode && <Check size={15} />}
                          </button>
                          <button
                            className={p.darkMode ? "selected" : ""}
                            onClick={() => p.setDarkMode(true)}
                          >
                            <span className="theme-sample dark-sample">
                              <i />
                              <i />
                            </span>
                            Dark{p.darkMode && <Check size={15} />}
                          </button>
                        </div>
                      </label>
                      <label className="field-label">
                        Chat subtitle
                        <input
                          value={s.subtitle || ""}
                          placeholder="Names or online status"
                          onChange={(e) =>
                            update({ ...s, subtitle: e.target.value })
                          }
                        />
                      </label>
                      </section>
                      <label className="toggle-row">
                        <div>
                          Live replies
                          <small>
                            Characters respond in-character (including voice
                            notes!) when you send a message in preview.
                          </small>
                        </div>
                        <input
                          type="checkbox"
                          checked={p.liveReplies}
                          onChange={(e) => p.setLiveReplies(e.target.checked)}
                        />
                      </label>
                      <button
                        className="secondary-button full-width"
                        onClick={p.onSettings}
                      >
                        <Settings2 size={16} />
                        AI & ElevenLabs API Settings
                      </button>
                    </div>
                  )}
                </div>
                <div className="editor-footer">
                  {tab === "script" ? (
                    <div className="editor-footer-row">
                      <button
                        className="add-message"
                        aria-keyshortcuts="Control+Shift+Enter Meta+Shift+Enter"
                        title="Add message (Ctrl or Command + Shift + Enter)"
                        onClick={() => addMessage(false, false)}
                      >
                        <Plus size={16} />
                        Message
                      </button>
                      <button
                        className="add-message"
                        onClick={() => addMessage(true, false)}
                      >
                        <Mic size={15} />
                        Voice note
                        
                      </button>
                      <button
                        className="add-message"
                        title="Add system notice or time-skip banner"
                        onClick={() => addMessage(false, true)}
                      >
                        <Sparkles size={15} />
                        System
                      </button>
                    </div>
                  ) : (
                    <span>
                      <Check size={14} />
                      Changes apply automatically to the preview
                    </span>
                  )}
                </div>
              </section>
              <section className="preview-panel">
                <div className="preview-header">
                  <div>
                    <span className="preview-indicator" />
                    <strong>Preview</strong>
                    <span className="preview-mode-label">
                      {p.viewMode === "mobile" ? "Mobile" : "Desktop"}
                    </span>
                  </div>
                  <button type="button" className="secondary-button rehearsal-trigger" aria-expanded={rehearsalOpen}
                    disabled={!s.messages.length} onClick={() => {
                      if (rehearsalOpen) {
                        p.onStopLoop();
                        setRehearsal(null);
                      } else showRehearsal();
                    }}><Repeat2 size={16} /> <span>Rehearse</span></button>
                  <div className="device-switch">
                    <button
                      aria-label="Mobile preview"
                      aria-pressed={p.viewMode === "mobile"}
                      className={p.viewMode === "mobile" ? "active" : ""}
                      onClick={() => p.setViewMode("mobile")}
                    >
                      <Smartphone size={16} />
                    </button>
                    <button
                      aria-label="Desktop preview"
                      aria-pressed={p.viewMode === "desktop"}
                      className={p.viewMode === "desktop" ? "active" : ""}
                      onClick={() => p.setViewMode("desktop")}
                    >
                      <Monitor size={16} />
                    </button>
                  </div>
                </div>
                <div className="preview-canvas">
                  <PreviewFrame
                    desktop={p.viewMode === "desktop"}
                    playing={p.playing}
                    onPlay={p.onPlay}
                    onRestart={p.onRestart}
                    speed={p.speed}
                    perspective={s.participants.find(person => person.id === s.povParticipantId) || s.participants[0]}
                    group={s.isGroup}
                    onTakeOver={() => { p.onTakeOver(); setMobileView("preview"); }}
                    onJoin={p.onInject}
                    onSpeed={() =>
                      p.setSpeed(p.speed === 1 ? 1.5 : p.speed === 1.5 ? 2 : 1)
                    }
                  >
                    {p.preview(messages => update({ ...s, messages }), () => wallpaperDialog.current?.showModal())}
                  </PreviewFrame>
                </div>
                <div className="preview-caption">
                  {s.participants.find((x) => x.id === s.povParticipantId) && (
                    <BrandAvatar
                      participant={
                        s.participants.find(
                          (x) => x.id === s.povParticipantId,
                        )!
                      }
                      size="sm"
                    />
                  )}
                  <span>
                    {
                      s.participants.find((x) => x.id === s.povParticipantId)
                        ?.name
                    }
                    's perspective
                  </span>
                  <button
                    onClick={() => {
                      setTab("characters");
                      setMobileView("edit");
                    }}
                  >
                    Change
                  </button>
                  <button type="button" onClick={() => p.onTakeOver()}>Take over</button>
                </div>
                {rehearsalOpen ? <SceneRehearsal
                  key={`${s.id}:${rehearsal.line ?? ""}:${rehearsal.range?.start ?? ""}:${rehearsal.range?.end ?? ""}`}
                  story={s}
                  initialLine={rehearsal.line}
                  initialRange={rehearsal.range}
                  loop={p.loop}
                  playing={p.playing}
                  visibleCount={p.visibleCount}
                  speed={p.speed}
                  sound={p.sound}
                  onLoop={p.onLoop}
                  onTogglePlayback={p.onPlay}
                  onStop={p.onStopLoop}
                  onSpeed={() => p.setSpeed(p.speed === 1 ? 1.5 : p.speed === 1.5 ? 2 : 1)}
                  onSound={() => p.setSound(!p.sound)}
                  onTiming={(id, timing) => {
                    if (latestSession.current !== s) {
                      p.onToast("The story changed before its timing updated. Try again.");
                      return false;
                    }
                    update({ ...s, messages: s.messages.map(message => message.id === id ? { ...message, ...timing } : message) }, undefined, true);
                    return true;
                  }}
                  onClose={() => {
                    p.onStopLoop();
                    setRehearsal(null);
                  }}
                /> : (
                <div className="transport">
                  <div className="transport-controls">
                    <button
                      className="icon-button"
                      aria-label="Restart preview"
                      onClick={p.onRestart}
                    >
                      <RotateCcw size={17} />
                    </button>
                    <button
                      className="play-button"
                      aria-label={p.playing ? "Pause preview" : "Play preview"}
                      onClick={p.onPlay}
                    >
                      {p.playing ? (
                        <Pause size={19} fill="currentColor" />
                      ) : (
                        <Play size={19} fill="currentColor" />
                      )}
                    </button>
                    <span className="transport-count">
                      {p.visibleCount}
                      <span> / {s.messages.length} messages</span>
                    </span>
                    <div className="transport-end">
                      <button
                        aria-label="Change playback speed"
                        onClick={() =>
                          p.setSpeed(
                            p.speed === 1 ? 1.5 : p.speed === 1.5 ? 2 : 1,
                          )
                        }
                      >
                        {p.speed}×
                      </button>
                      <button
                        className="icon-button"
                        aria-label={p.sound ? "Mute preview" : "Unmute preview"}
                        onClick={() => p.setSound(!p.sound)}
                      >
                        {p.sound ? (
                          <Volume2 size={18} />
                        ) : (
                          <VolumeX size={18} />
                        )}
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    className="scrubber"
                    aria-label="Preview message position"
                    min="0"
                    max={s.messages.length}
                    value={p.visibleCount}
                    onChange={(e) => p.onSeek(+e.target.value)}
                    style={
                      {
                        "--progress": `${s.messages.length ? (p.visibleCount / s.messages.length) * 100 : 0}%`,
                      } as React.CSSProperties
                    }
                  />
                  <div className="transport-labels">
                    <span>
                      {p.playing
                        ? "Playing conversation"
                        : "Ready when you are"}
                    </span>
                    <button onClick={() => p.onSeek(s.messages.length)}>
                      Show all
                    </button>
                  </div>
                </div>
                )}
              </section>
            </main>
          </>
        )}
      </div>

      {/* Character Brand Logo Vault & Voice Studio Modal */}
      <CharacterStudioModal
        isOpen={Boolean(studioParticipant)}
        initialTab={studioModalTab}
        participant={studioParticipant}
        storyTitle={s.title}
        onClose={() => setStudioParticipantId(null)}
        onToast={p.onToast}
        onSaveParticipant={(updatedPerson) => {
          update({
            ...s,
            participants: s.participants.map((x) =>
              x.id === updatedPerson.id ? updatedPerson : x,
            ),
            messages: s.messages.map((m) =>
              m.senderId === updatedPerson.id
                ? {
                    ...m,
                    senderName: updatedPerson.name,
                    color: updatedPerson.color,
                    badge: updatedPerson.badge,
                  }
                : m,
            ),
          });
        }}
      />

      <WorkspaceDialog ref={importDialog} className="dialog-padded" aria-label="Import a story">
        <div className="dialog-heading">
          <div>
            <h2>Import a story</h2>
            <p>
              Restore a LvnChat backup, or start with an editable JSON template.
            </p>
          </div>
          <button
            className="icon-button"
            aria-label="Close import"
            onClick={() => importDialog.current?.close()}
          >
            <X size={20} />
          </button>
        </div>
        <ol className="import-steps">
          <li>Download the template below.</li>
          <li>
            Edit the title, characters and messages in a text editor. Keep
            participant IDs consistent.
          </li>
          <li>
            Choose your JSON file to open it in the studio. You can keep editing
            here.
          </li>
        </ol>
        <button
          className="secondary-button full-width"
          onClick={() =>
            exportChatToJson({
              id: "template",
              title: "My story",
              platform: "whatsapp",
              isGroup: true,
              povParticipantId: "alex",
              participants: [
                {
                  id: "alex",
                  name: "Alex",
                  color: "#16856b",
                  avatarType: "procedural-logo",
                },
                {
                  id: "sam",
                  name: "Sam",
                  color: "#7864b5",
                  avatarType: "procedural-logo",
                },
              ],
              messages: [
                {
                  id: "1",
                  type: "chat",
                  senderId: "sam",
                  senderName: "Sam",
                  text: "Ready to start?",
                  time: "12:00",
                  isMe: false,
                },
                {
                  id: "2",
                  type: "chat",
                  senderId: "alex",
                  senderName: "Alex",
                  text: "Let’s go.",
                  time: "12:01",
                  isMe: true,
                },
              ],
              endingType: "none",
              partNumber: 1,
              createdAt: Date.now(),
              updatedAt: Date.now(),
            })
          }
        >
          <Download size={17} />
          Download story template
        </button>
        <p className="helper-copy">
          To save your current story for later, use Project actions → Download
          backup. Importing creates a separate copy.
        </p>
        <button
          className="primary-button full-width"
          onClick={() => {
            fileRef.current?.click();
            importDialog.current?.close();
          }}
        >
          <Upload size={17} />
          Choose JSON file
        </button>
      </WorkspaceDialog>
      <WorkspaceDialog ref={wallpaperDialog} className="dialog-padded wallpaper-dialog" aria-label="Chat wallpaper">
        <h2>Chat wallpaper</h2>
        <div className="wallpaper-presets">
          {([
            [undefined, "Match theme"], ["light", "Light pattern"], ["dark", "Dark pattern"], ["solid", "Solid"],
          ] as const).map(([mode, label]) => {
            const settings = wallpaperSettings({ platform: s.platform, wallpaperStyle: mode }, p.darkMode, p.viewMode);
            return <button key={label} aria-pressed={!s.wallpaperImage && s.wallpaperStyle === mode}
              onClick={() => update({ ...s, wallpaperStyle: mode, wallpaperImage: undefined, wallpaperColor: mode === "solid" ? "#eeeeee" : undefined })}>
              <span className="wallpaper-sample" style={{ backgroundColor: settings.color }}>
                {settings.pattern && <span className="wallpaper-sample-pattern" style={wallpaperPatternStyle(settings, true)} />}
              </span>{label}
            </button>;
          })}
        </div>
        {wall.pattern && <>
          <label className="field-label">Pattern size
            <input type="range" min={minPatternScale} max={maxPatternScale} step=".05" value={wall.size}
              aria-valuetext={`${Math.round(wall.size * 100)}%`}
              onChange={event => update({ ...s, wallpaperScale: Number(event.target.value) })} />
          </label>
          <label className="field-label">Pattern strength
            <input type="range" min="0" max="1" step=".01" value={wall.strength}
              aria-valuetext={`${Math.round(wall.strength * 100)}%`}
              onChange={event => update({ ...s, wallpaperStrength: Number(event.target.value) })} />
          </label>
        </>}
                      <label className="field-label">
                        Wallpaper colour
                        <input
                          type="color"
                          aria-label="Wallpaper colour"
                          value={wall.color || "#f4efe6"}
                          onChange={(e) =>
                            update({ ...s, wallpaperColor: e.target.value, wallpaperStyle: "solid", wallpaperImage: undefined })
                          }
                        />
                      </label>
                      <label className="field-label">
                        Wallpaper image
                        <input
                          type="file"
                          accept="image/*"
                          aria-label="Wallpaper image"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            if (file.size > 5000000) {
                              p.onToast("Choose an image under 5 MB.");
                              return;
                            }
                            const reader = new FileReader();
                            reader.onload = () =>
                              update({
                                ...s,
                                wallpaperImage: String(reader.result),
                              });
                            reader.readAsDataURL(file);
                          }}
                        />
                      </label>
                      <button
                        className="secondary-button"
                        onClick={() =>
                          update({
                            ...s,
                            wallpaperImage: undefined,
                            wallpaperColor: undefined,
                            wallpaperBrightness: undefined, wallpaperStyle: undefined, wallpaperStrength: undefined, wallpaperScale: undefined,
                          })
                        }
                      >
                        Reset wallpaper
                      </button>
                      <label className="field-label">
                        Wallpaper brightness
                        <input
                          aria-label="Wallpaper brightness"
                          type="range"
                          min="0.3"
                          max="1.3"
                          step="0.05"
                          value={wall.brightness}
                          onChange={(e) =>
                            update({
                              ...s,
                              wallpaperBrightness: +e.target.value,
                            })
                          }
                        />
                      </label>
        <button className="primary-button" onClick={() => wallpaperDialog.current?.close()}>Done</button>
      </WorkspaceDialog>
      <nav className="mobile-navigation" aria-label="Mobile workspace">
        <button
          className={library ? "active" : ""}
          onClick={() => {
            setLibrary(true);
            setDrawer(false);
          }}
        >
          <FolderOpen size={20} />
          Stories
        </button>
        <button
          className={!library && mobileView === "edit" ? "active" : ""}
          onClick={() => {
            setLibrary(false);
            setMobileView("edit");
          }}
        >
          <Pencil size={20} />
          Edit
        </button>
        <button
          className={!library && mobileView === "preview" ? "active" : ""}
          onClick={() => {
            setLibrary(false);
            setMobileView("preview");
          }}
        >
          <Eye size={20} />
          Preview
        </button>
        <button onClick={openCreate}>
          <Plus size={20} />
          Create
        </button>
      </nav>
      <input
        type="file"
        hidden
        ref={fileRef}
        accept=".json,.lvnchat"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          try {
            p.onImport(await importChatFromJsonFile(f));
            setLibrary(false);
            setHistory(null);
            p.onToast("Story imported.");
          } catch {
            p.onToast("Unable to import this story. Check the project file.");
          }
          e.target.value = "";
        }}
      />
      <WorkspaceDialog
        className="story-wizard"
        ref={dialog}
        aria-labelledby="create-story-title"
        locked={creatingStory}
      >
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            if (creatingStory || (createMode === "blank" && createStep > 1 && !blankCastValid)) return;
            if (createStep === 1 || createStep === 2) {
              changeCreateStep(createStep === 1 ? 2 : 3);
              return;
            }
            if (createMode === "blank") {
              setCreatingBlank(true);
              try {
                await blank();
              } finally {
                setCreatingBlank(false);
              }
            } else if (prompt.trim() && await p.onGenerate(prompt, genre, Math.max(length, chatType === "group" ? 3 : 2), chatType, includeVoiceNotes, {
              tone,
              platform: storyPlatform === "auto" ? undefined : storyPlatform,
            }, plannedParts)) {
              dialog.current?.close();
              setLibrary(false);
              setTab("script");
              setMobileView("preview");
              setHistory(null);
              setPrompt("");
            }
          }}
        >
          <header className="wizard-header">
            <div>
              <p>Step {createStep} of 3</p>
              <h2 id="create-story-title" tabIndex={-1}>
                {createStep === 1 ? "Make a story" : createStep === 2 ? "Set up the chat" : "Choose the style"}
              </h2>
            </div>
            <button
              type="button"
              className="icon-button"
              aria-label="Close new story"
              disabled={creatingStory}
              onClick={() => dialog.current?.close()}
            >
              <X size={20} />
            </button>
          </header>
          <div className="wizard-body">
            {createStep === 1 ? (
              <>
                <div className="wizard-modes" role="group" aria-label="Creation method">
                  <button type="button" aria-pressed={createMode === "generate"} onClick={() => setCreateMode("generate")}>
                    <Wand2 size={16} /> Generate with AI
                  </button>
                  <button type="button" aria-pressed={createMode === "blank"} onClick={() => setCreateMode("blank")}>
                    <FileText size={16} /> Start blank
                  </button>
                </div>
                <label className="field-label">
                  {createMode === "generate" ? "What happens in your story?" : "Story title (optional)"}
                  {createMode === "generate" ? (
                    <textarea
                      required
                      maxLength={12000}
                      rows={4}
                      value={prompt}
                      onChange={(event) => setPrompt(event.target.value)}
                      placeholder="A landlord accidentally sends the rent reminder to the tenants' group chat."
                    />
                  ) : (
                    <input value={blankTitle} onChange={(event) => setBlankTitle(event.target.value)} placeholder="My new story" />
                  )}
                </label>
                {createMode === "generate" && (
                  <details className="wizard-ideas">
                    <summary>Browse story ideas</summary>
                    <div>
                      <button type="button" onClick={async () => {
                        if (await p.onDemo()) { dialog.current?.close(); setLibrary(false); setMobileView("preview"); }
                      }}>Play the private receipt demo</button>
                      {VIRAL_PREMISE_TEMPLATES.map(template => (
                        <button
                          key={template.id}
                          type="button"
                          onClick={(event) => {
                            setChatType(template.chatType);
                            setGenre(template.genre);
                            setIncludeVoiceNotes(template.includeVoiceNotes);
                            setPrompt(template.prompt);
                            event.currentTarget.closest("details")?.removeAttribute("open");
                          }}
                        >
                          {template.title}
                        </button>
                      ))}
                    </div>
                  </details>
                )}
              </>
            ) : createStep === 2 ? (
              <>
                <label className="field-label">
                  Conversation format
                  <Select
                    label="Conversation format"
                    value={chatType}
                    onChange={(value) => {
                      const format = value as typeof chatType;
                      setChatType(format);
                      if (createMode === "blank") {
                        const names = blankCast.split(",").map(name => name.trim()).filter(Boolean);
                        if (format === "direct" && names.length > 2) setBlankCast(names.slice(0, 2).join(", "));
                        if (format === "group" && names.length < 3) setBlankCast([...names, "Sam"].join(", "));
                      }
                    }}
                    options={[
                      { value: "auto", label: "Automatic" },
                      { value: "direct", label: "One-on-one chat" },
                      { value: "group", label: "Group chat" },
                    ]}
                  />
                </label>
                {createMode === "blank" ? (
                  <label className="field-label">
                    Characters
                    <input value={blankCast} onChange={(event) => setBlankCast(event.target.value)} placeholder="You, Alex, Sam" />
                    <small>{chatType === "direct" ? "Enter exactly two names." : chatType === "group" ? "Enter three to eight names." : "Enter two to eight names."} Separate names with commas. The first character owns the phone.</small>
                    {!uniqueBlankNames && <small className="generation-error">Use a different name for each character.</small>}
                  </label>
                ) : (
                  <>
                    <label className="field-label">
                      Genre
                      <Select label="Story genre" value={genre} onChange={setGenre} options={[
                        { value: "general", label: "Follow my prompt" },
                        { value: "comedy", label: "Comedy & Drama" },
                        { value: "banks", label: "Nigerian Banks & Fintech" },
                        { value: "tech", label: "Tech & Programming" },
                        { value: "landlord", label: "Lagos Landlord" },
                        { value: "mental-health", label: "Inside the Mind" },
                      ]} />
                    </label>
                  </>
                )}
              </>
            ) : (
              <>
                <label className="field-label">
                  Chat platform
                  <Select label="Chat platform" value={storyPlatform} onChange={value => setStoryPlatform(value as typeof storyPlatform)} options={[
                    { value: "auto", label: createMode === "blank" ? "WhatsApp (default)" : "Follow my prompt" },
                    { value: "whatsapp", label: "WhatsApp" },
                    { value: "imessage", label: "iMessage" },
                    { value: "messenger", label: "Messenger" },
                    { value: "instagram", label: "Instagram DM" },
                    { value: "discord", label: "Discord" },
                  ]} />
                </label>
                {createMode === "generate" && (
                  <>
                    <StoryLengthControl count={Math.max(length, chatType === "group" ? 3 : 2)} onCount={setLength} min={chatType === "group" ? 3 : 2} />
                    <label className="field-label">Planned parts
                      <Select label="Planned parts" value={String(plannedParts)} onChange={value => setPlannedParts(Number(value))}
                        options={[1, 2, 3, 4, 5].map(count => ({ value: String(count), label: count === 1 ? "1 part" : `${count} parts` }))} />
                      <small>Start with Part 1. Use Add next part to continue when ready.</small>
                    </label>
                    <label className="field-label">
                      Dialogue tone
                      <Select label="Dialogue tone" value={tone} onChange={value => setTone(value as typeof tone)} options={[
                        { value: "natural", label: "Follow the premise" },
                        { value: "playful", label: "Playful and funny" },
                        { value: "dry", label: "Dry and understated" },
                        { value: "dramatic", label: "Tense and dramatic" },
                      ]} />
                    </label>
                    <label className="toggle-row wizard-voice">
                      <span>Include voice notes</span>
                      <input type="checkbox" checked={includeVoiceNotes} onChange={(event) => setIncludeVoiceNotes(event.target.checked)} />
                    </label>
                    {p.generationError && <p role="alert" className="generation-error">{p.generationError}</p>}
                  </>
                )}
              </>
            )}
          </div>
          <footer className="wizard-footer">
            {createStep > 1 && (
              <button type="button" className="secondary-button" disabled={creatingStory} onClick={() => changeCreateStep(createStep === 3 ? 2 : 1)}>
                Back
              </button>
            )}
            <button className="primary-button" disabled={creatingStory || (createMode === "generate" ? !prompt.trim() : createStep > 1 && !blankCastValid)}>
              {creatingStory && <Loader2 className="spin" size={16} />}
              {creatingStory ? "Creating story..." : createStep < 3 ? "Continue" : createMode === "blank" ? "Create blank story" : "Generate story"}
            </button>
          </footer>
        </form>
      </WorkspaceDialog>
      <WorkspaceDialog className="dialog-padded small-dialog" ref={deleteDialog} aria-label="Delete this story?">
        <h2>Delete this story?</h2>
        <p>
          “{s.title}” will be removed from this device. Download a backup first
          if you want to keep a copy.
        </p>
        <div className="dialog-actions">
          <button
            className="secondary-button"
            onClick={() => deleteDialog.current?.close()}
          >
            Keep story
          </button>
          <button
            className="danger-button"
            onClick={() => {
              p.onDelete(s.id);
              deleteDialog.current?.close();
              setLibrary(true);
              setHistory(null);
            }}
          >
            Delete story
          </button>
        </div>
      </WorkspaceDialog>
    </div>
  );
}
