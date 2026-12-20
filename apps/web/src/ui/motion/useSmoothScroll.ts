import { useEffect } from 'react';
import Lenis from 'lenis';
import { prefersReducedMotion } from './reveal';

export type ScrollFrameListener = (dtSec: number, scrollY: number) => void;
export type EngineFrameListener = (tsMs: number, dtSec: number) => void;

const scrollListeners = new Set<ScrollFrameListener>();
const engineListeners = new Set<EngineFrameListener>();

/** Subscribe a scroll-linked camera updater to the single shared Lenis/rAF loop (M4). */
export function subscribeScrollFrame(fn: ScrollFrameListener): () => void {
  scrollListeners.add(fn);
  return () => {
    scrollListeners.delete(fn);
  };
}

/** Subscribe a WebGL HallEngine (externalLoop: true) to the single shared rAF loop (H2 Step 1.5). */
export function subscribeEngineFrame(fn: EngineFrameListener): () => void {
  engineListeners.add(fn);
  return () => {
    engineListeners.delete(fn);
  };
}

/**
 * Enable Lenis smooth inertial scrolling on non-touch desktops when reduced motion is off.
 * Shares one rAF loop across Lenis, the pinned camera updater, and active HallEngines.
 */
export function useSmoothScroll(): void {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof requestAnimationFrame !== 'function') return;
    const reduced = prefersReducedMotion();
    const isTouch =
      (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) ||
      window.innerWidth < 768;

    const lenis =
      !reduced && !isTouch
        ? new Lenis({
            smoothWheel: true,
            syncTouch: false,
            lerp: 0.1,
            wheelMultiplier: 0.95,
          })
        : null;

    let rafId = 0;
    let lastTs = 0;
    const tick = (ts: number): void => {
      const dtSec = lastTs > 0 ? Math.min(0.05, Math.max(0, (ts - lastTs) * 0.001)) : 1 / 60;
      lastTs = ts;
      lenis?.raf(ts);
      const y = lenis ? lenis.scroll : window.scrollY;
      for (const fn of scrollListeners) fn(dtSec, y);
      for (const fn of engineListeners) fn(ts, dtSec);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      lenis?.destroy();
    };
  }, []);
}
