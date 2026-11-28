import type { ChatMessage, TimingSchedule } from "../types/chat";

// Stable variation: replaying or exporting a story preserves its rhythm.
export function seededJitter(seed = "", min = 0.84, max = 1.22): number {
  let hash = 2166136261;
  for (const char of seed) {
    hash ^= char.codePointAt(0)!;
    hash = Math.imul(hash, 16777619);
  }
  return min + (((hash >>> 0) % 10000) / 9999) * (max - min);
}

export function getSenderPersonality(sender = "") {
  const lower = sender.toLowerCase();
  const isFastTexter =
    /tiktok|opay|moniepoint|javascript|js|adhd|youtube|ex|kuda|x|twitter/i.test(
      lower,
    );
  const isDeliberateTexter =
    /landlord|alhaji|mom|mummy|zenith|apple|claude|rust|c\+\+|boss/i.test(
      lower,
    );

  return {
    thinkScale: isFastTexter
      ? seededJitter(sender + "think", 0.65, 0.9)
      : isDeliberateTexter
        ? seededJitter(sender + "think", 0.95, 1.25)
        : seededJitter(sender + "think", 0.78, 1.08),
    msPerChar: isFastTexter
      ? seededJitter(sender + "type", 24, 36)
      : isDeliberateTexter
        ? seededJitter(sender + "type", 36, 52)
        : seededJitter(sender + "type", 28, 44),
    hesitateChance: isDeliberateTexter ? 0.34 : 0.25,
  };
}

const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));

const duration = (n: number | undefined, fallback: number) =>
  typeof n === "number" && Number.isFinite(n)
    ? clamp(n, 0, 120000)
    : Math.round(fallback);

const words = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

const glyphs = (text: string) =>
  Array.from(
    new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text),
    (part) => part.segment,
  );

// Realistic abandoned drafts that a user types, pauses on, and backspaces before sending a short deadpan reply
const ABANDONED_DRAFTS = [
  "Are you actually out of your mind right now—",
  "Wait let me pull up the screenshots from last",
  "I cannot believe you just typed that with a",
  "Hold on because if we really want to talk about",
  "Look at the way you are shamelessly lying in",
];

