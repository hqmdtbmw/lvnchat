import type { ChatMessage, ChatSession } from "../types/chat";

export function chatLook(dark: boolean, view: "mobile" | "desktop" = "mobile") {
  if (!dark) return {
    background: "#f4efe6", header: "#fdfbf7", incoming: "#ffffff", outgoing: "#d9f1cb", text: "#202720",
    muted: "#515d56", accent: "#267653", receipt: "#076eaa", quote: "#53624914", group: "#65537d",
  };
  return {
    background: view === "desktop" ? "#191a18" : "#101519", header: view === "desktop" ? "#1b1e1b" : "#141b20",
    incoming: view === "desktop" ? "#282c29" : "#242d32", outgoing: "#184b37", text: "#eff3ed",
    muted: "#b4c4bb", accent: "#7bdaa7", receipt: "#86cfea", quote: "#050c0a48", group: "#71517f",
  };
}

export function voiceClock(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export function conversationSubtitle(session: ChatSession): string {
  if (!session.isGroup) return session.subtitle || "Direct chat";
  const count = session.participants.length;
  const names = session.participants.map(person => person.id === session.povParticipantId ? "You" : person.name);
  return `${count} ${count === 1 ? "member" : "members"}${names.length ? " · " + names.join(", ") : ""}`;
}

export function messageClock(value: string): string {
  const parts = /^(\d{1,2}):([0-5]\d)$/.exec(value);
  if (!parts || Number(parts[1]) > 23) return value;
  const hours = Number(parts[1]);
  return `${hours % 12 || 12}:${parts[2]} ${hours < 12 ? "am" : "pm"}`;
}

function clockMinutes(value: string) {
  const match = /^(\d{1,2}):([0-5]\d)\s*(am|pm)?$/i.exec(value.trim());
  if (!match) return;
  const hours = Number(match[1]);
  const meridiem = match[3]?.toLowerCase();
  if (meridiem && (hours < 1 || hours > 12) || !meridiem && hours > 23) return;
  return (meridiem ? hours % 12 + (meridiem === "pm" ? 12 : 0) : hours) * 60 + Number(match[2]);
}

type BurstMessage = Pick<ChatMessage, "senderId" | "type" | "time">;

export function startsMessageBurst(previous: BurstMessage | undefined, current: BurstMessage) {
  if (!previous || previous.type !== "chat" || previous.senderId !== current.senderId) return true;
  const before = clockMinutes(previous.time);
  const after = clockMinutes(current.time);
  if (before === undefined || after === undefined) return false;
  const minutes = (after - before + 1440) % 1440;
  return minutes >= 4;
}

function rgb(hex: string) {
  const digits = hex.trim().replace(/^#/, "");
  if (!/^(?:[\da-f]{3}|[\da-f]{6})$/i.test(digits)) return;
  const channels = digits.length === 3 ? [...digits].map(channel => channel + channel) : digits.match(/../g)!;
  return channels.map(channel => parseInt(channel, 16));
}

function luminance(channels: number[]) {
  const linear = channels.map(channel => {
    const value = channel / 255;
    return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
  });
  return linear[0] * .2126 + linear[1] * .7152 + linear[2] * .0722;
}

export function readableChatAccent(color: string | undefined, surface: string, fallback: string) {
  if (!color) return fallback;
  const channels = rgb(color);
  const base = rgb(surface);
  if (!channels || !base) return fallback;
  const background = luminance(base);
  const target = background < .179 ? 255 : 0;
  for (let step = 0; step <= 10; step++) {
    const adjusted = channels.map(value => Math.round(value + (target - value) * step / 10));
    const foreground = luminance(adjusted);
    if ((Math.max(foreground, background) + .05) / (Math.min(foreground, background) + .05) >= 4.5) {
      return step === 0 ? color : `#${adjusted.map(value => value.toString(16).padStart(2, "0")).join("")}`;
    }
  }
  return fallback;
}
