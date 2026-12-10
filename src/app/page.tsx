import './landing.css';

import type { Metadata } from 'next';
import Link from 'next/link';
import { Geist, JetBrains_Mono } from 'next/font/google';
import localFont from 'next/font/local';
import {
  appName,
  appDescription,
  docsRoute,
  productGitHubUrl,
  siteUrl,
  withBasePath,
} from '@/lib/shared';
import { latestRelease } from '@/lib/versions';
import { Gallery, InstallTabs, SceneTabs } from '@/components/landing/interactive';
import { Showcase } from '@/components/landing/showcase/showcase';
import { DotField } from '@/components/landing/dot-field';
import { agentMarks } from '@/components/landing/agent-logos';
import { JsonLd } from '@/components/json-ld';
import {
  capabilities,
  gallery,
  installMethods,
  leavesAlone,
  scenes,
} from '@/components/landing/content';

const sans = Geist({
  subsets: ['latin'],
  variable: '--font-rimz-sans',
  display: 'swap',
});

const mono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '700'],
  variable: '--font-rimz-mono',
  display: 'swap',
});

/** A Nerd Font subset of JetBrains Mono for the room demo: only the cells it draws. */
const nerd = localFont({
  src: [
    { path: '../components/landing/fonts/rimz-nerd-400.woff2', weight: '400', style: 'normal' },
    { path: '../components/landing/fonts/rimz-nerd-700.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-rimz-nerd',
  display: 'swap',
});

const assetBase = '/docs-assets/main';

const title = 'RimZ: one human, a fleet of coding agents';
const websiteJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: appName,
  alternateName: 'RimZ Documentation',
  url: siteUrl + '/',
  description: appDescription,
  sameAs: productGitHubUrl,
};

export const metadata: Metadata = {
  title: { absolute: title },
  description: appDescription,
  alternates: { canonical: siteUrl },
  openGraph: {
    title,
    description: appDescription,
    url: siteUrl,
    images: assetBase + '/rimz-full.png',
  },
};

const slides = gallery.map((item) => ({
  src: withBasePath(assetBase + '/' + item.shot),
  alt: item.alt,
  label: item.label,
  caption: item.caption,
  width: item.width,
  height: item.height,
}));

/** Small square glyph that leads every eyebrow label, SpaceX-style. */
function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <p className="eyebrow">
      <i aria-hidden="true" className="sq" />
      {children}
    </p>
  );
}

/** A hairline with the amber tick at its start: the page's section divider. */
function Rule() {
  return <div aria-hidden="true" className="rule" />;
}

