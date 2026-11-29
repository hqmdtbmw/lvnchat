import { wallpaperPatternStyle, wallpaperSettings } from "../core/wallpaper";
import { Modal } from "./Modal";
import { BubbleEditor } from "./BubbleEditor";
import { Select } from "./Select";
import { SnakeSelfieIllustration } from "./SnakeSelfieIllustration";
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import {
  ArrowLeft,
  Video,
  Phone,
  MoreVertical,
  Smile,
  Paperclip,
  ImagePlus,
  Mic,
  Send,
  Lock,
  Search,
  Check,
  CheckCheck,
  Reply,
  X,
  Users,
  Signal,
  Wifi,
  BatteryFull,
  BatteryWarning,
  MessageSquare,
  ChevronDown,
  Play,
  Pause,
  Loader2,
  PhoneOff,
  Sparkles,
  Plus,
  Forward,
} from "lucide-react";
import type { ChatMessage, ChatSession, VoiceEmotion } from "../types/chat";
import { BrandAvatar } from "../core/brandLogoEngine";
import {
  computeEmotionWaveform,
  resolveCharacterVoiceProfile,
  speakWithBrowserFallbackIfNeeded,
  synthesizeCharacterVoiceNote,
  VOICE_EMOTION_META,
} from "../core/voiceEngine";
import "./whatsapp.css";
import { chatLook, conversationSubtitle, messageClock, readableChatAccent, startsMessageBurst, voiceClock } from "../core/chatLook";

interface WhatsAppStageProps {
  playing: boolean;
  onError: (message: string) => void;
  session: ChatSession;
  visibleMessages: ChatMessage[];
  typingMsg: ChatMessage | null;
  composerText: string;
  onComposerTextChange: (text: string) => void;
  onSendMessage: (e: FormEvent) => void;
  onSendVoiceNote?: (text: string, emotion: VoiceEmotion) => void;
  onImage: (message?: ChatMessage) => void;
  onUpdateMessage?: (msgId: string, patch: Partial<ChatMessage>) => void;
  replyingTo: ChatMessage | null;
  incomingName?: string; onOpenIncoming: () => void; onReturnToGroup?: () => void;
  onInspect: (id: string, mode: "evidence" | "cue") => void;
  onTakeOverAt: (count: number) => void;
  onStartReply: (msg: ChatMessage) => void;
  onForward: (msg: ChatMessage) => void;
  onCancelReply: () => void;
  onChangeScript: (messages: ChatMessage[]) => void;
  onOpenWallpaper: () => void;
  onPauseEdit: () => void;
  onRehearse: (index: number) => void;
  onReact: (id: string, emoji: string) => void;
  autoReply?: ChatMessage | null;
  autoPlayingVnId?: string | null;
  autoPlayingVnProgress?: number;
  receiptMap: Record<string, "sent" | "delivered" | "read">;
  viewMode: "mobile" | "desktop";
  darkMode: boolean;
  isAiThinking: boolean;
}

