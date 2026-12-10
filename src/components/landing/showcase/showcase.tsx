'use client';

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { CellGrid } from './cell-grid.tsx';
import { worldAt } from './engine.ts';
import { composeRoom, ROOM_COLS, ROOM_ROWS, TICK_MS } from './room.ts';
import { livingCards } from './scenes/living-cards.ts';
import { SIDEBAR_COLS } from './sidebar.ts';

const scene = livingCards;

const REDUCED = '(prefers-reduced-motion: reduce)';

function subscribeReduced(onChange: () => void) {
  const query = matchMedia(REDUCED);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

function subscribeVisibility(onChange: () => void) {
  document.addEventListener('visibilitychange', onChange);
  return () => document.removeEventListener('visibilitychange', onChange);
}

/** True while at least 40% of the element is on screen in a visible tab. */
function useOnScreen(ref: React.RefObject<HTMLElement | null>) {
  const [inView, setInView] = useState(false);
  const tabVisible = useSyncExternalStore(subscribeVisibility, () => document.visibilityState === 'visible', () => false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.4 });
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, [ref]);
  return inView && tabVisible;
}

/**
 * The room replica: a scene played on a 180×52 cell grid. The server renders
 * the key frame; the clock runs only while the room is in view and motion is
 * allowed. A click on a card selects it from that moment until the scene next
 * moves the selection.
 */
export function Showcase() {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useSyncExternalStore(subscribeReduced, () => matchMedia(REDUCED).matches, () => false);
  const running = useOnScreen(ref) && !reduced;
  // Elapsed scene time across loops, starting on the key frame the server drew.
  const [clock, setClock] = useState(scene.keyFrameMs);
  const [pick, setPick] = useState<{ id: string; at: number } | null>(null);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setClock((c) => c + TICK_MS), TICK_MS);
    return () => clearInterval(timer);
  }, [running]);

  const t = reduced ? scene.keyFrameMs : clock % scene.durationMs;
  const loopStart = clock - (clock % scene.durationMs);
  const world = useMemo(() => worldAt(scene, t), [t]);
  const selection = pick && pick.at >= loopStart + world.selectionAt ? pick.id : world.selection;
  const { rows, hits } = useMemo(() => composeRoom(world, { t, selection }), [world, t, selection]);

  const cardAt = (e: React.MouseEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const col = Math.floor(((e.clientX - box.left) / box.width) * ROOM_COLS);
    const row = Math.floor(((e.clientY - box.top) / box.height) * ROOM_ROWS);
    if (col >= SIDEBAR_COLS) return undefined;
    return hits.find((h) => row >= h.top && row < h.top + h.height)?.id;
  };

  return (
    <>
      <div className="sc-frame">
        <div className="sc-room" ref={ref}>
          <div className="sc-bar" aria-hidden="true">
            <span className="lights">
              <i />
              <i />
              <i />
            </span>
            <span className="sc-title">harbor — rimz</span>
          </div>
          <div
            className="sc-grid"
            aria-hidden="true"
            onClick={(e) => {
              const id = cardAt(e);
              if (id) setPick({ id, at: clock });
            }}
            onMouseMove={(e) => {
              e.currentTarget.style.cursor = cardAt(e) ? 'pointer' : '';
            }}
          >
            <CellGrid rows={rows} />
          </div>
        </div>
      </div>
      <p className="fig-cap">
        {scene.caption} <span className="sc-lapse">(time-lapse)</span>
      </p>
    </>
  );
}
