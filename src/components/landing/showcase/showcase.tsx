'use client';

import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import { onTabKeyDown } from '../interactive.tsx';
import { CellGrid } from './cell-grid.tsx';
import { worldAt } from './engine.ts';
import type { Kind } from './palette.ts';
import { composeRoom, ROOM_COLS, ROOM_ROWS, TICK_MS, type RoomSize } from './room.ts';
import { limits } from './scenes/limits.ts';
import { livingCards } from './scenes/living-cards.ts';
import { mixedCrew } from './scenes/mixed-crew.ts';
import { stats } from './scenes/stats.ts';
import { teams } from './scenes/teams.ts';
import { workflows } from './scenes/workflows.ts';
import { helpLegend, SIDEBAR_COLS } from './sidebar.ts';

const SCENES = [teams, mixedCrew, livingCards, workflows, limits, stats];
const IDS = SCENES.map((s) => s.id);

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

/** The room's size in cells, as the stylesheet sets it for the viewport (`--cols` and `--rows`). */
function useRoomSize(ref: React.RefObject<HTMLElement | null>): RoomSize {
  const [size, setSize] = useState<RoomSize>({ cols: ROOM_COLS, rows: ROOM_ROWS });
  useLayoutEffect(() => {
    const room = ref.current!;
    const read = () => {
      const css = getComputedStyle(room);
      const cols = Number(css.getPropertyValue('--cols'));
      const rows = Number(css.getPropertyValue('--rows'));
      setSize((s) => (s.cols === cols && s.rows === rows ? s : { cols, rows }));
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(room);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

/**
 * The tour's clock. `run` counts scene starts, so a pick made during one run
 * lapses when the scene restarts. Autoplay advances scene by scene until the
 * visitor takes over (picks a tab, a card or a provider, or focuses the room);
 * then the scene plays once and holds its last frame while `t` keeps counting
 * for the spinners.
 */
type Play = { index: number; t: number; auto: boolean; started: boolean; run: number };

function advance(play: Play, action: { pick: number } | 'tick' | 'hold'): Play {
  if (action === 'hold') return play.auto ? { ...play, auto: false } : play;
  if (action !== 'tick') return { index: action.pick, t: 0, auto: false, started: true, run: play.run + 1 };
  // The server drew the first scene's key frame; the tour itself starts from 0.
  if (!play.started) return { ...play, t: 0, started: true, run: play.run + 1 };
  const t = play.t + TICK_MS;
  if (t < SCENES[play.index].durationMs || !play.auto) return { ...play, t };
  return { ...play, index: (play.index + 1) % SCENES.length, t: 0, run: play.run + 1 };
}

/** Rows and cells to CSS lengths in the room's own units. */
const rowsOf = (n: number) => 'calc(var(--rh) * ' + n + ')';
const cellsOf = (n: number) => 'calc(var(--cw) * ' + n + ')';
const place = (box: { top: number; left: number; width: number; height: number }) => ({
  width: cellsOf(box.width),
  height: rowsOf(box.height),
  transform: 'translate(' + cellsOf(box.left) + ', ' + rowsOf(box.top) + ')',
});

/**
 * The room replica: scenes played on a grid of cells under the scene tabs,
 * 180×52 on a desktop, the selected pane's column on smaller screens. The server
 * renders the first scene's key frame at desktop size; the clock runs only
 * while the room is in view and motion is allowed. A link to
 * `#showcase-<scene>` picks that scene. Clicking a card selects it, and
 * clicking a provider tab shows that provider, until the scene next moves the
 * selection, as a real sidebar click does. The grid is a picture to assistive
 * tech; a button over each card and provider tab, one tab stop with arrow
 * keys between them, gives the keyboard the same picks.
 */
export function Showcase() {
  const roomRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const paneRef = useRef<HTMLDivElement>(null);
  const helpRef = useRef<HTMLButtonElement>(null);
  const legendRef = useRef<HTMLDivElement>(null);
  const legendBoxRef = useRef<HTMLDivElement>(null);
  const size = useRoomSize(roomRef);
  const stacked = size.rows > ROOM_ROWS;
  const reduced = useSyncExternalStore(subscribeReduced, () => matchMedia(REDUCED).matches, () => false);
  const running = useOnScreen(roomRef) && !reduced;
  const [play, dispatch] = useReducer(advance, { index: 0, t: SCENES[0].keyFrameMs, auto: true, started: false, run: 0 });
  const [pick, setPick] = useState<{ id: string; at: number; run: number } | null>(null);
  const [providerPick, setProviderPick] = useState<{ kind: Kind; from?: Kind; at: number; run: number } | null>(null);
  const [pill, setPill] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const [roving, setRoving] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [help, setHelp] = useState(false);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => dispatch('tick'), TICK_MS);
    return () => clearInterval(timer);
  }, [running]);

  // The selected pill slides to its tab, in a row or, on phones, a grid of two rows; a resize re-measures.
  useLayoutEffect(() => {
    const list = listRef.current!;
    const observer = new ResizeObserver(() => {
      const tab = list.querySelectorAll<HTMLElement>('[role="tab"]')[play.index];
      setPill({ left: tab.offsetLeft, top: tab.offsetTop, width: tab.offsetWidth, height: tab.offsetHeight });
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, [play.index]);

  useEffect(() => {
    const open = () => {
      const index = IDS.indexOf(location.hash.match(/^#showcase-(.+)$/)?.[1] ?? '');
      if (index < 0) return;
      dispatch({ pick: index });
      document.getElementById('showcase')!.scrollIntoView();
    };
    // A link to the hash already in the URL fires no hashchange.
    const reopen = (e: MouseEvent) => {
      if ((e.target as Element).closest('a')?.hash === location.hash) open();
    };
    open();
    addEventListener('hashchange', open);
    document.addEventListener('click', reopen);
    return () => {
      removeEventListener('hashchange', open);
      document.removeEventListener('click', reopen);
    };
  }, []);

  const scene = SCENES[play.index];
  const t = reduced ? scene.keyFrameMs : Math.min(play.t, scene.durationMs);
  const world = useMemo(() => worldAt(scene, t), [scene, t]);
  const selection = pick && pick.run === play.run && pick.at >= world.selectionAt ? pick.id : world.selection;
  const kindOf = (id: string) => world.groups.flatMap((g) => g.cards).find((c) => c.id === id)?.kind;
  const selectedKind = kindOf(selection);
  // A provider pick holds until the selection moves to another provider's agent (render/mod.rs::dashboard_pick)
  // or the scene clicks a tab itself.
  const provider =
    providerPick &&
    providerPick.run === play.run &&
    providerPick.at >= world.selectionAt &&
    providerPick.at >= (world.provider?.at ?? 0) &&
    providerPick.from === selectedKind
      ? providerPick.kind
      : undefined;
  const clock = reduced ? scene.keyFrameMs : play.t;
  const { rows, hits } = useMemo(() => composeRoom(world, { t: clock, selection, provider, help, size }), [world, clock, selection, provider, help, size]);

  useEffect(() => {
    if (!help) return;
    legendRef.current!.focus({ preventScroll: true });
    // The box rises from its button, so on a phone it can open above the screen.
    legendBoxRef.current!.scrollIntoView({ block: 'nearest' });
  }, [help]);
  const openHelp = () => {
    dispatch('hold');
    setHelp(true);
  };
  const closeHelp = () => {
    setHelp(false);
    helpRef.current!.focus();
  };

  const pickCard = (id: string) => {
    dispatch('hold');
    setPick({ id, at: t, run: play.run });
    if (kindOf(id) !== providerPick?.from) setProviderPick(null);
    paneRef.current?.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
  };
  const pickProvider = (kind: Kind) => {
    dispatch('hold');
    setProviderPick({ kind, from: selectedKind, at: t, run: play.run });
  };

  const target = (e: React.MouseEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const col = Math.floor(((e.clientX - box.left) / box.width) * size.cols);
    const row = Math.floor(((e.clientY - box.top) / box.height) * size.rows);
    if (col >= SIDEBAR_COLS || row >= ROOM_ROWS) return undefined;
    const tab = hits.tabs.find((h) => row === h.top && col >= h.left && col < h.left + h.width);
    if (tab) return { tab: tab.kind };
    const card = hits.cards.find((h) => row >= h.top && row < h.top + h.height);
    return card && { card: card.id };
  };

  // The room's buttons in reading order: the cards top to bottom, then the provider tabs.
  const keys = [
    ...hits.cards.map((h) => ({ key: 'card:' + h.id, label: h.label, pressed: h.id === selection, pick: () => pickCard(h.id), box: { top: h.top, left: 0, width: SIDEBAR_COLS, height: h.height } })),
    ...hits.tabs.map((h) => ({ key: 'tab:' + h.kind, label: h.label, pressed: h.shown, pick: () => pickProvider(h.kind), box: { top: h.top, left: h.left, width: h.width, height: 1 } })),
  ];
  const stop = keys.find((k) => k.key === roving) ?? keys.find((k) => k.pressed) ?? keys[0];
  const onKeysKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const from = keys.findIndex((k) => k.key === roving);
    const last = keys.length - 1;
    let next: number;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = from === last ? 0 : from + 1;
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = from <= 0 ? last : from - 1;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = last;
    else return;
    e.preventDefault();
    e.currentTarget.querySelectorAll<HTMLElement>('button')[next]?.focus();
  };

  const pickScene = (id: string) => dispatch({ pick: IDS.indexOf(id) });
  // Autoplay shows its progress in the pill; a visitor's pick has none to show.
  const progress = play.auto && play.started && !reduced ? Math.min(1, play.t / scene.durationMs) : 0;

  return (
    <div className="sc-frame">
      <div className="sc-fig">
        <div className="fig-head sc-head">
          <span>
            <i aria-hidden="true" className="sq" />A live room, simulated in your browser
          </span>
          <div
            aria-label="Scenes"
            className="sc-tabs"
            data-pill={pill ? '' : undefined}
            onKeyDown={(e) => onTabKeyDown(e, IDS, scene.id, pickScene)}
            ref={listRef}
            role="tablist"
          >
            {pill && (
              <span
                aria-hidden="true"
                className="sc-pill"
                style={
                  {
                    width: pill.width,
                    height: pill.height,
                    transform: 'translate(' + pill.left + 'px, ' + pill.top + 'px)',
                    '--p': progress,
                  } as React.CSSProperties
                }
              />
            )}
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
          <span className="fig-hint">
            <span className="hint-hover">Click a card · hover any glyph</span>
            <span className="hint-touch">Tap a card to see its pane</span>
          </span>
        </div>
        <div aria-describedby="sc-caption" aria-labelledby={'sc-tab-' + scene.id} id="sc-panel" role="tabpanel">
          <p className="sr-only">{scene.summary}</p>
          <div className="sc-room" ref={roomRef}>
            <div className="sc-bar" aria-hidden="true">
              <span className="lights">
                <i />
                <i />
                <i />
              </span>
              <span className="sc-title">{world.workspace} — rimz</span>
            </div>
            {/* RimZ's help: `?` opens it; any key or click closes it without acting underneath (render/mod.rs::draw_help_overlay). */}
            <div
              className="sc-screen"
              onKeyDown={(e) => {
                if (e.key !== '?' || help) return;
                e.preventDefault();
                openHelp();
              }}
            >
              <div
                className={'sc-grid' + (play.run ? ' sc-fade' : '')}
                aria-hidden="true"
                key={play.run}
                onClick={(e) => {
                  const hit = target(e);
                  if (hit?.tab) pickProvider(hit.tab);
                  else if (hit?.card) pickCard(hit.card);
                }}
                onMouseLeave={() => setHovered(null)}
                onMouseMove={(e) => {
                  const hit = target(e);
                  setHovered(hit?.tab ? 'tab:' + hit.tab : hit?.card ? 'card:' + hit.card : null);
                }}
                style={{ cursor: hovered ? 'pointer' : undefined }}
              >
                <CellGrid rows={rows} />
              </div>
              {stacked && <div aria-hidden="true" className="sc-pane" ref={paneRef} style={{ top: rowsOf(ROOM_ROWS), height: rowsOf(size.rows - ROOM_ROWS) }} />}
              <div aria-label="Agents and providers" className="sc-keys" onFocus={() => dispatch('hold')} onKeyDown={onKeysKeyDown} role="toolbar">
                {keys.map((k) => (
                  <button
                    aria-label={k.label}
                    aria-pressed={k.pressed}
                    className="sc-key"
                    data-hover={k.key === hovered ? '' : undefined}
                    data-tab={k.key.startsWith('tab:') ? '' : undefined}
                    key={k.key}
                    onClick={k.pick}
                    onFocus={() => setRoving(k.key)}
                    style={place(k.box)}
                    tabIndex={k === stop ? 0 : -1}
                    type="button"
                  />
                ))}
              </div>
              <button
                aria-expanded={help}
                aria-haspopup="dialog"
                aria-label="Sidebar help: RimZ’s keys and glyphs"
                className="sc-help"
                onClick={openHelp}
                ref={helpRef}
                style={place({ ...hits.help, height: 1 })}
                type="button"
              />
              {help && (
                <div
                  aria-label="Sidebar help"
                  className="sc-legend"
                  onBlur={(e) => {
                    if (e.currentTarget.contains(e.relatedTarget)) return;
                    setHelp(false);
                    // An outside click on nothing focusable would leave focus on the body.
                    if (!e.relatedTarget) helpRef.current!.focus({ preventScroll: true });
                  }}
                  onClick={closeHelp}
                  onKeyDown={(e) => {
                    if (/^(Shift|Control|Alt|AltGraph|Meta)$/.test(e.key)) return;
                    e.preventDefault();
                    e.stopPropagation();
                    closeHelp();
                  }}
                  ref={legendRef}
                  role="dialog"
                  tabIndex={-1}
                >
                  {hits.legend && (
                    <div className="sc-legend-box" ref={legendBoxRef} style={place(hits.legend)}>
                      <ul className="sr-only">
                        {helpLegend().map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
          <div className="sc-caps">
            {SCENES.map((s) => (
              <p aria-hidden={s === scene ? undefined : true} className="fig-cap" id={s === scene ? 'sc-caption' : undefined} key={s.id}>
                {s.caption}
                {s.timeLapse && <span className="sc-lapse"> (time-lapse)</span>}
              </p>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
