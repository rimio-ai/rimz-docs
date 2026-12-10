'use client';

import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import { onTabKeyDown } from '../interactive.tsx';
import { CellGrid } from './cell-grid.tsx';
import { worldAt } from './engine.ts';
import type { Kind } from './palette.ts';
import { composeRoom, ROOM_COLS, ROOM_ROWS, TICK_MS } from './room.ts';
import { livingCards } from './scenes/living-cards.ts';
import { mixedCrew } from './scenes/mixed-crew.ts';
import { teams } from './scenes/teams.ts';
import { SIDEBAR_COLS } from './sidebar.ts';

const SCENES = [teams, mixedCrew, livingCards];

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
 * The tour's clock. `run` counts scene starts, so a pick made during one run
 * lapses when the scene restarts. Autoplay advances scene by scene until the
 * visitor picks a tab; a picked scene plays once and holds its last frame
 * while `t` keeps counting for the spinners.
 */
type Play = { index: number; t: number; auto: boolean; started: boolean; run: number };

function advance(play: Play, action: { pick: number } | 'tick'): Play {
  if (action !== 'tick') return { index: action.pick, t: 0, auto: false, started: true, run: play.run + 1 };
  // The server drew the first scene's key frame; the tour itself starts from 0.
  if (!play.started) return { ...play, t: 0, started: true, run: play.run + 1 };
  const t = play.t + TICK_MS;
  if (t < SCENES[play.index].durationMs || !play.auto) return { ...play, t };
  return { ...play, index: (play.index + 1) % SCENES.length, t: 0, run: play.run + 1 };
}

/**
 * The room replica: scenes played on a 180×52 cell grid under a strip of
 * scene tabs. The server renders the first scene's key frame; the clock runs
 * only while the room is in view and motion is allowed. Clicking a card
 * selects it, and clicking a provider tab shows that provider, until the
 * scene next moves the selection, as a real sidebar click does.
 */
export function Showcase() {
  const roomRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const reduced = useSyncExternalStore(subscribeReduced, () => matchMedia(REDUCED).matches, () => false);
  const running = useOnScreen(roomRef) && !reduced;
  const [play, dispatch] = useReducer(advance, { index: 0, t: SCENES[0].keyFrameMs, auto: true, started: false, run: 0 });
  const [pick, setPick] = useState<{ id: string; at: number; run: number } | null>(null);
  const [providerPick, setProviderPick] = useState<{ kind: Kind; from?: Kind; at: number; run: number } | null>(null);
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => dispatch('tick'), TICK_MS);
    return () => clearInterval(timer);
  }, [running]);

  // The selected pill slides to its tab; a resize re-measures it.
  useLayoutEffect(() => {
    const list = listRef.current!;
    const observer = new ResizeObserver(() => {
      const tab = list.querySelectorAll<HTMLElement>('[role="tab"]')[play.index];
      setPill({ left: tab.offsetLeft, width: tab.offsetWidth });
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, [play.index]);

  const scene = SCENES[play.index];
  const t = reduced ? scene.keyFrameMs : Math.min(play.t, scene.durationMs);
  const world = useMemo(() => worldAt(scene, t), [scene, t]);
  const selection = pick && pick.run === play.run && pick.at >= world.selectionAt ? pick.id : world.selection;
  const kindOf = (id: string) => world.groups.flatMap((g) => g.cards).find((c) => c.id === id)?.kind;
  const selectedKind = kindOf(selection);
  // A provider pick holds until the selection moves to another provider's agent (render/mod.rs::dashboard_pick).
  const provider =
    providerPick && providerPick.run === play.run && providerPick.at >= world.selectionAt && providerPick.from === selectedKind
      ? providerPick.kind
      : undefined;
  const clock = reduced ? scene.keyFrameMs : play.t;
  const { rows, hits } = useMemo(() => composeRoom(world, { t: clock, selection, provider }), [world, clock, selection, provider]);

  const target = (e: React.MouseEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const col = Math.floor(((e.clientX - box.left) / box.width) * ROOM_COLS);
    const row = Math.floor(((e.clientY - box.top) / box.height) * ROOM_ROWS);
    if (col >= SIDEBAR_COLS) return undefined;
    const tab = hits.tabs.find((h) => row === h.top && col >= h.left && col < h.left + h.width);
    if (tab) return { tab: tab.kind };
    const card = hits.cards.find((h) => row >= h.top && row < h.top + h.height);
    return card && { card: card.id };
  };

  const ids = SCENES.map((s) => s.id);
  const pickScene = (id: string) => dispatch({ pick: ids.indexOf(id) });
  const fill = (i: number) => (reduced || !play.started || i > play.index ? 0 : i < play.index ? 1 : Math.min(1, play.t / scene.durationMs));

  return (
    <>
      <div className="fig-head sc-head">
        <span>
          <i aria-hidden="true" className="sq" />A live room, simulated in your browser
        </span>
        <div className="sc-tabs-box">
          <div
            aria-label="Scenes"
            className="sc-tabs"
            data-pill={pill ? '' : undefined}
            onKeyDown={(e) => onTabKeyDown(e, ids, scene.id, pickScene)}
            ref={listRef}
            role="tablist"
          >
            {pill && <span aria-hidden="true" className="sc-pill" style={{ left: pill.left, width: pill.width }} />}
            {SCENES.map((s, i) => (
              <button
                aria-controls="sc-panel"
                aria-selected={i === play.index}
                className="sc-tab"
                id={'sc-tab-' + s.id}
                key={s.id}
                onClick={() => pickScene(s.id)}
                role="tab"
                tabIndex={i === play.index ? 0 : -1}
                type="button"
              >
                {s.label}
              </button>
            ))}
          </div>
          <div aria-hidden="true" className="sc-progress">
            {SCENES.map((s, i) => (
              <i key={s.id}>
                <b style={{ transform: 'scaleX(' + fill(i) + ')' }} />
              </i>
            ))}
          </div>
        </div>
        <span className="fig-hint">Click a card</span>
      </div>
      <div aria-describedby="sc-caption" aria-labelledby={'sc-tab-' + scene.id} id="sc-panel" role="tabpanel">
        <div className="sc-frame">
          <div className="sc-room" ref={roomRef}>
            <div className="sc-bar" aria-hidden="true">
              <span className="lights">
                <i />
                <i />
                <i />
              </span>
              <span className="sc-title">{world.workspace} — rimz</span>
            </div>
            <div
              className={'sc-grid' + (play.run ? ' sc-fade' : '')}
              aria-hidden="true"
              key={play.run}
              onClick={(e) => {
                const hit = target(e);
                if (hit?.tab) setProviderPick({ kind: hit.tab, from: selectedKind, at: t, run: play.run });
                else if (hit?.card) {
                  setPick({ id: hit.card, at: t, run: play.run });
                  if (kindOf(hit.card) !== providerPick?.from) setProviderPick(null);
                }
              }}
              onMouseMove={(e) => {
                e.currentTarget.style.cursor = target(e) ? 'pointer' : '';
              }}
            >
              <CellGrid rows={rows} />
            </div>
          </div>
        </div>
        <p className="fig-cap" id="sc-caption">
          {scene.caption}
          {scene.timeLapse && <span className="sc-lapse"> (time-lapse)</span>}
        </p>
      </div>
    </>
  );
}
