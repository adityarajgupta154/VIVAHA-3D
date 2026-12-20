import { useEffect, useRef, useState, type RefObject } from 'react';

export interface LetterCell {
  char: string;
  row: number;
  col: number;
  delayMs: number;
}

export interface LetterWord {
  word: string;
  letters: LetterCell[];
}

const MAX_STAGGER_MS = 380; // Keeps total reveal (380ms delay + 520ms duration) <= 900ms (M2)

/** Pure helper splitting heading lines into cells with diagonal (col + row) * 14ms stagger (Amendment 1 M2). */
export function splitLetterGrid(lines: readonly string[]): LetterCell[][] {
  let maxCoord = 1;
  for (let r = 0; r < lines.length; r++) {
    maxCoord = Math.max(maxCoord, r + lines[r].length - 1);
  }
  const step = Math.min(14, MAX_STAGGER_MS / Math.max(1, maxCoord));
  return lines.map((line, row) =>
    Array.from(line).map((char, col) => ({
      char,
      row,
      col,
      delayMs: Math.round((col + row) * step),
    })),
  );
}

/**
 * Pure word-first splitter (H1 Rule 4):
 * Splits each line into non-breaking word groups (no word wrapper ever contains whitespace),
 * preserving exact original text when words are joined by single spaces.
 */
export function splitLetterGridWords(lines: readonly string[]): LetterWord[][] {
  let maxCoord = 1;
  for (let r = 0; r < lines.length; r++) {
    maxCoord = Math.max(maxCoord, r + lines[r].length - 1);
  }
  const step = Math.min(14, MAX_STAGGER_MS / Math.max(1, maxCoord));
  return lines.map((line, row) => {
    const words = line.trim().length === 0 ? [] : line.trim().split(/\s+/);
    let col = 0;
    return words.map((word) => {
      const letters = Array.from(word).map((char) => {
        const cell: LetterCell = { char, row, col, delayMs: Math.round((col + row) * step) };
        col += 1;
        return cell;
      });
      col += 1; // account for space between words in stagger progression
      return { word, letters };
    });
  });
}

/** Race document.fonts.ready against a timeout so slow fonts never block text reveal (H1 Rule 3). */
export function waitForFontsReady(timeoutMs = 1200): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) {
    return Promise.resolve();
  }
  const ready = (document as Document & { fonts: FontFaceSet }).fonts?.ready;
  if (!ready) return Promise.resolve();
  return new Promise<void>((resolve) => {
    const timer = window.setTimeout(resolve, timeoutMs);
    ready.then(
      () => {
        window.clearTimeout(timer);
        resolve();
      },
      () => {
        window.clearTimeout(timer);
        resolve();
      },
    );
  });
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Tiny IntersectionObserver reveal utility (runs once; immediately true under reduced motion/SSR). */
export function useRevealOnce<T extends HTMLElement>(
  rootMargin = '0px 0px -10% 0px',
): { ref: RefObject<T>; revealed: boolean; done: boolean } {
  const ref = useRef<T>(null);
  const [revealed, setRevealed] = useState<boolean>(() =>
    typeof window === 'undefined' || typeof IntersectionObserver === 'undefined' || prefersReducedMotion(),
  );
  const [done, setDone] = useState<boolean>(revealed);

  useEffect(() => {
    if (revealed) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setRevealed(true);
      setDone(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setRevealed(true);
          io.disconnect();
        }
      },
      { rootMargin, threshold: 0.1 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [revealed, rootMargin]);

  useEffect(() => {
    if (!revealed || done || typeof window === 'undefined') return;
    const t = window.setTimeout(() => setDone(true), 920);
    return () => window.clearTimeout(t);
  }, [revealed, done]);

  return { ref, revealed, done };
}

/** Track whether an element is near the viewport for lazy WebGL context budgeting (<= 2 live contexts). */
export function useNearViewport<T extends HTMLElement>(rootMargin = '220px 0px'): {
  ref: RefObject<T>;
  isNear: boolean;
} {
  const ref = useRef<T>(null);
  const [isNear, setIsNear] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => setIsNear(entries.some((e) => e.isIntersecting)),
      { rootMargin, threshold: 0 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [rootMargin]);

  return { ref, isNear };
}
