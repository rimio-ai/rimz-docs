'use client';

import Link from 'next/link';
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';

/** The page's copy affordance: it reads "copied" for two seconds and says so to screen readers. */
function CopyButton({ label, text, tone }: { label: string; text: string; tone: 'on-dark' | 'on-light' }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <>
      <button
        aria-label={label}
        className={'copy-btn ' + tone + (copied ? ' ok' : '')}
        onClick={() => {
          void navigator.clipboard?.writeText(text).catch(() => undefined);
          setCopied(true);
        }}
        type="button"
      >
        {copied ? 'copied' : 'copy'}
      </button>
      <span aria-live="polite" className="sr-only">
        {copied ? 'Copied to the clipboard' : ''}
      </span>
    </>
  );
}

/**
 * Arrow-key navigation for a tablist, per the ARIA tabs pattern: Left and
 * Right step through the tabs and wrap at the ends, Home and End jump to the
 * ends, and focus follows selection. Paired with a roving `tabIndex` on the
 * buttons, this makes the strip one Tab stop instead of three.
 */
export function onTabKeyDown(
  event: KeyboardEvent<HTMLDivElement>,
  ids: string[],
  current: string,
  setActive: (id: string) => void,
) {
  const from = ids.indexOf(current);
  const last = ids.length - 1;
  let next: number;

  if (event.key === 'ArrowRight') next = from === last ? 0 : from + 1;
  else if (event.key === 'ArrowLeft') next = from === 0 ? last : from - 1;
  else if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = last;
  else return;

  event.preventDefault();
  setActive(ids[next]);
  event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
}

export type NavLink = { href: string; label: string; external?: boolean };

/**
 * The primary nav: inline links on wide screens and, below 640 px, a Menu
 * button that discloses them in a panel under the header. Escape closes the
 * panel and hands focus back to the button; following a link closes it.
 */
export function NavMenu({ links }: { links: NavLink[] }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <button
        aria-controls="site-nav"
        aria-expanded={open}
        className="nav-menu"
        onClick={() => setOpen(!open)}
        ref={button}
        type="button"
      >
        Menu
      </button>
      <nav
        aria-label="Primary"
        className="nav-links"
        data-open={open ? '' : undefined}
        id="site-nav"
        onClick={(event) => {
          if ((event.target as Element).closest('a')) setOpen(false);
        }}
      >
        {links.map((link) =>
          link.external ? (
            <a href={link.href} key={link.href}>
              {link.label}
            </a>
          ) : (
            <Link href={link.href} key={link.href} prefetch={false}>
              {link.label}
            </Link>
          ),
        )}
      </nav>
    </>
  );
}

export type Slide = {
  /** The capture at full resolution, opened by the zoom view. */
  src: string;
  /** The same capture as WebP for the page's column: `<thumbs>-<width>.webp`. */
  thumbs: string;
  alt: string;
  label: string;
  caption: string;
  width: number;
  height: number;
};

const ADVANCE_MS = 6500;
const THUMB_WIDTHS = [1168, 2336];

/**
 * The real screenshots. Advances on its own so the page shows more than one
 * view without demanding a click, but stops for good the moment the reader
 * takes manual control, and never starts under `prefers-reduced-motion`.
 *
 * At the page's width a capture's terminal text is a few pixels tall, so a
 * click on it opens the zoom view: the capture at its own resolution in a
 * modal dialog that scrolls. Escape closes it and focus returns to the shot.
 */
