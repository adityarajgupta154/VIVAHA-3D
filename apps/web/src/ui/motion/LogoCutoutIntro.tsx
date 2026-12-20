import { useEffect, useState } from 'react';
import { prefersReducedMotion } from './reveal';

export interface LogoCutoutIntroProps {
  ready: boolean;
  progress: number;
  onDone: () => void;
}

const SESSION_KEY = 'vivaha-intro-done';
const MIN_HOLD_MS = 900;
const REVEAL_DURATION_MS = 1100;

/** Generate 10 ring coordinates matching the Vivaha BrandMark (DESIGN 2). */
const DOT_COORDS = Array.from({ length: 10 }, (_, i) => {
  const angle = (i * Math.PI * 2) / 10 - Math.PI / 2;
  return { cx: Math.cos(angle) * 42, cy: Math.sin(angle) * 42 };
});

/** Amendment 1 M1: One-time maroon panel with SVG mark cut-out reveal + ivory progress bar (scaleX only). */
export function LogoCutoutIntro({ ready, progress, onDone }: LogoCutoutIntroProps): JSX.Element | null {
  const [skip] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    if (prefersReducedMotion()) return true;
    try {
      return window.sessionStorage.getItem(SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [phase, setPhase] = useState<'hold' | 'opening' | 'gone'>(skip ? 'gone' : 'hold');
  const [minElapsed, setMinElapsed] = useState(skip);

  useEffect(() => {
    if (skip) {
      onDone();
      return;
    }
    const timer = window.setTimeout(() => setMinElapsed(true), MIN_HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [skip, onDone]);

  useEffect(() => {
    if (phase !== 'hold' || !ready || !minElapsed) return;
    setPhase('opening');
    try {
      window.sessionStorage.setItem(SESSION_KEY, '1');
    } catch {
      // Ignore storage failures in strict private mode
    }
    const doneTimer = window.setTimeout(() => {
      setPhase('gone');
      onDone();
    }, REVEAL_DURATION_MS);
    return () => window.clearTimeout(doneTimer);
  }, [phase, ready, minElapsed, onDone]);

  if (phase === 'gone') return null;

  const opening = phase === 'opening';
  const clampedPct = Math.max(0, Math.min(1, progress));

  return (
    <div
      role="status"
      aria-label="Loading Vivaha 3D wedding banquet hall"
      className={`fixed inset-0 z-50 overflow-hidden ${opening ? 'pointer-events-none' : ''}`}
      style={{
        opacity: opening ? 0 : 1,
        transition: opening ? `opacity 380ms var(--ease-out) ${REVEAL_DURATION_MS - 380}ms` : undefined,
      }}
    >
      {/* Full-screen maroon overlay with animated SVG mark cutout hole */}
      <svg
        viewBox="0 0 1000 1000"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <mask id="vivaha-intro-cutout">
            <rect width="1000" height="1000" fill="white" />
            <g
              style={{
                transformOrigin: '500px 500px',
                transform: opening ? 'scale(34)' : 'scale(1)',
                transition: opening ? `transform ${REVEAL_DURATION_MS}ms var(--ease-camera)` : undefined,
                willChange: opening ? 'transform' : undefined,
              }}
            >
              <circle cx="500" cy="500" r="24" fill="black" />
              {DOT_COORDS.map((d, idx) => (
                <circle key={idx} cx={500 + d.cx} cy={500 + d.cy} r={idx === 0 ? 11.5 : 8} fill="black" />
              ))}
            </g>
          </mask>
        </defs>
        <rect width="1000" height="1000" fill="var(--maroon)" mask="url(#vivaha-intro-cutout)" />
      </svg>

      {/* Thin ivory byte-progress bar (scaleX transform only, zero layout animation) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-12 left-1/2 h-[3px] w-48 -translate-x-1/2 overflow-hidden rounded-full bg-ivory/25"
        style={{
          opacity: opening ? 0 : 1,
          transition: opening ? 'opacity 200ms var(--ease-out)' : undefined,
        }}
      >
        <div
          className="h-full w-full origin-left bg-ivory"
          style={{
            transform: `scaleX(${clampedPct})`,
            transition: 'transform 180ms var(--ease-out)',
          }}
        />
      </div>
    </div>
  );
}
