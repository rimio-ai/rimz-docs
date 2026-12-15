'use client';

import { useEffect, useRef } from 'react';

/**
 * A perspective sheet of dots rolling toward the horizon: the page's one
 * piece of pure atmosphere. Cyan dots carry the surface; every fifth row runs
 * in neon yellow, sparser, like the tick marks of an instrument.
 *
 * Plain 2D canvas, no WebGL, to keep the page light. Its cost is main-thread
 * time while the page idles, so it draws at most 30 frames a second, one
 * fill colour per row, stops when it leaves the viewport (and, with
 * requestAnimationFrame, in a hidden tab), and renders a single still frame
 * under prefers-reduced-motion.
 *
 * The relief flattens with distance. Its three waves have unrelated periods,
 * so their crests drift in and out of step; at full height in the far rows a
 * crest rises faster than perspective shrinks it, a farther row lands in front
 * of a nearer one, and the see-through sheet breaks into streaks a few seconds
 * after load. Damping by depth keeps every row in order at every phase.
 */
export function DotField({ className, variant = 'hero' }: { className?: string; variant?: 'hero' | 'band' }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = 0;
    let height = 0;
    let raf = 0;
    let running = false;
    const start = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const COLS = variant === 'hero' ? 106 : 120;
    const ROWS = variant === 'hero' ? 45 : 22;
    const tilt = variant === 'hero' ? 0.22 : 0;
    const xs = Array.from({ length: COLS }, (_, i) => (i / (COLS - 1) - 0.5) * 9);
    const wave = new Float64Array(COLS);

    const draw = (now: number) => {
      const t = (now - start) / 1000;
      ctx.clearRect(0, 0, width, height);
      const horizon = variant === 'hero' ? height * 0.02 : height * 0.05;
      const fov = width * 0.62;
      const camY = variant === 'hero' ? 1.15 : 0.9;
      for (let i = 0; i < COLS; i++) wave[i] = Math.sin(xs[i] * 0.55 + t * 0.4) * 0.28;

      for (let j = 0; j < ROWS; j++) {
        // depth, scrolling toward the viewer
        const slot = (((j - t * 0.6) % ROWS) + ROWS) % ROWS;
        const z = 1.2 + (slot / ROWS) * 9;
        const amber = j % 5 === 0;
        // fade out at the horizon, fade in where rows wrap at the near edge
        const depthFade = (1 - ((z - 1.2) / 9) * 0.8) * Math.min(1, slot / 2);
        const alpha = Math.max(0, depthFade) * (amber ? 0.95 : 0.65);
        if (alpha < 0.03) continue;
        ctx.fillStyle = amber ? 'rgba(252, 238, 10,' + alpha.toFixed(3) + ')' : 'rgba(0, 200, 255,' + alpha.toFixed(3) + ')';
        const s = Math.max(0.6, 2.1 - z * 0.17);
        const rowWave = Math.cos(z * 0.6 - t * 0.3) * 0.22;
        const relief = 1 / (1 + 0.3 * (z - 1.2));
        for (let i = 0; i < COLS; i += amber ? 3 : 1) {
          const x = xs[i];
          const y = (wave[i] + rowWave + Math.sin((x + z) * 0.35) * 0.15) * relief;
          const sx = width / 2 + (x * fov) / z;
          const sy = horizon + ((camY - y) * fov) / z / 2.2 + (0.5 - sx / width) * height * tilt;
          if (sx < -4 || sx > width + 4 || sy < -4 || sy > height + 4) continue;
          ctx.fillRect(sx, sy, amber ? s * 2.2 : s, s);
        }
      }
    };

    let drawn = 0;
    const loop = (now: number) => {
      // 30 fps, with slack for a 60 Hz frame landing a little early.
      if (now - drawn >= 1000 / 30 - 2) {
        drawn = now;
        draw(now);
      }
      if (running) raf = requestAnimationFrame(loop);
    };

    resize();
    draw(start + 4000);

    const ro = new ResizeObserver(() => {
      resize();
      draw(performance.now());
    });
    ro.observe(canvas);

    const io = new IntersectionObserver(([entry]) => {
      if (reduced) return;
      if (entry.isIntersecting && !running) {
        running = true;
        raf = requestAnimationFrame(loop);
      } else if (!entry.isIntersecting) {
        running = false;
        cancelAnimationFrame(raf);
      }
    });
    io.observe(canvas);

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
    };
  }, [variant]);

  return <canvas aria-hidden="true" className={className} ref={ref} />;
}