export function computeRealisticSchedule(
  prev: ChatMessage | null,
  next: ChatMessage | null,
  index: number,
): TimingSchedule {
  const empty: TimingSchedule = {
    readPauseMs: 0,
    typingPart1Ms: 0,
    hesitatePauseMs: 0,
    typingPart2Ms: 0,
    isMeComposeMs: 0,
  };
  if (!next) return empty;

  const same = prev?.type === "chat" && prev.senderId === next.senderId;
  const profile = getSenderPersonality(next.senderId || next.senderName);
  const seed = next.id + next.text;

  // If previous message was a voice note, participants listen to it finish before reacting!
  const prevVoiceListenMs =
    prev?.type === "chat" && prev.mediaType === "voice-note"
      ? clamp((prev.voiceDurationSec || 5) * 1000 + 350, 2200, 25000)
      : 0;

  const reading =
    prevVoiceListenMs > 0
      ? prevVoiceListenMs
      : prev?.type === "chat"
        ? clamp(words(prev.text) * 115, 180, 2600)
        : 0;

  const chars = glyphs(next.text).length;
  const quick =
    /^(ok(ay)?|yes|no|yeah|yep|nah|lol|haha|lmao|bro|wait|what|why|cap|excuse me|be serious)[!?.\s💀😂😭]*$/i.test(
      next.text.trim(),
    ) || chars <= 14;

  const pause =
    prevVoiceListenMs > 0
      ? prevVoiceListenMs
      : same
        ? seededJitter(seed + "follow", 130, 320)
        : index === 0
          ? 450
          : reading +
            (quick ? 130 : seededJitter(seed + "think", 200, 520)) *
              profile.thinkScale;

  const readPauseMs = duration(
    next.delayBefore,
    pause + (next.replyTo ? 180 : 0),
  );

  if (next.type !== "chat") {
    return {
      ...empty,
      readPauseMs: duration(
        next.delayBefore,
        index === 0 ? 380 : Math.max(360, reading),
      ),
    };
  }

  if (next.forwarded && next.typingDuration === undefined) {
    return {
      ...empty,
      readPauseMs: next.delayBefore === undefined
        ? readPauseMs + Math.round(seededJitter(seed + "forward", 160, 380))
        : readPauseMs,
      voicePlayMs: next.mediaType === "voice-note"
        ? clamp((next.voiceDurationSec || 5) * 1000, 2000, 25000)
        : undefined,
    };
  }

  // Voice Note: shows "recording audio..." indicator before dropping the voice bubble
  if (next.mediaType === "voice-note") {
    const recordIndicatorMs = duration(
      next.typingDuration,
      clamp((next.voiceDurationSec || 5) * 200, 850, 1900),
    );
    return {
      ...empty,
      readPauseMs,
      typingPart1Ms: next.isMe ? 0 : recordIndicatorMs,
      isMeComposeMs: next.isMe ? Math.min(1100, recordIndicatorMs) : 0,
      voicePlayMs: clamp((next.voiceDurationSec || 5) * 1000, 2000, 25000),
    };
  }

  const isVisualMedia =
    next.mediaType === "image" || next.mediaType === "snake-selfie";
  if (isVisualMedia) {
    return {
      ...empty,
      readPauseMs: readPauseMs + duration(next.typingDuration, 620),
    };
  }

  // Sub-linear human thumb typing curve so long messages stay punchy and short ones snap
  const effectiveChars = Math.pow(Math.max(1, chars), 0.85) * 1.35;
  const rawTypingMs =
    effectiveChars *
      profile.msPerChar *
      seededJitter(seed + "type", 0.86, 1.12) *
      (same ? 0.78 : 1) +
    words(next.text) * 16;

  // Check if this outgoing short message triggers a "Type Long Draft -> Backspace -> Send Short" beat
  const shouldBackspaceRewrite =
    next.isMe &&
    !same &&
    index > 1 &&
    chars >= 3 &&
    chars <= 26 &&
    seededJitter(seed + "backspace-beat", 0, 1) < 0.32;

  const total = duration(
    next.typingDuration,
    chars === 0
      ? 0
      : shouldBackspaceRewrite
        ? clamp(rawTypingMs + 1450, 1550, 3100)
        : clamp(rawTypingMs, quick ? 210 : 380, next.isMe ? 3200 : 4200),
  );

  if (next.isMe) return { ...empty, readPauseMs, isMeComposeMs: total };

  // Incoming fake-out: either a long message with mid-sentence pause OR a short deadpan reply preceded by a long "typing..." fake-out!
  const shortFakeOut =
    next.typingDuration === undefined &&
    !same &&
    chars <= 22 &&
    seededJitter(seed + "fakeout", 0, 1) < 0.28;

  const hesitate =
    shortFakeOut ||
    (next.typingDuration === undefined &&
      chars > 52 &&
      seededJitter(seed + "hesitate", 0, 1) < profile.hesitateChance);

  if (shortFakeOut) {
    // Person types a huge paragraph for 1.15s, deletes it (stops typing for 0.4s), then types 2 words in 0.32s!
    return {
      ...empty,
      readPauseMs,
      typingPart1Ms: Math.round(seededJitter(seed + "fo1", 980, 1380)),
      hesitatePauseMs: Math.round(seededJitter(seed + "fop", 340, 520)),
      typingPart2Ms: Math.round(seededJitter(seed + "fo2", 260, 420)),
    };
  }

  const first = hesitate ? Math.round(total * 0.58) : total;

  return {
    ...empty,
    readPauseMs,
    typingPart1Ms: first,
    typingPart2Ms: total - first,
    hesitatePauseMs: hesitate
      ? Math.round(seededJitter(seed + "pause", 320, 650))
      : 0,
  };
}

export interface MessageTimeline {
  schedule: TimingSchedule;
  totalMs: number;
  composeEndMs: number;
  characters: string[];
  characterTimes: number[];
  rewriteFrames?: Array<{ timeMs: number; text: string }>;
}

