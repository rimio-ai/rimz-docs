// The scene engine: the world at time t is a pure fold of the scene's beats and
// tweens over its initial world, so seeking, looping, the key frame, SSR,
// reduced motion and tests all read the same function.

export type Beat<W> = { at: number; apply: (w: W) => void };

/** A continuous value: `set` receives `a` → `b` eased linearly over [from, to]. */
export type Tween<W> = { from: number; to: number; a: number; b: number; set: (w: W, v: number) => void };

export type Scene<W> = {
  id: string;
  label: string;
  caption: string;
  /** What the room shows, in one plain line for a screen reader: the grid itself is a picture. */
  summary: string;
  /** Its clocks run minutes per second; the caption says so. */
  timeLapse?: boolean;
  durationMs: number;
  keyFrameMs: number;
  initial: W;
  beats: Beat<W>[];
  tweens: Tween<W>[];
};

/**
 * Apply every beat and tween that has started by `t`, in start order, to a copy
 * of the initial world. A later start overrides an earlier one, so a beat can
 * end a tween's effect and a tween can take over a value a beat set.
 */
export function worldAt<W>(scene: Scene<W>, t: number): W {
  const w = structuredClone(scene.initial);
  const steps: [number, number, (w: W) => void][] = [];
  scene.beats.forEach((b, i) => {
    if (b.at <= t) steps.push([b.at, i, b.apply]);
  });
  scene.tweens.forEach((tw, i) => {
    if (tw.from > t) return;
    const k = tw.to > tw.from ? Math.min(1, (t - tw.from) / (tw.to - tw.from)) : 1;
    steps.push([tw.from, scene.beats.length + i, (w) => tw.set(w, tw.a + (tw.b - tw.a) * k)]);
  });
  steps.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  for (const [, , apply] of steps) apply(w);
  return w;
}