export function WhatsAppStage(p: WhatsAppStageProps) {
  const {
    session: s,
    visibleMessages: messages,
    typingMsg,
    composerText,
    darkMode,
  } = p;
  const stage = useRef<HTMLDivElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const swipe = useRef<{ x: number; y: number; id: string; pointer: number; engaged: boolean } | null>(null);
  const suppressTap = useRef("");
  const [drag, setDrag] = useState<{ id: string; offset: number } | null>(null);
  const reply = p.replyingTo || p.autoReply;
  const [bottom, setBottom] = useState(true);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const keepScroll = useRef(false);
  const [channelMenu, setChannelMenu] = useState(false);
  const [draft, setDraft] = useState<{ beforeId?: string; message: ChatMessage } | null>(null);
  const [overlayDismissed, setOverlayDismissed] = useState(false);

  useEffect(() => {
    if (p.playing) { setEditingMsgId(null); setSelected(null); setEmojiOpen(false); setDraft(null); setChannelMenu(false); }
  }, [p.playing]);

  const startInlineEdit = (msg: ChatMessage) => {
    if (p.playing || !p.onUpdateMessage) return;
    setSelected(null);
    setEditingMsgId(msg.id);
    keepScroll.current = true;
    p.onPauseEdit();
  };

  const editLine = (m: ChatMessage) => <BubbleEditor key={m.id} message={m} people={s.participants}
    onCancel={() => setEditingMsgId(null)}
    onSave={patch => {
      p.onUpdateMessage?.(m.id, { ...patch, isMe: (patch.senderId ?? m.senderId) === s.povParticipantId });
      setEditingMsgId(null);
    }} />;

  const composeLine = (index = s.messages.length, senderId = s.povParticipantId) => {
    const sender = s.participants.find(person => person.id === senderId) || s.participants[0];
    if (!sender) return;
    p.onPauseEdit();
    setSelected(null);
    setChannelMenu(false);
    setDraft({
      beforeId: s.messages[index]?.id,
      message: {
        id: crypto.randomUUID(), type: "chat", senderId: sender.id,
        senderName: sender.name, color: sender.color, badge: sender.badge,
        time: s.messages[index - 1]?.time || s.messages[index]?.time || "12:00",
        text: "", isMe: sender.id === s.povParticipantId,
      },
    });
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.key !== "Enter" || !event.shiftKey
        || !(event.metaKey || event.ctrlKey) || !stage.current?.closest(".recording-view")
        || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      composeLine();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const changeStructure = (m: ChatMessage, action: "above" | "below" | "copy" | "up" | "down" | "delete") => {
    const list = [...s.messages];
    const index = list.findIndex(item => item.id === m.id);
    if (index < 0) return;
    if (action === "above" || action === "below") {
      composeLine(index + (action === "above" ? 0 : 1), m.senderId);
      return;
    }
    setSelected(null);
    keepScroll.current = true;
    if (action === "delete") list.splice(index, 1);
    else if (action === "copy") list.splice(index + 1, 0, { ...m, id: crypto.randomUUID() });
    else {
      const offset = action === "up" ? -1 : 1;
      if (!list[index + offset]) return;
      [list[index], list[index + offset]] = [list[index + offset], list[index]];
    }
    p.onChangeScript(list);
  };

  const lineMenu = (message: ChatMessage, index: number) => (
    <Modal label="Message actions" onClose={() => setSelected(null)}>
      <div className="line-action-sheet">
        <h2>Message actions</h2>
        {message.type === "chat" && (
          <div className="wa-react-picker">
            {["❤️", "😂", "👍", "😮", "🙏"].map(emoji => (
              <button key={emoji} aria-label={`React ${emoji}`} onClick={() => {
                p.onReact(message.id, emoji);
                setSelected(null);
              }}>{emoji}</button>
            ))}
          </div>
        )}
        <button onClick={() => startInlineEdit(message)}>Edit message</button>
        <div className="bubble-structure">
          {([["above", "Insert above"], ["below", "Insert below"], ["copy", "Duplicate"],
            ["up", "Move up"], ["down", "Move down"], ["delete", "Delete"]] as const).map(([action, label]) => (
            <button type="button" key={action}
              disabled={(action === "up" && index === 0) || (action === "down" && index === s.messages.length - 1)}
              onClick={() => changeStructure(message, action)}>{label}</button>
          ))}
          {message.type === "chat" && <button onClick={() => {
            setSelected(null);
            p.onStartReply(message);
            requestAnimationFrame(() => composer.current?.focus());
          }}><Reply size={15} />Reply</button>}
          {message.type === "chat" && <button onClick={() => { setSelected(null); p.onForward(message); }}><Forward size={15} />Forward message</button>}
          {message.type === "chat" && message.mediaType !== "voice-note" && <button onClick={() => { setSelected(null); p.onImage(message); }}><ImagePlus size={15} />{message.mediaType === "image" ? "Replace image" : "Add an image"}</button>}
          <button onClick={() => { setSelected(null); p.onTakeOverAt(index + 1); }}>Take over here</button>
          <button onClick={() => { setSelected(null); p.onInspect(message.id, "evidence"); }}>Why does this person know that?</button>
          {s.isGroup && <button onClick={() => { setSelected(null); p.onInspect(message.id, "cue"); }}>{message.privateIdea ? "Review private message idea" : "Schedule private message"}</button>}
          <button onClick={() => { setSelected(null); p.onRehearse(index); }}>Play from here</button>
        </div>
        <button onClick={() => setSelected(null)}>Close</button>
      </div>
    </Modal>
  );

  // Voice Note Player State
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const activeAudioId = useRef<string | null>(null);
  const voiceRequest = useRef(0);
  useEffect(() => () => {
    voiceRequest.current++;
    activeAudioRef.current?.pause();
    activeAudioRef.current = null;
    activeAudioId.current = null;
    window.speechSynthesis?.cancel();
  }, [s.id]);
  const [playingVnId, setPlayingVnId] = useState<string | null>(null);
  const [synthesizingVnId, setSynthesizingVnId] = useState<string | null>(null);
  const [vnProgressMap, setVnProgressMap] = useState<Record<string, number>>({});
  const [vnSpeed, setVnSpeed] = useState<1 | 1.5 | 2>(1);

  // Live Voice Note Composer Tray
  const [vnTrayOpen, setVnTrayOpen] = useState(false);
  const [vnEmotion, setVnEmotion] = useState<VoiceEmotion>("normal");

  const platform = s.platform || "whatsapp";
  const look = platform === "whatsapp" ? chatLook(darkMode, p.viewMode) : null;
  const wall = wallpaperSettings(s, darkMode || platform === "discord", p.viewMode);
  const other =
    s.participants.find((person) => person.id !== s.povParticipantId) ||
    s.participants[0];
  const title = s.title || "Untitled conversation";

  const desktop = p.viewMode === "desktop";
  const isAtStoryEnd =
    s.messages.length > 0 &&
    messages.length >= s.messages.length &&
    !typingMsg;

  // Compute authentic WhatsApp single-tick (✓) message IDs when endingType === "blocked"
  const blockedSingleTickIds = (() => {
    const ids = new Set<string>();
    if (s.endingType !== "blocked") return ids;
    for (let idx = s.messages.length - 1; idx >= 0; idx--) {
      const msg = s.messages[idx];
      if (msg.type !== "chat") continue;
      if (msg.senderId === s.povParticipantId) {
        ids.add(msg.id);
      } else {
        break;
      }
    }
    // If the story didn't end with an outgoing message, mark the final outgoing message as single-tick
    if (ids.size === 0) {
      for (let idx = s.messages.length - 1; idx >= 0; idx--) {
        const msg = s.messages[idx];
        if (msg.type === "chat" && msg.senderId === s.povParticipantId) {
          ids.add(msg.id);
          break;
        }
      }
    }
    return ids;
  })();

  const isBlockedStateActive =
    s.endingType === "blocked" &&
    (isAtStoryEnd ||
      messages.some((m) => blockedSingleTickIds.has(m.id)));

  const status =
    !s.isGroup && isBlockedStateActive
      ? ""
      : typingMsg
        ? `${s.isGroup ? typingMsg.senderName + " " : ""}${typingMsg.mediaType === "voice-note" ? "recording audio…" : "typing…"}`
        : p.isAiThinking
          ? "typing…"
          : !s.isGroup && isAtStoryEnd && s.endingType === "ghosted"
            ? `last seen today at ${messages.at(-1)?.time || "14:25"}`
            : look ? conversationSubtitle(s) : s.subtitle ||
              (s.isGroup
                ? s.participants
                    .map((person) =>
                      person.id === s.povParticipantId ? "You" : person.name,
                    )
                    .join(", ")
                : platform === "instagram" || platform === "messenger"
                  ? "Active now"
                  : platform === "imessage"
                    ? "iMessage"
                    : "online");

  useEffect(() => {
    setOverlayDismissed(false);
  }, [s.id, s.endingType, messages.length]);

  useEffect(() => {
    if (keepScroll.current) { keepScroll.current = false; return; }
    if (scroll.current) {
      scroll.current.scrollTop = scroll.current.scrollHeight;
      setBottom(true);
    }
  }, [messages.length, s.id, typingMsg, s.endingType]);

  useEffect(() => {
    if (composer.current) {
      composer.current.style.height = "24px";
      composer.current.style.height = `${Math.max(24, Math.min(92, composer.current.scrollHeight))}px`;
    }
  }, [composerText]);

  // Stop any playing voice note when switching sessions
  useEffect(() => {
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current = null;
    }
    setPlayingVnId(null);
  }, [s.id]);

  const handleTogglePlayVoiceNote = async (m: ChatMessage) => {
    if (playingVnId === m.id && activeAudioRef.current) {
      activeAudioRef.current.pause();
      window.speechSynthesis?.pause();
      setPlayingVnId(null);
      return;
    }

    if (synthesizingVnId) return;
    if (activeAudioId.current === m.id && activeAudioRef.current) {
      try {
        await activeAudioRef.current.play();
        window.speechSynthesis?.resume();
        setPlayingVnId(m.id);
      } catch { p.onError("Could not play this voice note."); }
      return;
    }

    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current = null;
      activeAudioId.current = null;
      window.speechSynthesis?.cancel();
      setPlayingVnId(null);
    }

    const sender =
      s.participants.find((person) => person.id === m.senderId) ||
      s.participants[0];
    const profile = resolveCharacterVoiceProfile(sender, s.title);
    const emotion = m.voiceEmotion || profile.defaultEmotion || "normal";

    let audioUrl = m.voiceAudioUrl;
    let engineUsed: "elevenlabs" | "gemini-tts" | "procedural-synth" =
      "elevenlabs";

    if (!audioUrl) {
      const request = ++voiceRequest.current;
      setSynthesizingVnId(m.id);
      try {
        const res = await synthesizeCharacterVoiceNote({
          text: m.voiceTranscript || m.text || "Listen to me right now!",
          participant: sender,
          emotion,
          storyContextHint: s.title,
        });
        if (request !== voiceRequest.current) return;
        audioUrl = res.audioDataUrl;
        engineUsed = res.engineUsed;
        p.onUpdateMessage?.(m.id, {
          voiceAudioUrl: res.audioDataUrl,
          voiceDurationSec: res.durationSec,
          voiceWaveform: res.waveform,
          voiceEmotion: res.emotion,
          voiceTranscript: res.transcript,
        });
      } catch (error) {
        if (request !== voiceRequest.current) return;
        p.onError(error instanceof Error ? error.message : "Voice synthesis failed.");
        setSynthesizingVnId(null);
        return;
      }
      setSynthesizingVnId(null);
    }

    const audio = new Audio(audioUrl);
    audio.playbackRate = vnSpeed;
    activeAudioRef.current = audio;
    activeAudioId.current = m.id;
    setPlayingVnId(m.id);
    const startAt = vnProgressMap[m.id] ?? 0;
    if (startAt > 0 && startAt < 1) audio.onloadedmetadata = () => {
      if (Number.isFinite(audio.duration)) audio.currentTime = startAt * audio.duration;
    };

    audio.ontimeupdate = () => {
      if (activeAudioRef.current === audio && Number.isFinite(audio.duration) && audio.duration > 0) {
        setVnProgressMap((prev) => ({
          ...prev,
          [m.id]: Math.min(1, audio.currentTime / audio.duration),
        }));
      }
    };

    audio.onended = () => {
      if (activeAudioRef.current !== audio) return;
      setPlayingVnId(null);
      setVnProgressMap((prev) => ({ ...prev, [m.id]: 1 }));
      activeAudioRef.current = null;
      activeAudioId.current = null;
    };

    audio.onerror = () => {
      if (activeAudioRef.current !== audio) return;
      setPlayingVnId(null);
      activeAudioRef.current = null;
      activeAudioId.current = null;
    };

    try { await audio.play(); }
    catch { audio.onerror?.(new Event("error")); p.onError("Could not play this voice note."); return; }
    if (engineUsed === "procedural-synth") {
      speakWithBrowserFallbackIfNeeded(
        m.voiceTranscript || m.text,
        profile,
        emotion,
        vnSpeed,
      );
    }
  };

  const handleCycleVnSpeed = () => {
    const nextSpeed: 1 | 1.5 | 2 = vnSpeed === 1 ? 1.5 : vnSpeed === 1.5 ? 2 : 1;
    setVnSpeed(nextSpeed);
    if (activeAudioRef.current) {
      activeAudioRef.current.playbackRate = nextSpeed;
    }
  };

  const avatar = s.isGroup ? (
    <span className="wa-group-avatar">
      <Users size={22} />
    </span>
  ) : isBlockedStateActive ? (
    <span
      className="wa-group-avatar"
      title="Profile photo unavailable"
      style={{
        background: "#dfe5e7",
        color: "#ffffff",
      }}
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z" />
      </svg>
    </span>
  ) : (
    <BrandAvatar participant={other} size="md" />
  );

  const jump = (id?: string) => {
    if (!id) return;
    const target = scroll.current?.querySelector(
      `[data-message-id="${CSS.escape(id)}"]`,
    );
    target?.scrollIntoView({ behavior: "smooth", block: "center" });
    target?.animate(
      [{ backgroundColor: "#72bba85c" }, { backgroundColor: "transparent" }],
      { duration: 1100 },
    );
  };

  return (
    <div
      ref={stage}
      onContextMenu={event => {
        event.preventDefault();
        event.stopPropagation();
        if ((event.target as HTMLElement).closest("dialog")) return;
        const id = (event.target as HTMLElement).closest<HTMLElement>("[data-message-id]")?.dataset.messageId;
        if (id) { if (p.playing) p.onPauseEdit(); setSelected(id); }
        else setChannelMenu(true);
      }}
      style={look ? {
        "--wa-header": look.header, "--wa-bg": look.background, "--wa-in": look.incoming, "--wa-out": look.outgoing,
        "--wa-text": look.text, "--wa-meta": look.muted, "--wa-green": look.accent, "--lvn-receipt": look.receipt, "--lvn-quote": look.quote,
        "--lvn-group": look.group,
      } as CSSProperties : undefined}
      data-conversation={s.isGroup ? "group" : "direct"}
      className={`wa-device wa-platform-${platform} ${desktop ? "wa-desktop" : "wa-mobile"} ${darkMode || platform === "discord" ? "wa-dark" : ""}`}
    >
      {desktop && !look && (
        <aside className="wa-inbox">
          <div className="wa-inbox-heading">
            <strong>
              {platform === "discord"
                ? "Direct Messages"
                : platform === "messenger" ? "Chats"
                : platform === "instagram"
                  ? "Direct"
                  : platform === "imessage"
                    ? "Messages"
                    : "Chats"}
            </strong>
            <MessageSquare size={19} />
            <MoreVertical size={20} />
          </div>
          <div className="wa-search">
            <Search size={15} />
            <span>Search or start a new chat</span>
          </div>
          <div className="wa-filters">
            <span>All</span>
            <span>Unread</span>
            <span>Groups</span>
          </div>
          <div className="wa-inbox-chat">
            {avatar}
            <div>
              <strong>{title}</strong>
              <small>
                {messages.at(-1)?.mediaType === "voice-note"
                  ? "🎤 Voice message"
                  : messages.at(-1)?.mediaType === "image"
                    ? "📷 Photo"
                    : messages.at(-1)?.text || "No messages yet"}
              </small>
            </div>
          </div>
          <div className="wa-inbox-private">
            <Lock size={12} />
            Your personal messages are end-to-end encrypted
          </div>
        </aside>
      )}
      <div className="wa-chat">
        {!desktop && (
          <div className="wa-statusbar">
            <span>{messages.at(-1)?.time || s.messages[0]?.time || "09:41"}</span>
            <div>
              <Signal size={14} fill="currentColor" />
              <Wifi size={15} />
              {isAtStoryEnd && s.endingType === "low-battery" ? (
                <BatteryWarning size={20} color="#ef4444" />
              ) : (
                <BatteryFull size={20} />
              )}
            </div>
          </div>
        )}
        <header className="wa-header">
          {p.onReturnToGroup && <button type="button" className="wa-inbox-cue" onClick={p.onReturnToGroup}>Back to group</button>}
          {p.incomingName && <button type="button" className="wa-inbox-cue" onClick={p.onOpenIncoming}>Private message · {p.incomingName}</button>}
          {!desktop && <ArrowLeft size={22} />}
          <div className="wa-header-avatar">{avatar}</div>
          <div className="wa-contact">
            <h2>
              {platform === "discord"
                ? `# ${title.toLowerCase().replace(/\s+/g, "-")}`
                : title}
            </h2>
            <p
              className={typingMsg || p.isAiThinking ? "wa-typing-status" : ""}
            >
              {status}
            </p>
          </div>
          <div className="wa-call-icons">
            <Video size={21} />
            {look && s.isGroup ? <Users size={19} /> : (!desktop || look) && <Phone size={19} />}
            <button className="stage-add-trigger" type="button" aria-label="Add message" aria-keyshortcuts="Control+Shift+Enter Meta+Shift+Enter" title="Add message (Ctrl or Command + Shift + Enter)"
              onClick={() => composeLine()}><Plus size={20} /></button>
            <button className="stage-menu-trigger" type="button" aria-label="Conversation actions" aria-haspopup="dialog"
              onClick={() => setChannelMenu(true)}><MoreVertical size={20} /></button>
          </div>
        </header>
        {channelMenu && (
          <Modal label="Conversation actions" onClose={() => setChannelMenu(false)} className="action-dialog">
            <div className="dialog-menu">
              <header>
                <h2>Conversation actions</h2>
                <button type="button" className="dialog-close" aria-label="Close conversation actions" onClick={() => setChannelMenu(false)}><X size={18} /></button>
              </header>
              <button type="button" onClick={() => composeLine()}><Plus size={17} />Add message</button>
              <button type="button" onClick={() => { setChannelMenu(false); p.onOpenWallpaper(); }}>Change wallpaper</button>
              <button type="button" disabled={s.messages.length === 0} onClick={() => { setChannelMenu(false); p.onRehearse(0); }}>Play from start</button>
            </div>
          </Modal>
        )}
        {draft && (
          <Modal label="Add message" onClose={() => setDraft(null)} className="action-dialog">
            <div className="compose-message">
              <h2>Add message</h2>
              <BubbleEditor message={draft.message} people={s.participants} composing
                onCancel={() => setDraft(null)}
                onSave={patch => {
                  const message = { ...draft.message, ...patch };
                  message.isMe = message.senderId === s.povParticipantId;
                  const anchor = draft.beforeId ? s.messages.findIndex(line => line.id === draft.beforeId) : -1;
                  const index = anchor < 0 ? s.messages.length : anchor;
                  p.onChangeScript([...s.messages.slice(0, index), message, ...s.messages.slice(index)]);
                  setDraft(null);
                }} />
            </div>
          </Modal>
        )}
        <div className="wa-stream-wrap">
          <div
            className="wa-wallpaper"
            style={{
              backgroundColor: wall.color,
              backgroundImage: s.wallpaperImage ? `url(${JSON.stringify(s.wallpaperImage)})` : "none",
              backgroundSize: "cover",
              filter: `brightness(${wall.brightness})`,
            }}
          >{wall.pattern && <div className="wa-wallpaper-pattern" style={wallpaperPatternStyle(wall)} />}</div>
          <div
            className="wa-stream"
            ref={scroll}
            onClick={event => { if (event.target === event.currentTarget) p.onOpenWallpaper(); }}
            onScroll={() => {
              const el = scroll.current;
              if (el)
                setBottom(
                  el.scrollHeight - el.scrollTop - el.clientHeight < 70,
                );
            }}
          >
            <div className="wa-date">
              <span>
                {platform === "imessage"
                  ? `Today · ${s.messages[0]?.time || "09:41"}`
                  : "Today"}
              </span>
            </div>
            {messages.map((m, i) => {
              const outgoing = m.senderId === s.povParticipantId;
              const prev = messages[i - 1];
              const first = startsMessageBurst(prev, m);
              const sender = s.participants.find(
                (person) => person.id === m.senderId,
              );
              const isBlockedSingleTick =
                s.endingType === "blocked" && blockedSingleTickIds.has(m.id);
              const timestamp = look ? messageClock(m.time) : m.time;
              const senderColor = sender?.color || m.color;
              const quoteColor = look ? readableChatAccent(m.replyTo?.color, outgoing ? look.outgoing : look.incoming, look.accent)
                : m.replyTo?.color || "#06a680";
              const receipt = isBlockedSingleTick
                ? "sent"
                : p.receiptMap[m.id] || "read";

              if (m.type !== "chat") {
                return <div className="wa-system" key={m.id} data-message-id={m.id}>
                  {!p.playing && editingMsgId === m.id ? editLine(m) : <>
                    <button type="button" className="wa-edit-target" onClick={() => startInlineEdit(m)}>{m.text}</button>
                    <button type="button" className="system-actions" aria-label={`Actions for message ${i + 1}`} onClick={() => setSelected(m.id)}><ChevronDown size={13}/></button>
                  </>}
                  {!p.playing && selected === m.id && lineMenu(m, i)}
                </div>;
              }

              const isVn = m.mediaType === "voice-note";
              const vnBars =
                m.voiceWaveform ||
                computeEmotionWaveform(m.text, m.voiceEmotion || "normal", 28);
              const isThisVnPlaying =
                playingVnId === m.id || p.autoPlayingVnId === m.id;
              const vnProgress =
                p.autoPlayingVnId === m.id
                  ? (p.autoPlayingVnProgress ?? 0)
                  : (vnProgressMap[m.id] ?? 0);


              return (
                <div
                  key={m.id}
                  data-message-id={m.id}
                  className={`wa-message-row ${outgoing ? "wa-outgoing" : "wa-incoming"} ${first ? "wa-first" : ""}${p.playing && i === messages.length - 1 ? " wa-reveal" : ""}`}
                  style={{
                    transform:
                      drag?.id === m.id
                        ? `translateX(${drag.offset}px)`
                        : undefined,
                  }}
                  onPointerDown={(e) => {
                    if (e.button !== 0 || !e.isPrimary || (e.target as Element).closest("input, select, textarea, .wa-voice-card, .wa-quoted, .wa-bubble-menu")) return;
                    suppressTap.current = "";
                    swipe.current = { x: e.clientX, y: e.clientY, id: m.id, pointer: e.pointerId, engaged: false };
                  }}
                  onPointerMove={(e) => {
                    const start = swipe.current;
                    if (!start || start.id !== m.id || start.pointer !== e.pointerId) return;
                    const dx = e.clientX - start.x, dy = Math.abs(e.clientY - start.y);
                    if (!start.engaged && dy > 12 && dy > Math.abs(dx)) { swipe.current = null; return; }
                    if (!start.engaged && dx > 10 && dx > dy * 1.35) {
                      start.engaged = true;
                      e.currentTarget.setPointerCapture(e.pointerId);
                    }
                    if (start.engaged) setDrag({ id: m.id, offset: Math.max(0, Math.min(64, dx)) });
                  }}
                  onPointerUp={event => {
                    const start = swipe.current;
                    if (start?.id === m.id && start.pointer === event.pointerId && start.engaged) {
                      suppressTap.current = m.id;
                    }
                    if (start?.id === m.id && start.pointer === event.pointerId && start.engaged && event.clientX - start.x >= 42) {
                      if (p.playing) p.onPauseEdit();
                      p.onStartReply(m);
                      requestAnimationFrame(() => composer.current?.focus({ preventScroll: true }));
                    }
                    swipe.current = null;
                    setDrag(null);
                  }}
                  onPointerCancel={() => {
                    swipe.current = null;
                    setDrag(null);
                  }}
                  onClickCapture={event => {
                    if (suppressTap.current === m.id) {
                      suppressTap.current = "";
                      event.preventDefault();
                      event.stopPropagation();
                    }
                  }}
                >
                  {drag?.id === m.id && drag.offset >= 14 && <span className="wa-swipe-reply" aria-hidden="true"><Reply size={17} /></span>}
                  {s.isGroup && !outgoing && (
                    <span className="wa-group-sender-avatar">
                      {first && sender && (
                        <BrandAvatar participant={sender} size="sm" />
                      )}
                    </span>
                  )}
                  <div
                    className={`wa-bubble ${selected === m.id ? "wa-selected" : ""}`}
                    onDoubleClick={() => { if (platform === "imessage") setSelected(m.id); }}
                  >
                    {first && (
                      <svg
                        className="wa-tail"
                        width="8"
                        height="13"
                        viewBox="0 0 8 13"
                        aria-hidden="true"
                      >
                        <path
                          d={
                            outgoing
                              ? "M0 0h6c2 0 2 1.5 1 3L0 12z"
                              : "M8 0H2C0 0 0 1.5 1 3l7 9z"
                          }
                        />
                      </svg>
                    )}
                    {s.isGroup && !outgoing && first && (
                      <div
                        className="wa-sender"
                        style={{ color: look ? readableChatAccent(senderColor, look.incoming, look.accent) : senderColor || "#168d7c" }}
                      >
                        {sender?.name || m.senderName}
                      </div>
                    )}
                    {m.mediaType === "snake-selfie" && (
                      <SnakeSelfieIllustration className="wa-media" />
                    )}
                    {m.forwarded && (
                      <div className="wa-forwarded">
                        <Forward size={12} /> Forwarded
                      </div>
                    )}
                    {m.replyTo && (
                      <button
                        className="wa-quoted"
                        style={{ "--quote-accent": quoteColor } as CSSProperties}
                        onClick={() => jump(m.replyTo?.targetId)}
                      >
                        <strong style={{ color: quoteColor }}>
                          {m.replyTo.senderName}
                        </strong>
                        <span>{m.replyTo.text}</span>
                      </button>
                    )}
                    {m.mediaType === "image" && m.mediaUrl && (
                      <img
                        className="wa-media wa-photo"
                        src={m.mediaUrl}
                        alt={m.text || "Shared image"}
                      />
                    )}
                    {!p.playing && editingMsgId === m.id ? editLine(m) : isVn ? (
                      <div className="wa-voice-card" data-playing={isThisVnPlaying}>
                        <div className="wa-voice-main">
                          <button
                            type="button"
                            className="wa-voice-play"
                            aria-label={
                              isThisVnPlaying
                                ? "Pause voice note"
                                : "Play voice note"
                            }
                            onClick={() => handleTogglePlayVoiceNote(m)}
                          >
                            {synthesizingVnId === m.id ? (
                              <Loader2 size={17} className="animate-spin" />
                            ) : isThisVnPlaying ? (
                              <Pause size={16} fill="currentColor" />
                            ) : (
                              <Play size={16} fill="currentColor" />
                            )}
                          </button>

                          <div className="wa-voice-waveform-wrap">
                            <div className="wa-voice-bars" style={{ "--voice-progress": `${vnProgress * 100}%` } as CSSProperties}>
                              {vnBars.map((amp, barIdx) => {
                                const ratio = (barIdx + 0.5) / vnBars.length;
                                const isActive = ratio <= vnProgress;
                                return (
                                  <i
                                    key={barIdx}
                                    className={isActive ? "wa-bar-active" : isThisVnPlaying && Math.abs(ratio - vnProgress) < 0.12 ? "wa-bar-head" : ""}
                                    style={{
                                      height: `${Math.round(6 + amp * 17)}px`,
                                      animationDelay: `${(barIdx % 5) * -60}ms`,
                                    }}
                                  />
                                );
                              })}
                              <input type="range" min={0} max={1000} step={1} className="wa-voice-seek"
                                aria-label="Seek voice note" value={Math.round(vnProgress * 1000)}
                                aria-valuetext={voiceClock(vnProgress * (m.voiceDurationSec || 7))}
                                disabled={p.playing}
                                onPointerDown={event => event.stopPropagation()}
                                onChange={event => {
                                  const fraction = Number(event.currentTarget.value) / 1000;
                                  const audio = activeAudioId.current === m.id ? activeAudioRef.current : null;
                                  if (audio && Number.isFinite(audio.duration)) audio.currentTime = audio.duration * fraction;
                                  setVnProgressMap(previous => ({ ...previous, [m.id]: fraction }));
                                }} />
                            </div>
                            <div className="wa-voice-subrow">
                              <span>{voiceClock((isThisVnPlaying || vnProgress > 0 ? vnProgress : 1) * (m.voiceDurationSec || 7))}</span>

                            </div>
                          </div>

                          <button
                            type="button"
                            className="wa-voice-speed"
                            title="Change voice note speed"
                            onClick={handleCycleVnSpeed}
                          >
                            {vnSpeed}×
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button type="button"
                        className="wa-message-text wa-edit-target"
                        title="Edit message"
                        onClick={() => startInlineEdit(m)}
                      >
                        {m.text}
                        <span className={`wa-meta-spacer ${outgoing ? "with-ticks" : ""}`} aria-hidden="true">{timestamp}</span>
                      </button>
                    )}
                    <span className="wa-message-meta">
                      {timestamp}
                      {outgoing && platform !== "discord" &&
                        ((platform === "instagram" || platform === "messenger") ? (receipt === "read" && i === messages.length - 1 ? "Seen" : null) : platform === "imessage" ? (
                          receipt === "sent" ? null : (
                            <span style={{ fontSize: "8.5px", marginLeft: "2px" }}>
                              {receipt === "read" ? "Read" : "Delivered"}
                            </span>
                          )
                        ) : receipt === "sent" ? (
                          <Check size={15} />
                        ) : (
                          <CheckCheck
                            className={receipt === "read" ? "wa-read" : ""}
                            size={16}
                          />
                        ))}
                    </span>
                    {!!m.reactions?.length && (
                      <div className="wa-reactions">
                        {m.reactions.map((emoji) => (
                          <button
                            key={emoji}
                            onClick={() => p.onReact(m.id, emoji)}
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    )}
                    <button
                      className="wa-bubble-menu"
                      aria-label={`Actions for message ${i + 1}`}
                      onClick={() => { if (p.playing) p.onPauseEdit(); setSelected(selected === m.id ? null : m.id); }}
                    >
                      <ChevronDown size={16} />
                    </button>
                    {!p.playing && selected === m.id && lineMenu(m, i)}

                  </div>
                </div>
              );
            })}
            {typingMsg && (
              <div className="wa-message-row wa-incoming wa-first">
                <div className="wa-bubble wa-typing-bubble">
                  {s.isGroup && (
                    <div
                      className="wa-sender"
                      style={{ color: typingMsg.color }}
                    >
                      {typingMsg.senderName}
                    </div>
                  )}
                  <div className="wa-typing-dots">
                    <i />
                    <i />
                    <i />
                  </div>
                </div>
              </div>
            )}

            {/* Authentic WhatsApp Story Endings (No fake 'You have been blocked' banners—uses real single-tick ✓, vanished status & blank avatar!) */}
            {isAtStoryEnd && s.endingType === "left-group" && (
              <div className="wa-system">
                <span>{other?.name || "Participant"} left</span>
              </div>
            )}
            {isAtStoryEnd && s.endingType === "to-be-continued" && (
              <div className="wa-ending-banner wa-ending-tbc">
                <Sparkles size={13} />
                <span>
                  To Be Continued in Part {(s.partNumber || 1) + 1}…
                </span>
              </div>
            )}
          </div>

          {/* Full-Stage Interactive Overlays (Low Battery 1% & Incoming Call Interrupt) */}
          {isAtStoryEnd &&
            !overlayDismissed &&
            s.endingType === "low-battery" && (
              <div className="wa-stage-overlay">
                <div className="wa-low-battery-card">
                  <div className="wa-low-battery-body">
                    <span className="wa-low-battery-icon">
                      <BatteryWarning size={22} />
                    </span>
                    <h4>Low Battery</h4>
                    <p>1% of battery remaining</p>
                  </div>
                  <div className="wa-low-battery-actions">
                    <button
                      type="button"
                      onClick={() => setOverlayDismissed(true)}
                    >
                      Close
                    </button>
                    <button
                      type="button"
                      onClick={() => setOverlayDismissed(true)}
                    >
                      Low Power Mode
                    </button>
                  </div>
                </div>
              </div>
            )}

          {isAtStoryEnd &&
            !overlayDismissed &&
            s.endingType === "incoming-call" && (
              <div className="wa-stage-overlay">
                <div className="wa-call-overlay-card">
                  <div>
                    <small
                      style={{
                        fontSize: "11px",
                        color: "#34d399",
                        letterSpacing: "0.06em",
                        textTransform: "uppercase",
                      }}
                    >
                      Incoming {platform === "imessage" ? "FaceTime" : platform === "whatsapp" ? "WhatsApp" : platform === "messenger" ? "Messenger" : platform === "discord" ? "Discord" : "Instagram"} Audio Call…
                    </small>
                    <h3 style={{ margin: "6px 0 2px", fontSize: "18px" }}>
                      {s.endingCallerName || other?.name || "Caller"}
                    </h3>
                    <span style={{ fontSize: "12px", opacity: 0.72 }}>
                      mobile · ringing
                    </span>
                  </div>

                  <div className="wa-call-ring-avatar">
                    <BrandAvatar participant={other} size="lg" />
                  </div>

                  <div className="wa-call-actions">
                    <button
                      type="button"
                      className="wa-call-btn-decline"
                      aria-label="Decline call"
                      onClick={() => setOverlayDismissed(true)}
                    >
                      <PhoneOff size={22} />
                    </button>
                    <button
                      type="button"
                      className="wa-call-btn-accept"
                      aria-label="Accept call"
                      onClick={() => setOverlayDismissed(true)}
                    >
                      <Phone size={22} />
                    </button>
                  </div>
                </div>
              </div>
            )}

          {!bottom && (
            <button
              className="wa-scroll-bottom"
              aria-label="Scroll to latest message"
              onClick={() =>
                scroll.current?.scrollTo({
                  top: scroll.current.scrollHeight,
                  behavior: "smooth",
                })
              }
            >
              <ChevronDown size={21} />
            </button>
          )}
        </div>
        <div className="wa-composer-area">
          {reply && (
            <div className="wa-reply-preview">
              <Reply size={19} />
              <div>
                <strong>{reply.senderName}</strong>
                <span>{reply.text}</span>
              </div>
              <button aria-label="Cancel reply" onClick={p.onCancelReply}>
                <X size={17} />
              </button>
            </div>
          )}
          {vnTrayOpen && (
            <div className="wa-vn-tray">
              <div className="wa-vn-tray-header">
                <strong>Voice note</strong>
                <button
                  type="button"
                  onClick={() => setVnTrayOpen(false)}
                  aria-label="Close voice note tray"
                >
                  <X size={15} />
                </button>
              </div>
              <label className="vn-transcript">Spoken text<textarea aria-label="Voice note transcript" value={composerText} onChange={event => p.onComposerTextChange(event.target.value)} /></label>
              <label className="vn-tone">
                Delivery
                <Select label="Delivery" value={vnEmotion} onChange={value => setVnEmotion(value as VoiceEmotion)}
                  options={Object.entries(VOICE_EMOTION_META).map(([value, meta]) => ({ value, label: meta.label }))} />
              </label>
              <button type="button" disabled={!composerText.trim() || p.isAiThinking}
                style={{ background: "#171717",
                  color: "#fff",
                  padding: "6px 10px",
                  borderRadius: "9px",
                  fontSize: "11px",
                  fontWeight: 700,
                }}
                onClick={() => {
                  const textToSpeak = composerText.trim();
                  p.onSendVoiceNote?.(textToSpeak, vnEmotion);
                  setVnTrayOpen(false);
                }}
              >
                Generate and send
              </button>
            </div>
          )}
          {emojiOpen && (
            <div className="wa-emoji-tray">
              {[
                "😂",
                "😭",
                "❤️",
                "👍",
                "🔥",
                "👀",
                "🙏",
                "💀",
                "😊",
                "🤔",
                "😅",
                "🎉",
              ].map((emoji) => (
                <button
                  key={emoji}
                  aria-label={`Insert ${emoji}`}
                  onClick={() => {
                    p.onComposerTextChange(composerText + emoji);
                    composer.current?.focus();
                  }}
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
          <form className="wa-composer" onSubmit={p.onSendMessage}>
            <div className="wa-composer-input">
              <button
                type="button"
                className="wa-emoji-button"
                aria-label="Choose emoji"
                aria-expanded={emojiOpen}
                onClick={() => setEmojiOpen(!emojiOpen)}
              >
                <Smile size={23} />
              </button>
              <textarea
                ref={composer}
                aria-label="Preview message"
                rows={1}
                value={composerText}
                onChange={(e) => p.onComposerTextChange(e.target.value)}
                placeholder={
                  platform === "imessage"
                    ? "iMessage"
                    : platform === "discord"
                      ? `Message #${title.toLowerCase().replace(/\s+/g, "-")}`
                      : "Message"
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    if (composerText.trim())
                      e.currentTarget.form?.requestSubmit();
                  }
                }}
              />
              <span className="wa-attachment-icons">
                <button
                  type="button"
                  title="Send as AI Human Voice Note"
                  disabled={p.isAiThinking}
                  onClick={() => setVnTrayOpen(!vnTrayOpen)}
                  style={{
                    background: "none",
                    color: vnTrayOpen ? "#00a884" : "inherit",
                    padding: 0,
                    display: "grid",
                    placeItems: "center",
                  }}
                >
                  <Mic size={20} />
                </button>
                <button
                  type="button"
                  title="Upload or generate an image"
                  aria-label="Chat image"
                  disabled={p.isAiThinking}
                  onClick={() => p.onImage()}
                  style={{
                    background: "none",
                    color: "inherit",
                    padding: 0,
                    display: "grid",
                    placeItems: "center",
                  }}
                >
                  <Paperclip size={21} />
                </button>
              </span>
            </div>
            {composerText.trim() ? (
              <button
                className="wa-send"
                type="submit"
                aria-label="Send preview message"
                disabled={p.isAiThinking}
              >
                <Send size={21} />
              </button>
            ) : (
              <button
                type="button"
                className="wa-mic"
                title="Send Voice Note"
                disabled={p.isAiThinking}
                onClick={() => setVnTrayOpen(!vnTrayOpen)}
              >
                <Mic size={23} />
              </button>
            )}
          </form>
          {!desktop && (
            <div className="wa-home-indicator">
              <span />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
