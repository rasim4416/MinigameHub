import { SICMIK_POINTS, SICMIK_REVEAL_TIMING, type SicmikOptionView } from "@shared/sicmik";

/** Moments inside one beat, in ms from its start. */
export const BEAT_CUES = {
  /** The first player who picked the option drops in, the others follow one by one. */
  pickers: 250,
  pickerGap: 140,
  stamp: 1000,
  /** The author of a fake is unmasked and points reach the scoreboard. */
  credit: 1400,
} as const;

export interface RevealBeat {
  option: SicmikOptionView;
  start: number;
  end: number;
}

export interface RevealTimeline {
  /** Fakes someone fell for, fewest victims first, then the truth. */
  beats: RevealBeat[];
  /** The fakes nobody picked are shown from here. */
  restAt: number;
  summaryAt: number;
}

export type RevealStage =
  | { kind: "intro" }
  | { kind: "beat"; index: number; elapsed: number }
  | { kind: "rest" }
  | { kind: "summary" };

export function revealTimeline(options: readonly SicmikOptionView[]): RevealTimeline {
  const t = SICMIK_REVEAL_TIMING;
  const fooled = options
    .filter((o) => !o.correct && (o.voters?.length ?? 0) > 0)
    .sort((a, b) => a.voters!.length - b.voters!.length);
  const beats: RevealBeat[] = [];
  let at = t.intro;
  for (const option of [...fooled, ...options.filter((o) => o.correct)]) {
    const length = option.correct ? t.truth : t.perFake;
    beats.push({ option, start: at, end: at + length });
    at += length;
  }
  return { beats, restAt: at, summaryAt: at + t.rest };
}

export function revealStageAt(timeline: RevealTimeline, elapsed: number): RevealStage {
  if (elapsed >= timeline.summaryAt) return { kind: "summary" };
  if (elapsed >= timeline.restAt) return { kind: "rest" };
  const index = timeline.beats.findIndex((b) => elapsed < b.end);
  if (index === -1 || elapsed < timeline.beats[index].start) return { kind: "intro" };
  return { kind: "beat", index, elapsed: elapsed - timeline.beats[index].start };
}

/** Points each player has been shown to earn so far; equals the round's deltas by the summary. */
export function creditedPoints(timeline: RevealTimeline, elapsed: number): Record<string, number> {
  const credited: Record<string, number> = {};
  const add = (id: string, points: number) => {
    credited[id] = (credited[id] ?? 0) + points;
  };
  for (const { option, start } of timeline.beats) {
    if (elapsed < start + BEAT_CUES.credit) break;
    const pickers = option.voters ?? [];
    if (option.correct) {
      for (const p of pickers) add(p.id, SICMIK_POINTS.correct);
    } else {
      for (const a of option.authors ?? []) add(a.id, pickers.length * SICMIK_POINTS.perFooled);
    }
  }
  return credited;
}