export function createMessageTimeline(
  prev: ChatMessage | null,
  next: ChatMessage,
  index: number,
): MessageTimeline {
  const schedule = computeRealisticSchedule(prev, next, index);
  const characters =
    next.mediaType === "voice-note" ? [] : glyphs(next.text);
  const same = prev?.type === "chat" && prev.senderId === next.senderId;
  const seed = next.id + next.text;

  const shouldBackspaceRewrite =
    next.isMe &&
    next.mediaType !== "voice-note" &&
    !same &&
    index > 1 &&
    characters.length >= 3 &&
    characters.length <= 26 &&
    seededJitter(seed + "backspace-beat", 0, 1) < 0.32;

  let rewriteFrames: Array<{ timeMs: number; text: string }> | undefined;

  if (shouldBackspaceRewrite && schedule.isMeComposeMs > 1200) {
    const draftIdx =
      Math.floor(seededJitter(seed + "draftPick", 0, 0.999) * ABANDONED_DRAFTS.length);
    const draftGlyphs = glyphs(ABANDONED_DRAFTS[draftIdx]);
    rewriteFrames = [];

    const tStart = schedule.readPauseMs;
    const draftTypeDur = schedule.isMeComposeMs * 0.44;
    const pauseBeforeDelete = schedule.isMeComposeMs * 0.14;
    const backspaceDur = schedule.isMeComposeMs * 0.16;
    const finalTypeDur = schedule.isMeComposeMs * 0.26;

    // 1. Type the abandoned draft
    draftGlyphs.forEach((_, idx) => {
      const ratio = (idx + 1) / draftGlyphs.length;
      rewriteFrames!.push({
        timeMs: tStart + ratio * draftTypeDur,
        text: draftGlyphs.slice(0, idx + 1).join(""),
      });
    });

    // 2. Rapidly backspace the draft down to empty
    const deleteStart = tStart + draftTypeDur + pauseBeforeDelete;
    for (let rem = draftGlyphs.length - 1; rem >= 0; rem--) {
      const ratio = (draftGlyphs.length - rem) / draftGlyphs.length;
      rewriteFrames.push({
        timeMs: deleteStart + ratio * backspaceDur,
        text: draftGlyphs.slice(0, rem).join(""),
      });
    }

    // 3. Type the actual short deadpan reply
    const finalStart = deleteStart + backspaceDur + 70;
    characters.forEach((_, idx) => {
      const ratio = (idx + 1) / characters.length;
      rewriteFrames!.push({
        timeMs: finalStart + ratio * (finalTypeDur - 70),
        text: characters.slice(0, idx + 1).join(""),
      });
    });
  }

  let accumulated = 0;
  const weights = characters.map((char, i) => {
    accumulated +=
      seededJitter(next.id + "key" + i, 0.65, 1.35) +
      (char === " " ? 1.1 : /[,.!?;:]/.test(char) ? 3.2 : 0);
    return accumulated;
  });
  const characterTimes = weights.map(
    (weight) =>
      schedule.readPauseMs +
      (accumulated ? weight / accumulated : 0) * schedule.isMeComposeMs,
  );
  const composeEndMs = schedule.readPauseMs + schedule.isMeComposeMs;
  const contentEnd =
    schedule.readPauseMs +
    schedule.typingPart1Ms +
    schedule.hesitatePauseMs +
    schedule.typingPart2Ms +
    schedule.isMeComposeMs;

  return {
    schedule,
    characters,
    characterTimes,
    rewriteFrames,
    composeEndMs,
    totalMs:
      contentEnd +
      (next.type === "chat"
        ? Math.round(seededJitter(next.id + "send", 105, 195))
        : 0),
  };
}

export function sampleMessageTimeline(t: MessageTimeline, elapsed: number) {
  const s = t.schedule;
  const local = elapsed - s.readPauseMs;
  const typing =
    (local >= 0 && local < s.typingPart1Ms) ||
    (local >= s.typingPart1Ms + s.hesitatePauseMs &&
      local < s.typingPart1Ms + s.hesitatePauseMs + s.typingPart2Ms);

  if (t.rewriteFrames && t.rewriteFrames.length > 0 && s.isMeComposeMs > 0) {
    if (elapsed < s.readPauseMs) {
      return {
        typing,
        composerText: "",
        complete: elapsed >= t.totalMs,
      };
    }
    let currentText = "";
    for (const frame of t.rewriteFrames) {
      if (elapsed >= frame.timeMs) {
        currentText = frame.text;
      } else {
        break;
      }
    }
    return {
      typing,
      composerText: currentText,
      complete: elapsed >= t.totalMs,
    };
  }

  let count = 0;
  if (s.isMeComposeMs > 0 && t.characters.length > 0) {
    while (
      count < t.characterTimes.length &&
      elapsed >= t.characterTimes[count]
    ) {
      count++;
    }
  }
  return {
    typing,
    composerText: t.characters.slice(0, count).join(""),
    complete: elapsed >= t.totalMs,
  };
}