export function Gallery({ slides }: { slides: Slide[] }) {
  const [index, setIndex] = useState(0);
  const [engaged, setEngaged] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [zoomed, setZoomed] = useState<Slide | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const reduced = useRef(false);
  const ids = slides.map((slide) => slide.src);

  useEffect(() => {
    reduced.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  useEffect(() => {
    if (engaged || hovered || reduced.current) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % slides.length), ADVANCE_MS);
    return () => clearInterval(timer);
  }, [engaged, hovered, slides.length]);

  useEffect(() => {
    if (zoomed) dialog.current?.showModal();
  }, [zoomed]);

  const go = (next: number) => {
    setEngaged(true);
    setIndex(next);
  };

  return (
    <div
      aria-label="Views of the room"
      aria-roledescription="carousel"
      className="gallery"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setHovered(false);
      }}
      onFocus={() => setHovered(true)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      role="group"
    >
      <div className="gallery-head">
        <div
          aria-label="Choose a view"
          className="tabs"
          onKeyDown={(event) => onTabKeyDown(event, ids, ids[index], (id) => go(ids.indexOf(id)))}
          role="tablist"
        >
          {slides.map((slide, position) => (
            <button
              aria-controls="gallery-panel"
              aria-selected={position === index}
              className="tab"
              id={'gallery-tab-' + position}
              key={slide.src}
              onClick={() => go(position)}
              role="tab"
              tabIndex={position === index ? 0 : -1}
              type="button"
            >
              {slide.label}
            </button>
          ))}
        </div>
        <span className="fig-hint hint-hover">Click a view to zoom in</span>
        <span className="fig-hint hint-touch">Tap a view to zoom in</span>
      </div>

      <div aria-labelledby={'gallery-tab-' + index} id="gallery-panel" role="tabpanel">
        <div className="gallery-viewport">
          {slides.map((slide, position) => (
            <button
              aria-label={'Zoom in: ' + slide.label}
              className="gallery-slide"
              inert={position !== index}
              key={slide.src}
              onClick={() => setZoomed(slide)}
              type="button"
            >
              {/* Static export serves images as they are, so next/image would drop the srcset. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                alt={slide.alt}
                className="shot"
                decoding="async"
                height={slide.height}
                loading="lazy"
                sizes="(max-width: 1232px) 100vw, 1168px"
                src={slide.thumbs + '-' + THUMB_WIDTHS[0] + '.webp'}
                srcSet={THUMB_WIDTHS.map((w) => slide.thumbs + '-' + w + '.webp ' + w + 'w').join(', ')}
                width={slide.width}
              />
            </button>
          ))}
        </div>

        <p aria-live="polite" className="shot-cap">
          {slides[index].caption}
        </p>
      </div>

      <dialog
        aria-label={zoomed ? zoomed.label + ' at full size' : undefined}
        className="zoom"
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        onClose={() => setZoomed(null)}
        ref={dialog}
      >
        {zoomed ? (
          <>
            <form className="zoom-bar" method="dialog">
              <span>{zoomed.caption}</span>
              <button className="copy-btn on-dark" type="submit">
                close
              </button>
            </form>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img alt={zoomed.alt} height={zoomed.height / 2} src={zoomed.src} width={zoomed.width / 2} />
          </>
        ) : null}
      </dialog>
    </div>
  );
}

export type CodeToken = { text: string; kind?: 'cmd' | 'flag' | 'str' };
export type CodeLine = { tokens: CodeToken[]; comment?: string };

function renderTokens(tokens: CodeToken[]) {
  return tokens.map((token, index) => (
    <span className={token.kind ? `tok-${token.kind}` : undefined} key={index}>
      {token.text}
    </span>
  ));
}

/** Dark terminal panel with a copy button in its title bar. */
export function Terminal({
  title,
  lines,
  raw,
}: {
  title: string;
  lines: CodeLine[];
  raw: string;
}) {
  return (
    <div className="term">
      <div className="term-bar">
        <span aria-hidden="true" className="lights">
          <i />
          <i />
          <i />
        </span>
        <span className="title">{title}</span>
        <CopyButton label="Copy commands" text={raw} tone="on-dark" />
      </div>
      <div className="term-body">
        {lines.map((line, index) => (
          <div className="code-line" key={index}>
            <span className="cmd">{renderTokens(line.tokens)}</span>
            {line.comment ? <span className="cmt">{line.comment}</span> : null}
          </div>
        ))}
      </div>
    </div>
  );
}

export type Scene = {
  id: string;
  label: string;
  lede: ReactNode;
  title: string;
  lines: CodeLine[];
  raw: string;
};

/** Tabbed terminal scenes for the everyday-moves section. */
export function SceneTabs({ scenes }: { scenes: Scene[] }) {
  const [active, setActive] = useState(scenes[0].id);
  const scene = scenes.find((item) => item.id === active) ?? scenes[0];
  const ids = scenes.map((item) => item.id);

  return (
    <div>
      <div
        aria-label="Everyday moves"
        className="tabs"
        onKeyDown={(event) => onTabKeyDown(event, ids, scene.id, setActive)}
        role="tablist"
      >
        {scenes.map((item) => (
          <button
            aria-controls="scene-panel"
            aria-selected={item.id === scene.id}
            className="tab"
            id={`scene-tab-${item.id}`}
            key={item.id}
            onClick={() => setActive(item.id)}
            role="tab"
            tabIndex={item.id === scene.id ? 0 : -1}
            type="button"
          >
            {item.label}
          </button>
        ))}
      </div>
      <div
        aria-labelledby={`scene-tab-${scene.id}`}
        id="scene-panel"
        role="tabpanel"
      >
        <p className="lede">{scene.lede}</p>
        <Terminal lines={scene.lines} raw={scene.raw} title={scene.title} />
      </div>
    </div>
  );
}

export type InstallMethod = {
  id: string;
  label: string;
  /** The command, on one line. It is both what is shown and what is copied. */
  command: string;
  /**
   * The substring set in full ink against the rest of the muted command: on a
   * long URL it is the segment the reader needs to verify before pasting the
   * line into a shell, and picking it out saves reading the whole thing.
   */
  emphasis?: string;
};

/**
 * Shows a pipeline one stage per line, joined by a continuation backslash, so
 * the `| sh` that runs it stays in view while a long URL scrolls; the copy
 * button still takes the one-line command. Then splits the text around its
 * emphasised segment, on the first match.
 */
function renderCommand({ command, emphasis }: InstallMethod) {
  const shown = command.replaceAll(' | ', ' \\\n    | ');
  const at = emphasis ? shown.indexOf(emphasis) : -1;
  if (at < 0 || !emphasis) return shown;

  return (
    <>
      {shown.slice(0, at)}
      <b className="em">{emphasis}</b>
      {shown.slice(at + emphasis.length)}
    </>
  );
}

/**
 * The install command, as one self-contained block: the method switcher and
 * the copy button ride in the block's own header rather than floating above
 * it, so the control and the surface it controls read as one object.
 *
 * Every method is rendered into the same grid cell and the inactive ones are
 * hidden with `visibility`, which keeps them out of the accessibility tree
 * while still letting them set the block's height. The block is therefore as
 * tall as its longest command and switching tabs cannot move the page.
 *
 * No `$` prompt: the tab already says this is a shell command, and the glyph
 * is one more thing to mis-select when copying by hand.
 */
export function InstallTabs({ methods }: { methods: InstallMethod[] }) {
  const [active, setActive] = useState(methods[0].id);
  const method = methods.find((item) => item.id === active) ?? methods[0];
  const ids = methods.map((item) => item.id);

  return (
    <div className="install">
      <div className="install-head">
        <div
          aria-label="Install method"
          className="install-tabs"
          onKeyDown={(event) => onTabKeyDown(event, ids, method.id, setActive)}
          role="tablist"
        >
          {methods.map((item) => (
            <button
              aria-controls={`install-panel-${item.id}`}
              aria-selected={item.id === method.id}
              className="install-tab"
              id={`install-tab-${item.id}`}
              key={item.id}
              onClick={() => setActive(item.id)}
              role="tab"
              tabIndex={item.id === method.id ? 0 : -1}
              type="button"
            >
              {item.label}
            </button>
          ))}
        </div>
        <CopyButton label={`Copy the ${method.label} command`} text={method.command} tone="on-light" />
      </div>

      <div className="install-body">
        {methods.map((item) => {
          const on = item.id === method.id;
          return (
            <pre
              aria-labelledby={`install-tab-${item.id}`}
              className="install-cmd"
              data-on={on ? '' : undefined}
              id={`install-panel-${item.id}`}
              key={item.id}
              role="tabpanel"
              tabIndex={on ? 0 : -1}
            >
              {renderCommand(item)}
            </pre>
          );
        })}
      </div>
    </div>
  );
}
