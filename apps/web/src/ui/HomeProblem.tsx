import { useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import type { Guest, HallConfig, Plan, TableDef } from '@vivaha/shared';
import { clamp } from '../camera/math';
import { HomeSection } from './HomeSection';
import { buildProblemPin, PROBLEM_COPY } from './homeSectionsData';
import { LetterGridHeading } from './motion/LetterGridHeading';
import { useRevealOnce } from './motion/reveal';

export interface HomeProblemProps {
  hallConfig: HallConfig;
  tables: TableDef[];
  manualPlan: Plan;
  solvedPlan: Plan;
  guestsById: Record<string, Guest>;
}

/**
 * S2 The problem (ivory):
 * - Left: Display 2 statement + body + 3-row serif ledger (warm seats, warm requests, accessible tables).
 * - Right: Before-and-after draggable divider using pre-rendered WebP top-view posters (0 WebGL contexts).
 */
export function HomeProblem({
  hallConfig,
  tables,
  manualPlan,
  solvedPlan,
  guestsById,
}: HomeProblemProps): JSX.Element {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const { ref: wipeRef, revealed: wipeActive } = useRevealOnce<HTMLDivElement>('0px 0px -8% 0px');
  const [splitPct, setSplitPct] = useState(50);
  const [dragging, setDragging] = useState(false);

  const beforePin = useMemo(
    () => buildProblemPin('G0201', manualPlan, guestsById, tables, hallConfig, 'before'),
    [manualPlan, guestsById, tables, hallConfig],
  );
  const afterPin = useMemo(
    () => buildProblemPin('G0201', solvedPlan, guestsById, tables, hallConfig, 'after'),
    [solvedPlan, guestsById, tables, hallConfig],
  );

  const warmSeats = solvedPlan.scarcity.warmSeats;
  const warmDemand = solvedPlan.scarcity.warmDemand;
  const accessibleTables = useMemo(
    () => tables.filter((t) => t.accessible).length,
    [tables],
  );

  const ledgerRows = useMemo(
    () => [
      { value: warmSeats, label: 'Warm seats near heaters' },
      { value: warmDemand, label: 'Warm seat requests' },
      { value: accessibleTables, label: 'Tables with aisle or wheelchair room' },
    ],
    [warmSeats, warmDemand, accessibleTables],
  );

  const updateFromClientX = (clientX: number): void => {
    const rect = frameRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    setSplitPct(clamp(((clientX - rect.left) / rect.width) * 100, 10, 90));
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>): void => {
    setDragging(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>): void => {
    if (!dragging) return;
    updateFromClientX(e.clientX);
  };

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>): void => {
    const step = e.shiftKey ? 10 : 5;
    if (e.key === 'ArrowLeft') { e.preventDefault(); setSplitPct((v) => clamp(v - step, 10, 90)); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); setSplitPct((v) => clamp(v + step, 10, 90)); }
    else if (e.key === 'Home') { e.preventDefault(); setSplitPct(10); }
    else if (e.key === 'End') { e.preventDefault(); setSplitPct(90); }
  };

  return (
    <HomeSection id="problem" surface="ivory">
      <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="space-y-6 lg:col-span-5">
          <LetterGridHeading as="h2" text={PROBLEM_COPY.headline} className="type-display-2 text-left" />
          <p className="type-body text-ink-2">{PROBLEM_COPY.body}</p>

          <dl className="divide-y divide-line border-y border-line">
            {ledgerRows.map((row) => (
              <div key={row.label} className="flex items-baseline justify-between gap-4 py-4">
                <dd className="font-display text-[36px] leading-none text-maroon tabular-nums md:text-[42px]">
                  {row.value}
                </dd>
                <dt className="type-small text-right text-ink-2">{row.label}</dt>
              </div>
            ))}
          </dl>
        </div>

        <div ref={wipeRef} className="min-w-0 space-y-5 lg:col-span-7">
          <div
            ref={frameRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={() => setDragging(false)}
            onPointerCancel={() => setDragging(false)}
            className={`mask-wipe relative aspect-[42/30] w-full select-none overflow-hidden rounded-lg border border-line bg-surface shadow-2 touch-pan-y ${
              wipeActive ? 'mask-wipe-active' : ''
            }`}
          >
            {/* Right layer: Vivaha solved plan WebP poster */}
            <div className="absolute inset-0">
              <img
                src="/posters/top-after.webp"
                width={1050}
                height={750}
                loading="lazy"
                decoding="async"
                alt="Vivaha solved seating plan top view with winter warmth overlay"
                className="pointer-events-none h-full w-full object-cover"
              />
              <span className="pointer-events-none absolute right-3 top-3 z-10 rounded-full bg-surface px-3 py-1 text-[13px] font-semibold text-brown shadow-1">
                {PROBLEM_COPY.rightLabel}
              </span>
            </div>

            {/* Left layer: Fixed manual by-hand plan WebP poster, clipped at divider */}
            <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}>
              <img
                src="/posters/top-before.webp"
                width={1050}
                height={750}
                loading="lazy"
                decoding="async"
                alt="Manual by-hand seating plan top view with winter warmth overlay"
                className="pointer-events-none h-full w-full object-cover"
              />
              <span className="pointer-events-none absolute left-3 top-3 z-10 rounded-full bg-surface px-3 py-1 text-[13px] font-semibold text-brown shadow-1">
                {PROBLEM_COPY.leftLabel}
              </span>
            </div>

            <div
              aria-hidden="true"
              style={{ left: `${splitPct}%` }}
              className="pointer-events-none absolute bottom-0 top-0 z-20 w-[2px] -translate-x-1/2 bg-maroon"
            />
            <div
              role="slider"
              tabIndex={0}
              aria-label="Compare by-hand and Vivaha seating plans"
              aria-valuemin={10}
              aria-valuemax={90}
              aria-valuenow={Math.round(splitPct)}
              onKeyDown={handleKeyDown}
              style={{ left: `${splitPct}%` }}
              className="absolute top-1/2 z-30 flex h-[44px] w-[44px] -translate-x-1/2 -translate-y-1/2 cursor-ew-resize items-center justify-center rounded-full bg-maroon text-white shadow-2 transition-colors duration-150 hover:bg-crimson"
            >
              <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M8 7l-5 5 5 5" />
                <path d="M16 7l5 5-5 5" />
              </svg>
            </div>
          </div>

          {(beforePin || afterPin) && (
            <div className="grid grid-cols-1 gap-4 border-t border-line pt-4 sm:grid-cols-2">
              {beforePin && (
                <div className="space-y-1 border-l-[3px] border-danger pl-3">
                  <div className="type-caption text-danger">{PROBLEM_COPY.leftLabel}</div>
                  <p className="type-small text-brown tabular-nums">{beforePin.text}</p>
                </div>
              )}
              {afterPin && (
                <div className="space-y-1 border-l-[3px] border-success pl-3">
                  <div className="type-caption text-success">{PROBLEM_COPY.rightLabel}</div>
                  <p className="type-small text-brown tabular-nums">{afterPin.text}</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </HomeSection>
  );
}