function Chevron() {
  return (
    <svg aria-hidden="true" className="chev" viewBox="0 0 8 12">
      <path d="M1.5 1.5 6 6l-4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

/** The little readout to the right of each capability row. */
function Widget({ kind }: { kind: (typeof capabilities)[number]['widget'] }) {
  switch (kind) {
    case 'cockpit':
      return (
        <div className="w">
          <div className="w-row">
            <span>
              <b className="k-yellow">? 1</b> <b className="mute">! 0</b> <b className="mute">‖ 0</b>{' '}
              <b className="k-green">✓ 3</b>
            </span>
            <span>
              <b className="k-orange">⢿ 4</b> <b className="k-violet">☾ 1</b>
            </span>
          </div>
          <div className="w-row hl">
            <span>
              <b className="k-yellow blink">?</b> <b className="k-claude">claude</b>
              <span className="mute"> · Fable 5</span>
            </span>
            <span className="k-yellow">needs you</span>
          </div>
          <div className="w-row">
            <span>
              <b className="k-orange">⢿</b> <b className="k-codex">coder</b>
              <span className="mute"> · GPT 5.5</span>
            </span>
            <span className="k-green">$4.12</span>
          </div>
        </div>
      );
    case 'team':
      return (
        <div className="w">
          <div className="w-row">
            <span>
              <b>forge</b>
              <span className="mute">#feat-auth</span>
            </span>
            <span className="mute">
              <b className="k-green">● ●</b> <b className="k-orange">◉</b> ○
            </span>
          </div>
          <div className="w-row">
            <span>
              <b className="k-green">✓</b> <b className="k-claude">planner</b>
            </span>
            <span className="mute">Opus 4.8</span>
          </div>
          <div className="w-row">
            <span>
              <b className="k-orange">⢿</b> <b className="k-codex">coder</b>
            </span>
            <span className="mute">GPT 5.5</span>
          </div>
          <div className="w-row">
            <span>
              <b className="k-violet">☾</b> <b className="k-claude">reviewer</b>
            </span>
            <span className="mute">Fable 5</span>
          </div>
        </div>
      );
    case 'message':
      return (
        <div className="w">
          <div className="w-row cmdline">
            <span>
              <span className="k-green">$</span> rimz message <span className="k-cyan">--steer</span> @codex{' '}
              <span className="k-yellow">&quot;parser test first&quot;</span>
            </span>
          </div>
          <div className="w-row">
            <span className="mute">↧ delivered into the live turn</span>
            <span className="k-green">✓</span>
          </div>
          <div className="w-row">
            <span className="mute">@coder → @reviewer · at turn end</span>
            <span className="mute">queued</span>
          </div>
        </div>
      );
    case 'loop':
      return (
        <div className="w">
          <div className="w-row cmdline">
            <span>
              <span className="k-green">$</span> rimz loop add watchdog <span className="k-cyan">--every</span> 15m
            </span>
          </div>
          <div className="w-row">
            <span>
              <span className="k-yellow">5h</span> <span className="budget">▰▰▰▰▰▰▰▰▰▰▰▰▰▰▰</span>
              <span className="mute">▱▱▱▱▱▱</span>
            </span>
            <span className="mute">↻ 1h47m</span>
          </div>
          <div className="w-row">
            <span className="mute">room budget</span>
            <span>
              <span className="k-green">$38.20</span> <span className="mute">/ $50.00</span>
            </span>
          </div>
        </div>
      );
    case 'remote':
      return (
        <div className="w">
          <div className="w-row cmdline">
            <span>
              <span className="k-green">$</span> rimz remote connect dev
            </span>
          </div>
          <div className="w-row">
            <span className="mute">room rebuilt · 6 agents where you left them</span>
            <span className="k-green">✓</span>
          </div>
          <div className="w-row">
            <span className="mute">⇅ rc · asks forwarded to your phone</span>
            <span className="k-green">on</span>
          </div>
        </div>
      );
  }
}

export default function HomePage() {
  const docsUrl = withBasePath(docsRoute + '/');
  const quickstartUrl = withBasePath(docsRoute + '/getting-started/quickstart/');
  const agentSupportUrl = withBasePath(docsRoute + '/reference/agent-support/');
  const securityUrl = withBasePath(docsRoute + '/help/security/');
  const releaseUrl = latestRelease
    ? productGitHubUrl + '/releases/tag/' + latestRelease.ref
    : productGitHubUrl + '/releases';
  const year = new Date().getFullYear();

  return (
    <div className={'landing ' + sans.variable + ' ' + mono.variable + ' ' + nerd.variable}>
      <JsonLd data={websiteJsonLd} />

      <header className="nav">
        <div className="nav-inner wrap">
          <Link aria-label="RimZ home" className="wordmark" href="/">
            RimZ
            <span aria-hidden="true" className="cursor" />
          </Link>
          <nav aria-label="Primary" className="nav-links">
            <Link href={quickstartUrl}>Quickstart</Link>
            <Link href={docsUrl}>Docs</Link>
            <Link href={agentSupportUrl}>Agents</Link>
            <a href={productGitHubUrl}>GitHub</a>
          </nav>
          <div className="nav-cta">
            <a className="btn btn-primary btn-sm" href="#install">
              Install <Chevron />
            </a>
          </div>
        </div>
      </header>

      <main>
        {/* ---------- hero ---------- */}
        <section className="hero" id="top">
          <div className="wrap hero-inner">
            <Eyebrow>The control room for coding agents</Eyebrow>
            <h1>
              One human.
              <br />A fleet of coding agents.
            </h1>
            <Rule />
            <div className="hero-stage">
              <DotField className="hero-field" />
            </div>
            <div className="hero-foot">
              <div>
                <p className="hero-sub">
                  RimZ runs your stock agent CLIs inside the tmux or Zellij you already use, shows you which agent
                  needs you, and keeps the rest working.
                </p>
                <div className="btn-row">
                  <a className="btn btn-primary" href="#install">
                    Install RimZ <Chevron />
                  </a>
                  <Link className="btn btn-ghost" href={docsUrl}>
                    Read the docs <Chevron />
                  </Link>
                </div>
              </div>
              <div className="hero-side">
                <ul className="hero-facts">
                  <li>
                    It opens a session of its own beside yours: it never attaches to the sessions you run or edits
                    your tmux or Zellij config.
                  </li>
                  <li>
                    With your consent, it adds reporting hooks to your agents’ configs, beside your own;{' '}
                    <code>rimz hooks uninstall</code> removes them.{' '}
                    <Link href={securityUrl}>
                      What RimZ touches <Chevron />
                    </Link>
                  </li>
                </ul>
                {latestRelease ? (
                  <a className="badge" href={releaseUrl}>
                    <span className="badge-tag">Latest</span>
                    <span className="badge-main">{latestRelease.ref}</span>
                    <span className="badge-side">
                      Release notes <Chevron />
                    </span>
                  </a>
                ) : null}
              </div>
            </div>
          </div>
        </section>

        {/* ---------- the live room ---------- */}
        <section className="showcase" id="showcase" aria-label="A RimZ room, simulated in your browser">
          <Showcase />
        </section>

        {/* ---------- supported agents ---------- */}
        <section className="wrap agents" id="agents">
          <ul className="agent-grid">
            {agentMarks.map(({ name, tier, color, Mark }) => (
              <li className={'agent ' + tier} key={name} style={{ '--brand': color } as React.CSSProperties}>
                <Mark className="agent-glyph" />
                <span>{name}</span>
              </li>
            ))}
          </ul>
          <p className="agents-sub">
            Works with the agent CLIs you already use, unmodified. Claude Code and Codex are fully supported; the
            dimmer ones are alpha or experimental.{' '}
            <Link href={agentSupportUrl}>
              Per-agent detail <Chevron />
            </Link>
          </p>
        </section>

        {/* ---------- capabilities ---------- */}
        <section className="wrap section">
          <Eyebrow>What it does</Eyebrow>
          <h2>Quiet until an agent needs you.</h2>
          <Rule />
          <ol className="caps">
            {capabilities.map((cap) => (
              <li className="cap" key={cap.n}>
                <span aria-hidden="true" className="cap-n">
                  {cap.n}
                </span>
                <div className="cap-text">
                  <h3>{cap.title}</h3>
                  <p>{cap.body}</p>
                  <Link className="more" href={withBasePath(cap.href)}>
                    Learn more <Chevron />
                  </Link>
                </div>
                <div aria-hidden="true" className="cap-widget">
                  <Widget kind={cap.widget} />
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* ---------- the real thing ---------- */}
        <section className="wrap section">
          <Eyebrow>Real screenshots</Eyebrow>
          <h2>The room itself.</h2>
          <Rule />
          <div className="shots">
            <Gallery slides={slides} />
          </div>
        </section>

        {/* ---------- everyday moves ---------- */}
        <section className="wrap section">
          <Eyebrow>Everyday moves</Eyebrow>
          <h2>One CLI for you, your scripts, and your agents.</h2>
          <Rule />
          <p className="lede">
            These commands work from any pane in the room and from any script or CI job that can reach it. They
            build on each other: a profile becomes a team, the team gets its own worktree, its agents take messages,
            and a schedule runs the whole thing overnight.
          </p>
          <SceneTabs scenes={scenes} />
        </section>

        {/* ---------- install ---------- */}
        <section className="wrap section" id="install">
          <Eyebrow>Get started</Eyebrow>
          <h2>Install in one line.</h2>
          <Rule />
          <div className="start">
            <div className="start-l">
              <InstallTabs methods={installMethods} />
              <p className="start-next">
                Then run <code>rimz</code> in your project and start agents the way you already do.{' '}
                <Link href={quickstartUrl}>
                  Quickstart <Chevron />
                </Link>
              </p>
            </div>
            <div className="start-r">
              <p className="start-k">What stays exactly as it is:</p>
              <ul className="checks">
                {leavesAlone.map((item) => (
                  <li key={item}>
                    <svg aria-hidden="true" viewBox="0 0 12 12">
                      <path d="m2 6.5 2.5 2.5L10 3" fill="none" stroke="currentColor" strokeWidth="1.4" />
                    </svg>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      </main>

      <footer className="foot">
        <DotField className="foot-field" variant="band" />
        <div className="wrap foot-grid">
          <div className="foot-brand">
            <span className="wordmark">
              RimZ
              <span aria-hidden="true" className="cursor" />
            </span>
            <p>Built with RimZ, by a fleet of agents and the humans who answer them.</p>
          </div>
          <div className="foot-col">
            <h4>Docs</h4>
            <Link href={quickstartUrl}>Quickstart</Link>
            <Link href={docsUrl}>Guide</Link>
            <Link href={agentSupportUrl}>Agent support</Link>
          </div>
          <div className="foot-col">
            <h4>Project</h4>
            <a href={productGitHubUrl}>GitHub</a>
            <a href={releaseUrl}>Releases</a>
            <a href={productGitHubUrl + '/blob/main/LICENSE'}>License</a>
          </div>
          <div className="foot-col">
            <h4>For agents</h4>
            <a href={withBasePath('/llms.txt')}>llms.txt</a>
            <a href={withBasePath('/llms-full.txt')}>llms-full.txt</a>
          </div>
        </div>
        <div className="wrap foot-bottom">
          <Rule />
          <span>
            © {year} RimZ · MIT
          </span>
        </div>
      </footer>
    </div>
  );
}
