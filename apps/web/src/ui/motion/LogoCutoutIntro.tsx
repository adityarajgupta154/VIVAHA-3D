import { useEffect } from 'react';
import { getMotionReadyState, markIntroDone, whenHeroEngineReady } from './motionReady';
import { prefersReducedMotion } from './reveal';

const SESSION_KEY = 'vivaha-intro-done';
const MIN_HOLD_MS = 900;
const MAX_HOLD_MS = 2500;
const REVEAL_DURATION_MS = 1100;

/**
 * Amendment 1 M1 + H1 Rule 6:
 * Drives the initial HTML #vivaha-initial-intro maroon cut-out cover (visible at first paint).
 * Ends at the earlier of: (hero engine ready + >=900 ms) or 2500 ms max, then removes DOM node.
 */
export function LogoCutoutIntro(): null {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (getMotionReadyState().introDone) return;

    const root = document.documentElement;
    const overlay = document.getElementById('vivaha-initial-intro');
    const bar = document.getElementById('vivaha-intro-bar');

    // Keep the inline head failsafe intact so html.motion ALWAYS clears by 2.5 s (H1 Rule 1).
    const skip =
      prefersReducedMotion() ||
      !overlay ||
      !root.classList.contains('vivaha-intro-active');

    if (skip) {
      markIntroDone();
      const clearWarm = window.setTimeout(() => root.classList.remove('motion'), 1200);
      return () => window.clearTimeout(clearWarm);
    }

    if (bar) bar.style.transform = 'scaleX(0.65)';

    let startedOpening = false;
    let removeTimer = 0;

    const beginOpen = (): void => {
      if (startedOpening) return;
      startedOpening = true;
      if (bar) bar.style.transform = 'scaleX(1)';
      try {
        window.sessionStorage.setItem(SESSION_KEY, '1');
      } catch {
        // Ignore storage restrictions
      }
      overlay.classList.add('intro-opening');
      removeTimer = window.setTimeout(() => {
        markIntroDone();
      }, REVEAL_DURATION_MS);
    };

    const minPromise = new Promise<void>((res) => window.setTimeout(res, MIN_HOLD_MS));
    const maxTimer = window.setTimeout(() => {
      root.classList.remove('motion');
      beginOpen();
    }, MAX_HOLD_MS);

    let cancelled = false;
    void Promise.all([minPromise, whenHeroEngineReady()]).then(() => {
      if (cancelled) return;
      window.clearTimeout(maxTimer);
      beginOpen();
    });

    return () => {
      cancelled = true;
      window.clearTimeout(maxTimer);
      window.clearTimeout(removeTimer);
    };
  }, []);

  return null;
}
