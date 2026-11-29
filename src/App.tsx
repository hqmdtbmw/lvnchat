// ============================================================================
// LvnChat Studio - Main Application Component
// ============================================================================

import { Bell, CircleAlert, X } from "lucide-react";
import { BootScreen } from "./components/BootScreen";
import { autoResolveParticipantBrand } from "./core/brandRegistry";
import { useState, useEffect, useMemo, useCallback, useRef, useLayoutEffect } from "react";
import type {
  ChatMessage,
  ChatSession,
  Participant,
  VoiceEmotion,
} from "./types/chat";
import { DEFAULT_PRESET_SKITS } from "./presets/defaultSkits";
import {
  getAllChatSessions,
  saveChatSession,
  saveChatSessions,
  deleteChatSession,
} from "./core/storageService";
import {
  generateSkitWithGemini,
  generateSequelPart,
  generateLiveTurn,
} from "./core/geminiService";
import { appendUserTurn, applyLiveResult, branchAtMessage } from "./core/storyLogic";
import {
  playPlatformMessageSound,
  playSoundEffect,
} from "./core/audioEngine";
import {
  resolveCharacterVoiceProfile,
  speakWithBrowserFallbackIfNeeded,
  synthesizeCharacterVoiceNote,
  VOICE_EMOTION_META,
} from "./core/voiceEngine";
import {
  createMessageTimeline,
  sampleMessageTimeline,
  seededJitter,
} from "./core/timingEngine";
import { Studio } from "./components/Studio";
import { MessageForwardDialog } from "./components/MessageForwardDialog";
import { ChatImageDialog } from "./components/ChatImageDialog";
import type { ChatImageDraft, ChatImageTarget } from "./core/chatImage";
import { forwardedMessage, nextMessageTime } from "./core/forwardMessage";
import { newEpisode, addEpisodeChat, EPISODE_SCENE_LIMIT, type Episode } from "./core/episode";
import { EpisodeStudio } from "./components/EpisodeStudio";
import { canRepeatScene, resolveSceneRange, type SceneRange } from "./core/rehearsal";
import "./studio.css";
import { WhatsAppStage } from "./components/WhatsAppStage";
import { receiptStory } from "./presets/receiptStory";
import { MessageEvidenceDialog } from "./components/MessageEvidenceDialog";
import { ExportModal } from "./components/ExportModal";
import { ApiKeyModal } from "./components/ApiKeyModal";
import { PerspectiveDialog } from "./components/StoryPartsRibbon";
import { partTitle, privateThreads, reorderStoryParts, storyParts, type PartOptions } from "./core/storyParts";
import { getStoredGeminiApiKey } from "./core/aiProvider";

