export interface BubbleBounds { top: number; bottom: number; keepWithPrevious?: boolean }

// Offsets use chat-content coordinates. The header and composer stay fixed.
export function screenshotOffsets(bubbles: BubbleBounds[], viewport: number, overrides: Record<number, number> = {}) {
  if (viewport <= 60 || !Number.isFinite(viewport)) throw new Error("Screenshot viewport is too small.");
  const last = Math.max(0, (bubbles.at(-1)?.bottom ?? 0) + 12 - viewport);
  const offsets = [0];
  while (offsets[offsets.length - 1] < last) {
    const start = offsets[offsets.length - 1];
    const edge = start + viewport;
    const overlap = Math.min(42, Math.floor(viewport / 8));
    const crossing = bubbles.find(b => b.top < edge && b.bottom > edge);
    const complete = bubbles.slice().reverse().find(b => b.bottom <= edge && b.top >= start + viewport * 0.65);
    // Repeat a clipped bubble from its top. For oversized bubbles, carry two lines.
    const anchor = crossing && crossing.top > start + overlap && crossing.bottom - crossing.top <= viewport - 12
      ? crossing.top - 6 : complete && !crossing ? complete.top - 6 : edge - overlap;
    const prior = crossing?.keepWithPrevious ? bubbles[bubbles.indexOf(crossing) - 1] : undefined;
    const pairFits = crossing && prior && prior.top > start + overlap && crossing.bottom - prior.top < viewport - 12;
    const desired = overrides[offsets.length] ?? (pairFits ? prior.top - 6 : anchor);
    offsets.push(Math.min(last, Math.max(start + overlap, Math.min(edge - 2, desired))));
  }
  return offsets;
}