export default function App() {
  const [sessions, setSessions] = useState<ChatSession[]>(DEFAULT_PRESET_SKITS);
  const [activeSessionId, setActiveSessionId] = useState<string>(
    DEFAULT_PRESET_SKITS[0].id,
  );
  const [storiesLoaded, setStoriesLoaded] = useState(false);
  const [viewMode, setViewMode] = useState<"mobile" | "desktop">("mobile");
  const [darkMode, setDarkMode] = useState<boolean>(false);

  // Modals
  const [forwardSource, setForwardSource] = useState<ChatMessage | null>(null);
  const [imageTarget, setImageTarget] = useState<ChatImageTarget | null>(null);
  const [exportEpisode, setExportEpisode] = useState<Episode | null>(null);
  const [detail, setDetail] = useState<{ id: string; mode: "evidence" | "cue" } | null>(null);
  const [episodeStudioOpen, setEpisodeStudioOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState(false);
  const [perspectiveId, setPerspectiveId] = useState("");
  const [toastMsg, setToastMsg] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [aiError, setAiError] = useState("");

  // Live Playback Engine
  const [visibleCount, setVisibleCount] = useState<number>(
    DEFAULT_PRESET_SKITS[0].messages.length,
  );
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [sceneLoop, setSceneLoop] = useState<(SceneRange & { storyId: string }) | null>(null);
  const [isTypingVisible, setIsTypingVisible] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [playSpeed, setPlaySpeed] = useState<number>(1); // 1 | 1.5 | 2
  const [autoComposerText, setAutoComposerText] = useState<string>("");
  const [draftMessage, setDraftMessage] = useState<string>("");
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [receiptMap, setReceiptMap] = useState<
    Record<string, "sent" | "delivered" | "read">
  >({});
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [liveRepliesEnabled, setLiveRepliesEnabled] = useState(true);

  // Auto-playing Voice Note State during story playback
  const [autoPlayingVnId, setAutoPlayingVnId] = useState<string | null>(null);
  const [autoPlayingVnProgress, setAutoPlayingVnProgress] = useState<number>(0);
  const autoVnAudioRef = useRef<HTMLAudioElement | null>(null);
  const voicePlaybackVersion = useRef(0);

  // Generation loading states
  const [isGenerating, setIsGenerating] = useState(false);
  const [isGeneratingSequel, setIsGeneratingSequel] = useState(false);

  // Stored conversations are user data, never automatically regenerated or replaced.
  useEffect(() => {
    let disposed = false;
    void getAllChatSessions().then(async stored => {
      if (disposed) return;
      const loaded = stored.length ? stored : DEFAULT_PRESET_SKITS;
      const requestedId = new URL(window.location.href).searchParams.get("story");
      const selected = loaded.find(story => story.id === requestedId) || loaded[0];
      setSessions(loaded);
      setActiveSessionId(selected.id);
      let restoredCount = selected.messages.length;
      try {
        const raw = sessionStorage.getItem("lvnchat-playhead");
        const saved = raw && JSON.parse(raw);
        if (saved?.id === selected.id && Number.isInteger(saved.count) && saved.count >= 0
          && (saved.count === 0 || selected.messages[saved.count - 1]?.id === saved.messageId)) restoredCount = saved.count;
      } catch { /* Storage is optional. */ }
      setVisibleCount(restoredCount);
      setStoriesLoaded(true);
      if (!stored.length) for (const session of loaded) await saveChatSession(session);
    }).catch(() => { if (!disposed) setAiError("Could not load saved chats. Your stored data has not been replaced."); });
    return () => { disposed = true; };
  }, []);

  useEffect(() => {
    if (!storiesLoaded) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("story") === activeSessionId) return;
    url.searchParams.set("story", activeSessionId);
    window.history.replaceState(window.history.state, "", url);
  }, [activeSessionId, storiesLoaded]);

  const sessionsRef = useRef(sessions);
  const selectedIdRef = useRef(activeSessionId);
  const liveRequestRef = useRef<{ id: string; controller: AbortController } | null>(null);
  useLayoutEffect(() => { sessionsRef.current = sessions; selectedIdRef.current = activeSessionId; }, [sessions, activeSessionId]);
  useEffect(() => () => liveRequestRef.current?.controller.abort(), []);

  const sourceSession =
    sessions.find((s) => s.id === activeSessionId) ||
    sessions[0] ||
    DEFAULT_PRESET_SKITS[0];
  const activeSession = useMemo(() => ({
    ...sourceSession,
    messages: sourceSession.messages.map((message) => ({
      ...message,
      isMe: message.senderId === sourceSession.povParticipantId,
    })),
  }), [sourceSession]);

  const activeLoop = sceneLoop?.storyId === activeSession.id ? sceneLoop : null;
  const loopBounds = useMemo(() => activeLoop ? resolveSceneRange(activeSession.messages, activeLoop) : null,
    [activeLoop, activeSession.messages]);

  const visibleMessages = useMemo(() => {
    return activeSession.messages.slice(0, visibleCount);
  }, [activeSession.messages, visibleCount]);

  useEffect(() => {
    if (!storiesLoaded) return;
    try { sessionStorage.setItem("lvnchat-playhead", JSON.stringify({
      id: activeSession.id, count: visibleCount, messageId: activeSession.messages[visibleCount - 1]?.id,
    })); } catch { /* Playback still works without session storage. */ }
  }, [storiesLoaded, activeSession, visibleCount]);

  const activeTypingMsg =
    isPlaying && isTypingVisible && visibleCount < activeSession.messages.length
      ? activeSession.messages[visibleCount]
      : null;

  const dismissToast = useCallback(() => {
    clearTimeout(toastTimer.current);
    setToastMsg("");
  }, []);

  const showToast = useCallback((message: string) => {
    clearTimeout(toastTimer.current);
    setToastMsg(message);
    toastTimer.current = setTimeout(dismissToast, 4500);
  }, [dismissToast]);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  // Stop any auto-playing voice note helper
  const stopAutoVoiceNote = useCallback(() => {
    voicePlaybackVersion.current += 1;
    if (autoVnAudioRef.current) {
      autoVnAudioRef.current.pause();
      autoVnAudioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setAutoPlayingVnId(null);
    setAutoPlayingVnProgress(0);
  }, []);

  // Trigger auto-playback of a voice note when it drops during story playback
  const triggerAutoVoiceNotePlayback = useCallback(
    async (msg: ChatMessage, speed: number, sound: boolean) => {
      stopAutoVoiceNote();
      const playbackVersion = voicePlaybackVersion.current;
      setAutoPlayingVnId(msg.id);
      setAutoPlayingVnProgress(0);

      const sender =
        activeSession.participants.find((p) => p.id === msg.senderId) ||
        activeSession.participants[0];
      if (!sender) return;

      const profile = resolveCharacterVoiceProfile(sender, activeSession.title);
      const emotion = msg.voiceEmotion || profile.defaultEmotion || "shouting";

      let audioUrl = msg.voiceAudioUrl;
      let engineUsed: "elevenlabs" | "gemini-tts" | "procedural-synth" =
        "elevenlabs";

      if (!audioUrl) {
        try {
          const res = await synthesizeCharacterVoiceNote({
            text: msg.voiceTranscript || msg.text || "Listen to me right now!",
            participant: sender,
            emotion,
            storyContextHint: activeSession.title,
          });
          if (playbackVersion !== voicePlaybackVersion.current) return;
          audioUrl = res.audioDataUrl;
          engineUsed = res.engineUsed;
          // Persist synthesized voice note on the message
          setSessions((prev) =>
            prev.map((s) =>
              s.id === activeSession.id
                ? {
                    ...s,
                    messages: s.messages.map((m) =>
                      m.id === msg.id
                        ? {
                            ...m,
                            voiceAudioUrl: res.audioDataUrl,
                            voiceDurationSec: res.durationSec,
                            voiceWaveform: res.waveform,
                          }
                        : m,
                    ),
                  }
                : s,
            ),
          );
        } catch (error) {
          if (playbackVersion !== voicePlaybackVersion.current) return;
          setAiError(error instanceof Error ? error.message : "Voice synthesis failed.");
        }
      }

      if (sound && audioUrl) {
        const audio = new Audio(audioUrl);
        audio.playbackRate = speed;
        autoVnAudioRef.current = audio;

        audio.ontimeupdate = () => {
          if (audio.duration) {
            setAutoPlayingVnProgress(
              Math.min(1, audio.currentTime / audio.duration),
            );
          }
        };
        audio.onended = () => {
          setAutoPlayingVnProgress(1);
          setAutoPlayingVnId(null);
          autoVnAudioRef.current = null;
        };
        void audio.play().catch(() => {
          if (playbackVersion === voicePlaybackVersion.current) stopAutoVoiceNote();
        });

        if (engineUsed === "procedural-synth") {
          speakWithBrowserFallbackIfNeeded(
            msg.voiceTranscript || msg.text,
            profile,
            emotion,
            speed,
          );
        }
      } else {
        // Animate progress visually even if muted
        const durMs = ((msg.voiceDurationSec || 5) * 1000) / speed;
        const start = performance.now();
        const anim = (now: number) => {
          if (playbackVersion !== voicePlaybackVersion.current) return;
          const prog = Math.min(1, (now - start) / durMs);
          setAutoPlayingVnProgress(prog);
          if (prog < 1) {
            requestAnimationFrame(anim);
          } else {
            setAutoPlayingVnId(null);
          }
        };
        requestAnimationFrame(anim);
      }
    },
    [activeSession.id, activeSession.participants, activeSession.title, stopAutoVoiceNote],
  );

  // Delivery checkmarks progression (respects authentic WhatsApp single-tick 'sent' state when blocked)
  const triggerReceiptProgression = useCallback(
    (msgId: string, speed = 1, staySingleTick = false) => {
      setReceiptMap((prev) => ({ ...prev, [msgId]: "sent" }));
      if (staySingleTick) return () => {};
      const t1 = setTimeout(
        () => {
          setReceiptMap((prev) => ({ ...prev, [msgId]: "delivered" }));
        },
        Math.round(seededJitter(msgId + "delivery", 180, 420) / speed),
      );
      const t2 = setTimeout(
        () => {
          setReceiptMap((prev) => ({ ...prev, [msgId]: "read" }));
        },
        Math.round(seededJitter(msgId + "seen", 1000, 1900) / speed),
      );
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
      };
    },
    [],
  );

  const playbackClock = useRef({ key: "", elapsed: 0 });
  const loopReceiptTimers = useRef(new Set<() => void>());
  const clearLoopReceipts = useCallback(() => {
    for (const cancel of loopReceiptTimers.current) cancel();
    loopReceiptTimers.current.clear();
  }, []);
  useEffect(() => clearLoopReceipts, [clearLoopReceipts]);
  const positionPlayback = useCallback((index: number, play = false) => {
    stopAutoVoiceNote();
    clearLoopReceipts();
    playbackClock.current = { key: "", elapsed: 0 };
    setIsPlaying(play);
    setVisibleCount(index);
    setIsTypingVisible(false);
    setAutoComposerText("");
  }, [clearLoopReceipts, stopAutoVoiceNote]);

  const playWholeStoryFrom = (index: number, play = false) => {
    setSceneLoop(null);
    positionPlayback(index, play);
  };

  const beginSceneLoop = (range: SceneRange) => {
    const bounds = resolveSceneRange(activeSession.messages, range);
    if (!bounds) return;
    setSceneLoop({ storyId: activeSession.id, ...range });
    positionPlayback(bounds.start, true);
  };

  const stopSceneLoop = () => {
    if (!activeLoop) return;
    setSceneLoop(null);
    positionPlayback(visibleCount);
  };

  const togglePlayback = () => {
    if (isPlaying) {
      stopAutoVoiceNote();
      setIsPlaying(false);
      setIsTypingVisible(false);
      setAutoComposerText("");
      return;
    }
    if (loopBounds && (visibleCount < loopBounds.start || visibleCount >= loopBounds.end)) {
      positionPlayback(loopBounds.start, true);
      return;
    }
    if (visibleCount >= activeSession.messages.length) positionPlayback(0, true);
    else setIsPlaying(true);
  };

  const playbackSettings = useRef({ speed: playSpeed, sound: soundEnabled });
  playbackSettings.current = { speed: playSpeed, sound: soundEnabled };

  useEffect(() => {
    if (!isPlaying) return;
    if (activeLoop && !loopBounds) {
      setSceneLoop(null);
      positionPlayback(Math.min(visibleCount, activeSession.messages.length));
      return;
    }
    if (loopBounds && visibleCount >= loopBounds.end) {
      const finalId = activeSession.messages[loopBounds.end - 1].id;
      const key = `loop:${activeSession.id}:${activeLoop?.firstId}:${finalId}`;
      if (playbackClock.current.key !== key) playbackClock.current = { key, elapsed: 0 };
      let last = performance.now();
      let frame = 0;
      const hold = (now: number) => {
        const delta = document.hidden ? 0 : Math.min(now - last, 100);
        last = now;
        playbackClock.current.elapsed += delta * playbackSettings.current.speed;
        if (canRepeatScene(playbackClock.current.elapsed, autoPlayingVnId === finalId)) {
          setReceiptMap(previous => {
            const next = { ...previous };
            for (const message of activeSession.messages.slice(loopBounds.start, loopBounds.end)) delete next[message.id];
            return next;
          });
          positionPlayback(loopBounds.start, true);
          return;
        }
        frame = requestAnimationFrame(hold);
      };
      frame = requestAnimationFrame(hold);
      return () => cancelAnimationFrame(frame);
    }
    const next = activeSession.messages[visibleCount];
    if (!next) {
      setIsPlaying(false);
      setIsTypingVisible(false);
      setAutoComposerText("");
      // Play ending sound effect if story has a special ending
      if (playbackSettings.current.sound) {
        if (activeSession.endingType === "low-battery") {
          playSoundEffect("low-battery-tone");
        } else if (activeSession.endingType === "incoming-call") {
          playSoundEffect("ringtone-pulse");
        } else if (
          activeSession.endingType === "blocked" ||
          activeSession.endingType === "to-be-continued"
        ) {
          playSoundEffect("vine-boom");
        }
      }
      return;
    }
    const prev = visibleCount ? activeSession.messages[visibleCount - 1] : null;
    const key =
      activeSession.id + ":" + visibleCount + ":" + JSON.stringify(next);
    if (playbackClock.current.key !== key)
      playbackClock.current = { key, elapsed: 0 };
    const timeline = createMessageTimeline(prev, next, visibleCount);
    let last = performance.now(),
      frame = 0;
    const tick = (now: number) => {
      const delta = document.hidden ? 0 : Math.min(now - last, 100);
      last = now;
      playbackClock.current.elapsed += delta * playbackSettings.current.speed;
      const state = sampleMessageTimeline(
        timeline,
        playbackClock.current.elapsed,
      );
      setIsTypingVisible(state.typing);
      setAutoComposerText(state.composerText);
      if (state.complete) {
        setIsTypingVisible(false);
        setAutoComposerText("");
        setVisibleCount((c) => c + 1);
        playbackClock.current = { key: "", elapsed: 0 };
        if (next.isMe) {
          const hasSubsequentIncoming = activeSession.messages
            .slice(visibleCount + 1)
            .some((m) => m.type === "chat" && !m.isMe);
          const staySingleTick =
            activeSession.endingType === "blocked" && !hasSubsequentIncoming;
          const cancelReceipt = triggerReceiptProgression(next.id, playbackSettings.current.speed, staySingleTick);
          if (loopBounds) loopReceiptTimers.current.add(cancelReceipt);
        }
        if (playbackSettings.current.sound) {
          playPlatformMessageSound(
            activeSession.platform || "whatsapp",
            next.type !== "chat"
              ? "system"
              : next.isMe
                ? "outgoing"
                : "incoming",
          );
          if (next.sfx && next.sfx !== "none") {
            playSoundEffect(next.sfx);
          }
        }
        if (next.mediaType === "voice-note") {
          void triggerAutoVoiceNotePlayback(
            next,
            playbackSettings.current.speed,
            playbackSettings.current.sound,
          );
        }
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [
    isPlaying,
    visibleCount,
    activeSession.id,
    activeSession.platform,
    activeSession.endingType,
    activeSession.messages,
    activeLoop,
    loopBounds,
    autoPlayingVnId,
    positionPlayback,
    triggerReceiptProgression,
    triggerAutoVoiceNotePlayback,
  ]);

  const handleSelectSession = (id: string, start?: number) => {
    setPerspectiveId("");
    setSceneLoop(null);
    clearLoopReceipts();
    liveRequestRef.current?.controller.abort();
    liveRequestRef.current = null;
    setIsAiThinking(false);
    selectedIdRef.current = id;
    stopAutoVoiceNote();
    playbackClock.current = { key: "", elapsed: 0 };
    setActiveSessionId(id);
    setReplyingTo(null);
    setDraftMessage("");
    setAutoComposerText("");
    setVisibleCount(start ?? sessionsRef.current.find((s) => s.id === id)?.messages.length ?? 0);
    setIsTypingVisible(false);
    setIsPlaying(false);
  };

  const handleDeleteSession = async (id: string) => {
    if (liveRequestRef.current?.id === id) { liveRequestRef.current.controller.abort(); liveRequestRef.current = null; setIsAiThinking(false); }
    stopAutoVoiceNote();
    await deleteChatSession(id);
    const remaining = sessions.filter((s) => s.id !== id);
    setSessions(remaining);
    if (activeSessionId === id && remaining.length > 0) {
      setActiveSessionId(remaining[0].id);
      setVisibleCount(remaining[0].messages.length);
      setIsPlaying(false);
      setReplyingTo(null);
      setDraftMessage("");
    }
    showToast("Conversation deleted.");
  };

  // Generate a validated story with the selected provider.
  const handleGenerate = async (
    prompt: string,
    genre: string,
    messageCount: number,
    chatType: "auto" | "direct" | "group" = "auto",
    includeVoiceNotes = false,
    direction?: Parameters<typeof generateSkitWithGemini>[0]["direction"],
    plannedParts = 1,
  ) => {
    if (isGenerating) return false;
    setAiError("");
    setIsGenerating(true);
    try {
      const newSession = await generateSkitWithGemini({
        prompt,
        genre: genre as
          | "comedy"
          | "tech"
          | "banks"
          | "mental-health"
          | "landlord"
          | "general",
        messageCount,
        chatType,
        includeVoiceNotes,
        direction,
      });
      newSession.plannedParts = plannedParts;
      newSession.participants = await Promise.all(newSession.participants.map(async person => {
        const brand = await autoResolveParticipantBrand(person);
        return brand.matched ? {
          ...person,
          avatarKey: brand.avatarKey,
          color: brand.color || person.color,
          badge: brand.badge || person.badge,
        } : person;
      }));
      const cast = new Map(newSession.participants.map(person => [person.id, person]));
      const lines = new Map(newSession.messages.map(message => [message.id, message]));
      newSession.messages = newSession.messages.map(message => {
        const sender = cast.get(message.senderId);
        const targetId = message.replyTo?.targetId;
        const quotedLine = targetId ? lines.get(targetId) : undefined;
        const quoted = quotedLine && cast.get(quotedLine.senderId);
        return sender ? {
          ...message,
          color: sender.color,
          badge: sender.badge,
          replyTo: message.replyTo && quoted ? { ...message.replyTo, color: quoted.color } : message.replyTo,
        } : message;
      });
      await saveChatSession(newSession);
      setSessions((prev) => [newSession, ...prev]);
      handleSelectSession(newSession.id);
      positionPlayback(0);
      setPerspectiveId(newSession.id);
      showToast(
        `Generated with ${newSession.generation?.provider || "AI"}: ${newSession.isGroup ? "Group Chat" : "1-on-1 Chat"}: "${newSession.title}" (${newSession.messages.length} messages)!`,
      );
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Generation failed.";
      setAiError(msg);
      return false;
    } finally {
      setIsGenerating(false);
    }
  };

  const partWrite = useRef(false);
  const saveConnectedChats = async (changes: ChatSession[]) => {
    await saveChatSessions(changes);
    const byId = new Map(changes.map(chat => [chat.id, chat]));
    sessionsRef.current = [...changes, ...sessionsRef.current.filter(chat => !byId.has(chat.id))];
    setSessions(sessionsRef.current);
  };

  const handleGenerateSequel = async (input: string | PartOptions = "") => {
    if (partWrite.current) return false;
    const options: PartOptions = typeof input === "string" ? { format: "continue", count: 24, note: input, generate: true } : input;
    const all = sessionsRef.current;
    const series = storyParts(all, sourceSession);
    const parent = series.at(-1) || sourceSession;
    const owner = parent.participants.find(person => person.id === parent.povParticipantId);
    if (!owner) return false;
    partWrite.current = true;
    setAiError("");
    setIsGeneratingSequel(true);
    try {
      const previousThreads = privateThreads(all, parent);
      const roster = [...new Map([parent, ...previousThreads].flatMap(chat => chat.participants).map(person => [person.id, person])).values()];
      const contacts = roster.filter(person => person.id !== owner.id);
      const inbox = options.format === "inbox";
      const isGroup = options.format === "group" || options.format === "continue" && parent.isGroup;
      const contact = contacts.find(person => person.id === options.contactId) || contacts[0];
      if (!isGroup && !contact) throw new Error("Add another character before creating the next part.");
      const cast = isGroup ? roster.slice(0, 8) : [owner, contact!];
      if (isGroup && cast.length < 3 && !options.generate) {
        const used = new Set(cast.map(person => person.name.toLowerCase()));
        let name = "Guest";
        while (used.has(name.toLowerCase())) name += " 2";
        cast.push({ id: crypto.randomUUID(), name, color: "#555", avatarType: "procedural-logo" });
      }
      const common = { parentChatId: parent.id, partNumber: series.length + 1, plannedParts: Math.max(series.length + 1, series[0]?.plannedParts || 1), updatedAt: Date.now() };
      const blankPart = (participants: Participant[], title: string): ChatSession => ({
        ...parent, ...common, id: crypto.randomUUID(), title, participants,
        povParticipantId: owner.id, isGroup: participants.length >= 3, messages: [], endingType: "none", endingCallerName: undefined,
        continuityMemory: undefined, generation: undefined, inboxFolder: false, inboxPartId: undefined, createdAt: Date.now(),
      });
      const title = isGroup ? partTitle(parent.title) : contact!.name;
      const generated = options.generate
        ? await generateSequelPart(parent, all, options.note, parent.messages.some(line => line.mediaType === "voice-note"), undefined,
          { chatType: isGroup ? "group" : "direct", cast, count: Math.max(options.count, isGroup ? 3 : 2, cast.length) })
        : blankPart(cast, title);
      const next = { ...generated, ...common, partLabel: options.label?.trim(), branchOrigin: undefined, inboxCue: undefined, inboxPartId: undefined, inboxFolder: inbox };
      const threads = inbox ? contacts.filter(person => person.id !== contact?.id).map(person => ({
        ...blankPart([owner, person], person.name), inboxPartId: next.id,
      })) : [];
      await saveConnectedChats([next, ...threads]);
      handleSelectSession(next.id, 0);
      if (next.messages.length) setPerspectiveId(next.id);
      showToast(`Part ${next.partNumber} added.`);
      return true;
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Sequel generation failed.";
      setAiError(msg);
      return false;
    } finally {
      partWrite.current = false;
      setIsGeneratingSequel(false);
    }
  };

  const handlePartOrder = async (ids: string[]) => {
    if (partWrite.current) return;
    const all = sessionsRef.current;
    const parts = storyParts(all, sourceSession);
    if (ids.length !== parts.length || ids.some(id => !parts.some(part => part.id === id))) return;
    partWrite.current = true;
    try {
      await saveConnectedChats(reorderStoryParts(ids.map(id => parts.find(part => part.id === id)!), all));
      showToast("Part order and continuation links updated.");
    } catch { showToast("Could not save the new part order."); }
    finally { partWrite.current = false; }
  };

  const draftInboxThread = async () => {
    const thread = sourceSession;
    const all = sessionsRef.current;
    const parent = all.find(chat => chat.id === thread.parentChatId);
    if (!parent || thread.messages.length || partWrite.current) return;
    partWrite.current = true;
    setIsGeneratingSequel(true); setAiError("");
    try {
      const result = await generateSequelPart(parent, all, "Open this character’s private thread after the last part.", false, undefined,
        { chatType: "direct", cast: thread.participants, count: 10, povId: thread.povParticipantId });
      const latest = sessionsRef.current.find(chat => chat.id === thread.id);
      if (!latest || latest.messages.length) throw new Error("The thread changed. Your existing dialogue was kept.");
      await saveConnectedChats([{ ...latest, messages: result.messages, generation: result.generation, endingType: result.endingType }]);
      if (selectedIdRef.current === thread.id) { positionPlayback(0); setPerspectiveId(thread.id); }
    } catch (error) { setAiError(error instanceof Error ? error.message : "Could not generate this thread."); }
    finally { setIsGeneratingSequel(false); partWrite.current = false; }
  };

  const handleInjectUserPersona = async (
    name: string,
    avatarDataUrl?: string,
  ) => {
    const original = sessionsRef.current.find(item => item.id === selectedIdRef.current);
    if (!original) return;
    const chat = atPlayhead(original);
    if (!chat?.isGroup || liveRequestRef.current) return;
    if (chat.participants.some(person => person.name.trim().toLowerCase() === name.toLowerCase())) {
      showToast("That name is already in the group. Choose a different name.");
      return;
    }
    const userPersonaId = crypto.randomUUID();
    const newParticipant: Participant = {
      id: userPersonaId,
      name,
      badge: name.slice(0, 2).toUpperCase(),
      color: "#00A884",
      avatarType: avatarDataUrl ? "custom-image" : "procedural-logo",
      avatarDataUrl,
      isUserPersona: true,
      voiceProfile: resolveCharacterVoiceProfile({ name }, activeSession.title),
    };

    const joinSystemMsg: ChatMessage = {
      id: `sys-join-${Date.now()}`,
      type: "system",
      senderId: userPersonaId,
      senderName: "System",
      text: `${name} joined the group`,
      time: nextMessageTime(chat.messages.at(-1)?.time),
      isMe: false,
    };

    const updatedSession: ChatSession = {
      ...chat,
      participants: [...chat.participants, newParticipant],
      povParticipantId: userPersonaId,
      endingType: "none",
      endingCallerName: undefined,
      updatedAt: Date.now(),
      messages: [
        ...chat.messages,
        joinSystemMsg,
      ],
    };

    const controller = new AbortController();
    const request = { id: chat.id, controller };
    liveRequestRef.current = request;
    setIsAiThinking(true);
    try {
      await saveConnectedChats([updatedSession]);
      if (controller.signal.aborted) return;
      if (chat.id !== original.id) {
        liveRequestRef.current = null;
        handleSelectSession(chat.id, updatedSession.messages.length);
        liveRequestRef.current = request;
        setIsAiThinking(true);
      }
      positionPlayback(updatedSession.messages.length);
      setLiveRepliesEnabled(true);
      showToast(`You joined as ${name}.`);
      if (!getStoredGeminiApiKey()) return;
      const result = await generateLiveTurn(updatedSession, joinSystemMsg, sessionsRef.current, controller.signal);
      if (controller.signal.aborted) return;
      const latest = sessionsRef.current.find(item => item.id === chat.id);
      const joined = latest && applyLiveResult(latest, updatedSession, result.messages, result.memory);
      if (joined) {
        await saveConnectedChats([joined]);
        if (selectedIdRef.current === chat.id) positionPlayback(updatedSession.messages.length, true);
      }
    } catch (error) {
      if (!controller.signal.aborted) setAiError(error instanceof Error ? error.message : "Could not complete the group join.");
    } finally {
      if (liveRequestRef.current === request) { liveRequestRef.current = null; setIsAiThinking(false); }
    }
  };

  function atPlayhead(chat: ChatSession, count = visibleCount) {
    if (count >= chat.messages.length) return chat;
    return branchAtMessage(chat, chat.messages[count - 1]?.id ?? null);
  }
  const takeOver = async (count = visibleCount) => {
    if (partWrite.current || liveRequestRef.current) return;
    const branch = atPlayhead(sourceSession, count);
    setIsPlaying(false);
    if (branch.id !== sourceSession.id) {
      partWrite.current = true;
      try {
        await saveConnectedChats([branch]);
        if (selectedIdRef.current !== sourceSession.id) return;
        handleSelectSession(branch.id, branch.messages.length);
      } catch { showToast("Could not save the takeover. Try again."); return; }
      finally { partWrite.current = false; }
    }
    positionPlayback(branch.messages.length);
    setLiveRepliesEnabled(true);
    requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>('.fixed-preview textarea[aria-label="Preview message"]')?.focus());
  };

  // Send Manual Text Message or Quoted Reply
  const handleManualSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draftMessage.trim();
    if (!text || liveRequestRef.current) return;

    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const povParticipant =
      activeSession.participants.find(
        (p) => p.id === activeSession.povParticipantId,
      ) || activeSession.participants[0];

    const newMsg: ChatMessage = {
      id: `user-msg-${crypto.randomUUID()}`,
      type: "chat",
      senderId: povParticipant.id,
      senderName: povParticipant.name,
      color: povParticipant.color,
      badge: povParticipant.badge,
      text,
      time: timeStr,
      isMe: true,
      replyTo: replyingTo
        ? {
            targetId: replyingTo.id,
            senderName: replyingTo.senderName,
            text: replyingTo.text,
            color: replyingTo.color || "#00a884",
          }
        : undefined,
    };

    await appendUserMessageAndTriggerAi(newMsg, povParticipant);
  };

  async function saveMediaChat(chat: ChatSession) {
    if (liveRequestRef.current?.id === chat.id) {
      liveRequestRef.current.controller.abort();
      liveRequestRef.current = null;
      setIsAiThinking(false);
    }
    await saveChatSession(chat);
    sessionsRef.current = sessionsRef.current.map(item => item.id === chat.id ? chat : item);
    setSessions(sessionsRef.current);
    if (selectedIdRef.current === chat.id) playWholeStoryFrom(chat.messages.length);
  }

  const openChatImage = (message?: ChatMessage) => {
    setIsPlaying(false);
    stopAutoVoiceNote();
    setImageTarget({ sessionId: sourceSession.id, message, caption: message ? undefined : draftMessage.trim() });
  };

  async function attachChatImage(target: ChatImageTarget, draft: ChatImageDraft) {
    const chat = sessionsRef.current.find(item => item.id === target.sessionId);
    if (!chat) throw new Error("The chat is no longer available.");
    const sender = chat.participants.find(person => person.id === draft.senderId);
    if (!sender) throw new Error("The selected sender is no longer in the chat.");
    const attachment = { mediaType: "image" as const, mediaUrl: draft.dataUrl, text: draft.caption, imageIdea: undefined };
    let messages: ChatMessage[];
    if (target.message) {
      const original = chat.messages.find(item => item.id === target.message?.id);
      if (!original || original.type !== "chat" || original.mediaType === "voice-note") {
        throw new Error("The selected line can no longer receive a photo.");
      }
      messages = chat.messages.map(item => item.id === original.id ? { ...item, ...attachment } : item);
    } else {
      const quoted = replyingTo && chat.messages.find(line => line.id === replyingTo.id);
      const replyTo = quoted ? { targetId: quoted.id, senderName: quoted.senderName, text: quoted.text, color: quoted.color } : undefined;
      const line: ChatMessage = {
        id: crypto.randomUUID(), type: "chat", senderId: sender.id, senderName: sender.name, color: sender.color, badge: sender.badge,
        time: nextMessageTime(chat.messages.at(-1)?.time), isMe: sender.id === chat.povParticipantId, replyTo, ...attachment,
      };
      if (draft.askForReply && liveRepliesEnabled && line.isMe && selectedIdRef.current === chat.id) {
        if (liveRequestRef.current) throw new Error("Wait for the current live reply to finish.");
        setImageTarget(null);
        void appendUserMessageAndTriggerAi(line, sender);
        return;
      }
      messages = [...chat.messages, line];
    }
    await saveMediaChat({ ...chat, messages, updatedAt: Date.now() });
    if (!target.message && selectedIdRef.current === chat.id) { setDraftMessage(""); setReplyingTo(null); }
    setImageTarget(null);
    showToast(target.message ? "Image attached." : "Image sent to the chat.");
  }

  // Send Manual Expressive Human Voice Note from Preview Stage
  const handleManualSendVoiceNote = async (
    text: string,
    emotion: VoiceEmotion,
  ) => {
    if (liveRequestRef.current || isAiThinking) return;
    setIsAiThinking(true);
    try {
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const povParticipant =
      activeSession.participants.find(
        (p) => p.id === activeSession.povParticipantId,
      ) || activeSession.participants[0];

    showToast(
      `Synthesizing ${povParticipant.name}'s ${VOICE_EMOTION_META[emotion].label} voice note...`,
    );

    const synth = await synthesizeCharacterVoiceNote({
      text,
      participant: povParticipant,
      emotion,
      storyContextHint: activeSession.title,
    });

    const newMsg: ChatMessage = {
      id: `user-vn-${crypto.randomUUID()}`,
      type: "chat",
      senderId: povParticipant.id,
      senderName: povParticipant.name,
      color: povParticipant.color,
      badge: povParticipant.badge,
      text,
      time: timeStr,
      isMe: true,
      mediaType: "voice-note",
      voiceEmotion: synth.emotion,
      voiceAudioUrl: synth.audioDataUrl,
      voiceDurationSec: synth.durationSec,
      voiceWaveform: synth.waveform,
      voiceTranscript: synth.transcript,
      replyTo: replyingTo
        ? {
            targetId: replyingTo.id,
            senderName: replyingTo.senderName,
            text: replyingTo.text,
            color: replyingTo.color || "#00a884",
          }
        : undefined,
    };

    if (soundEnabled) {
      const audio = new Audio(synth.audioDataUrl);
      void audio.play();
      if (synth.engineUsed === "procedural-synth") {
        const profile = resolveCharacterVoiceProfile(
          povParticipant,
          activeSession.title,
        );
        speakWithBrowserFallbackIfNeeded(
          synth.transcript,
          profile,
          synth.emotion,
        );
      }
    }

    await appendUserMessageAndTriggerAi(newMsg, povParticipant);
    } catch (error) {
      setAiError(error instanceof Error ? error.message : "Voice synthesis failed.");
    } finally { setIsAiThinking(false); }

  };

  const appendUserMessageAndTriggerAi = async (
    newMsg: ChatMessage,
    _povParticipant: Participant,
    retry = false,
  ) => {
    // Synchronous lock covers double submits before React can render disabled controls.
    if (liveRequestRef.current) { showToast("Please wait for the current reply."); return; }
    const current = sessionsRef.current.find(s => s.id === activeSession.id);
    if (!current || selectedIdRef.current !== current.id) return;
    const controller = new AbortController();
    const request = { id: current.id, controller };
    liveRequestRef.current = request;
    setIsAiThinking(true);
    setAiError("");
    try {
      // Append to the complete script, never truncate it to the playback cursor.
      const updatedSession = retry ? current : appendUserTurn(current, newMsg);
      await saveChatSession(updatedSession);
      if (controller.signal.aborted) return;
      sessionsRef.current = sessionsRef.current.map(s => s.id === current.id ? updatedSession : s);
      setSessions(sessionsRef.current);
      setVisibleCount(updatedSession.messages.length);
      setDraftMessage(""); setReplyingTo(null); setIsPlaying(false);
      setIsTypingVisible(false); setAutoComposerText("");
      triggerReceiptProgression(newMsg.id, 1);
      if (soundEnabled) playPlatformMessageSound(current.platform || "whatsapp", "outgoing");
      if (!liveRepliesEnabled || controller.signal.aborted) return;
      const result = await generateLiveTurn(updatedSession, newMsg, sessionsRef.current, controller.signal);
      if (controller.signal.aborted) return;
      const latest = sessionsRef.current.find(s => s.id === current.id);
      const merged = latest && applyLiveResult(latest, updatedSession, result.messages, result.memory);
      if (!merged) { showToast("The chat changed while AI was responding. The outdated reply was discarded."); return; }
      const finalSession = { ...merged, generation: result.generation };
      await saveChatSession(finalSession);
      sessionsRef.current = sessionsRef.current.map(s => s.id === current.id ? finalSession : s);
      setSessions(sessionsRef.current);
      if (selectedIdRef.current === current.id) setIsPlaying(true);
    } catch (error) {
      if (!controller.signal.aborted) setAiError(error instanceof Error ? error.message : "Reply failed. Your message is saved.");
    } finally {
      if (liveRequestRef.current === request) { liveRequestRef.current = null; setIsAiThinking(false); }
    }
  };

  const openThread = async (id: string) => {
    const thread = sessionsRef.current.find(chat => chat.id === id);
    if (thread?.inboxCue && !thread.inboxCue.opened) {
      try { await saveConnectedChats([{ ...thread, inboxCue: { ...thread.inboxCue, opened: true } }]); }
      catch { showToast("Could not mark the thread as read."); }
    }
    handleSelectSession(id);
  };
  const incoming = sourceSession.isGroup && sessions.find(chat => chat.inboxPartId === sourceSession.id && chat.inboxCue && !chat.inboxCue.opened
    && visibleMessages.some(line => line.id === chat.inboxCue?.messageId));
  const displayedComposerText = draftMessage || autoComposerText;

  if (!storiesLoaded && !aiError) return <BootScreen label="Opening your workspace…" />;

  return (
    <>
      <Studio
        session={sourceSession}
        sessions={sessions}
        onSelect={id => void openThread(id)}
        onDemo={async () => {
          const [group, dm] = receiptStory();
          try { await saveConnectedChats([group, dm]); handleSelectSession(group.id, 0); setPerspectiveId(group.id); return true; }
          catch { showToast("Could not save the sample story."); return false; }
        }}
        onDelete={handleDeleteSession}
        onGenerate={handleGenerate}
        onSequel={handleGenerateSequel}
        onReturnToOriginal={handleSelectSession}
        onRepair={async (snapshot, index, text) => {
          const latest = sessionsRef.current.find(chat => chat.id === snapshot.id);
          const original = snapshot.messages[index];
          if (!latest || latest.messages.find(line => line.id === original.id) !== original) throw new Error("The line changed. Review it again.");
          const messages = latest.messages.map(line => line.id === original.id
            ? { ...line, text, forwarded: false, replyTo: undefined, forwardedFromId: undefined } : line);
          await saveConnectedChats([{...latest, messages, continuityMemory: undefined, updatedAt: Date.now()}]);
        }}
        onPartOrder={handlePartOrder}
        onDraftThread={draftInboxThread}
        onExportParts={() => {
          const scenes = storyParts(sessions, sourceSession).flatMap(part => {
            const threads = privateThreads(sessions, part);
            return [part, ...threads.filter(thread => thread.id !== part.id)].filter(chat => chat.messages.length);
          });
          if (!scenes.length) return showToast("Add a message before exporting your parts.");
          if (scenes.length > EPISODE_SCENE_LIMIT) return showToast(`Episode exports support up to ${EPISODE_SCENE_LIMIT} chats. Select scenes in Episode Studio.`);
          setExportEpisode(scenes.reduce(addEpisodeChat, { ...newEpisode(), title: partTitle(scenes[0].title) }));
          setIsPlaying(false);
          setEpisodeStudioOpen(true);
        }}
        onTakeOver={() => void takeOver()}
        onInject={handleInjectUserPersona}
        generationError={aiError}
        generating={isGenerating}
        sequelGenerating={isGeneratingSequel}
        onUpdate={(updated, keepPlayback) => {
          setSessions((prev) =>
            prev.map((s) => (s.id === updated.id ? updated : s)),
          );
          if (!keepPlayback) playWholeStoryFrom(updated.messages.length);
          void saveChatSession(updated).catch(() =>
            showToast(
              "Could not save changes. Export a backup to keep your work.",
            ),
          );
        }}
        onImport={(session) => {
          setSessions((prev) => [
            session,
            ...prev.filter((s) => s.id !== session.id),
          ]);
          setActiveSessionId(session.id);
          setVisibleCount(session.messages.length);
          setIsPlaying(false);
          void saveChatSession(session).catch(() =>
            showToast("Imported, but could not save locally."),
          );
        }}
        onForward={setForwardSource}
        onImage={openChatImage}
        onEpisodes={() => {
          setExportEpisode(null);
          playWholeStoryFrom(visibleCount);
          setEpisodeStudioOpen(true);
        }}
        onExport={() => setIsExportModalOpen(true)}
        onSettings={() => setIsApiKeyModalOpen(true)}
        onToast={showToast}
        viewMode={viewMode}
        setViewMode={setViewMode}
        darkMode={darkMode}
        setDarkMode={setDarkMode}
        playing={isPlaying}
        onPlay={togglePlayback}
        onRestart={() => positionPlayback(loopBounds?.start ?? 0)}
        loop={loopBounds ? activeLoop : null}
        onLoop={beginSceneLoop}
        onStopLoop={stopSceneLoop}
        visibleCount={visibleCount}
        onBranch={async (messageId) => {
          const source = activeSession;
          try {
            const branch = branchAtMessage(source, messageId);
            await saveChatSession(branch);
            sessionsRef.current = [branch, ...sessionsRef.current];
            setSessions(sessionsRef.current);
            if (selectedIdRef.current === source.id) {
              handleSelectSession(branch.id);
              setVisibleCount(branch.messages.length);
              setAiError("");
            }
            showToast("Branch saved. Continue the conversation from this line.");
          } catch (error) {
            showToast(error instanceof Error ? error.message : "Could not save the branch.");
          }
        }}
        onSeek={playWholeStoryFrom}
        onPlayFrom={(index) => playWholeStoryFrom(index, true)}
        speed={playSpeed}
        setSpeed={setPlaySpeed}
        sound={soundEnabled}
        setSound={setSoundEnabled}
        liveReplies={liveRepliesEnabled}
        setLiveReplies={setLiveRepliesEnabled}
        preview={(commit, openWallpaper) => (
          <WhatsAppStage
            playing={isPlaying}
            onError={showToast}
            key={activeSession.id}
            onOpenWallpaper={openWallpaper}
            onChangeScript={commit}
            onPauseEdit={() => { setIsPlaying(false); stopAutoVoiceNote(); }}
            onRehearse={index => playWholeStoryFrom(index, true)}
            session={activeSession}
            visibleMessages={visibleMessages}
            typingMsg={activeTypingMsg}
            composerText={displayedComposerText}
            onComposerTextChange={setDraftMessage}
            onSendMessage={handleManualSend}
            onSendVoiceNote={handleManualSendVoiceNote}
            onImage={openChatImage}
            onUpdateMessage={(id, patch) => commit(sourceSession.messages.map(m => m.id === id ? { ...m, ...patch } : m))}
            replyingTo={replyingTo}
            onStartReply={setReplyingTo}
            onInspect={(id, mode) => { setIsPlaying(false); setDetail({ id, mode }); }}
            incomingName={incoming ? incoming.title : undefined}
            onOpenIncoming={() => { if (incoming) void openThread(incoming.id); }}
            onReturnToGroup={sourceSession.inboxCue && sourceSession.inboxPartId ? () => {
              const group = sessions.find(chat => chat.id === sourceSession.inboxPartId);
              if (group) handleSelectSession(group.id, group.messages.findIndex(line => line.id === sourceSession.inboxCue?.messageId) + 1);
            } : undefined}
            onTakeOverAt={count => void takeOver(count)}
            onForward={setForwardSource}
            onCancelReply={() => setReplyingTo(null)}
            autoPlayingVnId={autoPlayingVnId}
            autoPlayingVnProgress={autoPlayingVnProgress}
            autoReply={
              isPlaying &&
              activeSession.messages[visibleCount]?.isMe &&
              activeSession.messages[visibleCount]?.replyTo
                ? activeSession.messages.find(
                    (m) =>
                      m.id ===
                      activeSession.messages[visibleCount].replyTo?.targetId,
                  ) || null
                : null
            }
            onReact={(id, emoji) => {
              const updated = {
                ...activeSession,
                messages: activeSession.messages.map((m) =>
                  m.id === id
                    ? {
                        ...m,
                        reactions: m.reactions?.includes(emoji)
                          ? m.reactions.filter((r) => r !== emoji)
                          : [...(m.reactions || []), emoji],
                      }
                    : m,
                ),
              };
              setSessions((prev) =>
                prev.map((s) => (s.id === updated.id ? updated : s)),
              );
              void saveChatSession(updated).catch(() =>
                showToast("Could not save reaction."),
              );
            }}
            receiptMap={receiptMap}
            viewMode={viewMode}
            darkMode={darkMode}
            isAiThinking={isAiThinking}
          />
        )}
      />
      <div className="workspace-notifications">
        {aiError && !isGenerating && (
          <aside className="workspace-notice notice-error">
            <CircleAlert size={18} className="notice-icon" aria-hidden="true" />
            <div className="notice-content">
              <p role="alert">{aiError}</p>
              <div className="notice-actions">
                <button onClick={() => setIsApiKeyModalOpen(true)}>AI settings</button>
                {activeSession.messages.at(-1)?.isMe && <button disabled={isAiThinking} onClick={() => {
                  const message = activeSession.messages.at(-1)!;
                  const speaker = activeSession.participants.find(person => person.id === message.senderId);
                  if (speaker) void appendUserMessageAndTriggerAi(message, speaker, true);
                }}>Retry reply</button>}
              </div>
            </div>
            <button className="notice-close" aria-label="Dismiss AI error" onClick={() => setAiError("")}>
              <X size={16} />
            </button>
          </aside>
        )}
        {toastMsg && (
          <div className="workspace-notice">
            <Bell size={17} className="notice-icon" aria-hidden="true" />
            <p role="status" className="notice-content">{toastMsg}</p>
            <button className="notice-close" aria-label="Dismiss notification" onClick={dismissToast}>
              <X size={16} />
            </button>
          </div>
        )}
      </div>
      {detail && <MessageEvidenceDialog key={detail.id} chats={sessions} chat={sourceSession} messageId={detail.id} mode={detail.mode}
        onClose={() => setDetail(null)} onJump={(id, count) => { setDetail(null); handleSelectSession(id, count); }}
        onSchedule={async (contactId, text) => {
          const chat = sessionsRef.current.find(item => item.id === sourceSession.id);
          const owner = chat?.participants.find(person => person.id === chat.povParticipantId);
          const contact = chat?.participants.find(person => person.id === contactId);
          const trigger = chat?.messages.find(line => line.id === detail.id);
          if (!chat || !owner || !contact || !trigger) throw new Error("The source message or cast changed.");
          const thread: ChatSession = { id: crypto.randomUUID(), title: contact.name, participants: [owner, contact],
            platform: chat.platform, isGroup: false, povParticipantId: owner.id, partNumber: chat.partNumber, endingType: "none",
            parentChatId: chat.id, inboxPartId: chat.id, inboxCue: { messageId: trigger.id, opened: false },
            createdAt: Date.now(), updatedAt: Date.now(), messages: [{ id: crypto.randomUUID(), senderId: contact.id,
              type: "chat", senderName: contact.name, text, time: trigger.time, isMe: false, color: contact.color }] };
          await saveConnectedChats([thread]); setDetail(null); showToast("Private message scheduled.");
        }} />}
      {forwardSource && <MessageForwardDialog message={forwardSource} chats={sessions} currentId={sourceSession.id}
        onClose={() => setForwardSource(null)} onForward={async (id, senderId, time, openChat) => {
          const target = sessionsRef.current.find(chat => chat.id === id);
          const sender = target?.participants.find(person => person.id === senderId);
          if (!target || !sender) throw new Error("The destination chat changed.");
          const message = forwardedMessage(forwardSource, sender, time, target.povParticipantId);
          const cueIndex = sourceSession.inboxPartId === target.id && sourceSession.inboxCue
            ? target.messages.findIndex(line => line.id === sourceSession.inboxCue?.messageId) : -1;
          const destination = cueIndex >= 0 && cueIndex + 1 < target.messages.length
            ? branchAtMessage(target, target.messages[cueIndex].id) : target;
          const updated = { ...destination, messages: [...destination.messages, message], updatedAt: Date.now() };
          if (destination.id !== target.id) await saveConnectedChats([updated]);
          else await saveMediaChat(updated);
          if (openChat && selectedIdRef.current !== updated.id) {
            handleSelectSession(updated.id);
            setVisibleCount(updated.messages.length);
          }
          setForwardSource(null);
          showToast(destination.id === target.id ? `Forwarded to ${target.title}.` : "Forwarded at this moment in a new branch.");
        }} />}
      {perspectiveId === sourceSession.id && <PerspectiveDialog
        person={sourceSession.participants.find(person => person.id === sourceSession.povParticipantId) || sourceSession.participants[0]}
        group={sourceSession.isGroup}
        onClose={() => { setPerspectiveId(""); positionPlayback(sourceSession.messages.length); }}
        onWatch={() => { setPerspectiveId(""); positionPlayback(0, true); }}
        onTakeOver={() => { setPerspectiveId(""); takeOver(); }}
        onJoin={name => { setPerspectiveId(""); void handleInjectUserPersona(name); }}
      />}
      {imageTarget && (() => {
        const chat = sessions.find(item => item.id === imageTarget.sessionId);
        return chat && <ChatImageDialog target={imageTarget} chat={chat} allowReply={liveRepliesEnabled} onClose={() => setImageTarget(null)}
          onAttach={draft => attachChatImage(imageTarget, draft)} />;
      })()}
      {episodeStudioOpen && (
        <EpisodeStudio initialEpisode={exportEpisode}
          chats={sessions}
          activeChatId={sourceSession.id}
          darkMode={darkMode}
          viewMode={viewMode}
          onClose={() => setEpisodeStudioOpen(false)}
          onChat={id => { handleSelectSession(id); setEpisodeStudioOpen(false); }}
          onPublished={generated => setSessions(previous => [...generated, ...previous])}
        />
      )}
      <ExportModal
        key={activeSession.id}
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        session={activeSession}
        viewMode={viewMode}
        darkMode={darkMode}
        onToast={showToast}
        onPersistVoices={(patches) => {
          const byId = new Map(patches.map((p) => [p.id, p]));
          const updated: ChatSession = {
            ...activeSession,
            updatedAt: Date.now(),
            messages: activeSession.messages.map((m) => {
              const patch = byId.get(m.id);
              return patch ? { ...m, ...patch } : m;
            }),
          };
          setSessions((prev) =>
            prev.map((s) => (s.id === updated.id ? updated : s)),
          );
          void saveChatSession(updated);
        }}
      />
      <ApiKeyModal
        isOpen={isApiKeyModalOpen}
        onClose={() => setIsApiKeyModalOpen(false)}
        onSaved={() => showToast("AI & ElevenLabs settings saved.")}
      />
    </>
  );
}
