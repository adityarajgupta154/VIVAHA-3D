import { useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { warmth, type Category, type Guest, type HallConfig, type Plan, type TableDef } from '@vivaha/shared';
import { clamp } from '../camera/math';
import { HomeSection } from './HomeSection';
import { buildProblemPin, PROBLEM_COPY, type ProblemPin } from './homeSectionsData';
import { LetterGridHeading } from './motion/LetterGridHeading';
import { useRevealOnce } from './motion/reveal';

export interface HomeProblemProps {
  hallConfig: HallConfig;
  tables: TableDef[];
  manualPlan: Plan;
  solvedPlan: Plan;
  guestsById: Record<string, Guest>;
}

const ZONE_FILL: Record<Category, string> = {
  family: 'fill-zone-family',
  friends: 'fill-zone-friends',
  relatives: 'fill-zone-relatives',
  vip: 'fill-zone-vip',
};

/**
 * Architectural ivory-and-gold SVG top view (0 extra WebGL contexts, P5 1c & 4).
 * Replaces flat yellow stage block with ivory deck, gold trim, and high-contrast label above stage edge.
 */
function ArchitecturalTopView({
  hallConfig,
  tables,
  pin,
  ringClass,
  label,
}: {
  hallConfig: HallConfig;
  tables: TableDef[];
  pin: ProblemPin | null;
  ringClass: string;
  label: string;
}): JSX.Element {
  const hw = hallConfig.hall.width;
  const hd = hallConfig.hall.depth;
  const toX = (x: number) => x + hw * 0.5;
  const toY = (z: number) => z + hd * 0.5;
  const stageLeft = toX(-hallConfig.stage.width * 0.5);
  const stageTop = toY(hallConfig.stage.frontZ - hallConfig.stage.depth);
  const pinTbl = pin ? tables.find((t) => t.id === pin.tableId) : undefined;

  return (
    <div className="relative h-full w-full bg-ivory">
      <svg viewBox={`0 0 ${hw} ${hd}`} className="h-full w-full" role="img" aria-label={label}>
        {/* Hall marble border & warm heater aura */}
        <rect x={0.2} y={0.2} width={hw - 0.4} height={hd - 0.4} rx={0.4} className="fill-surface stroke-line" strokeWidth={0.25} />
        {hallConfig.heaters.map((h, i) => (
          <circle
            key={i}
            cx={toX(h.x)}
            cy={toY(h.z)}
            r={h.radius * 0.62}
            className="fill-heat-warm/10"
          />
        ))}
        {/* Crimson runner with antique gold trim */}
        <rect
          x={toX(-hallConfig.carpet.width * 0.5 - 0.12)}
          y={toY(hallConfig.carpet.fromZ)}
          width={hallConfig.carpet.width + 0.24}
          height={hallConfig.carpet.toZ - hallConfig.carpet.fromZ}
          className="fill-gold"
        />
        <rect
          x={toX(-hallConfig.carpet.width * 0.5)}
          y={toY(hallConfig.carpet.fromZ)}
          width={hallConfig.carpet.width}
          height={hallConfig.carpet.toZ - hallConfig.carpet.fromZ}
          className="fill-crimson"
        />
        {/* Stage rendered in matching ivory & gold language (no flat yellow block) */}
        <rect
          x={stageLeft}
          y={stageTop}
          width={hallConfig.stage.width}
          height={hallConfig.stage.depth}
          rx={0.35}
          className="fill-ivory stroke-gold"
          strokeWidth={0.3}
        />
        <rect
          x={stageLeft + 0.8}
          y={stageTop + 0.65}
          width={hallConfig.stage.width - 1.6}
          height={hallConfig.stage.depth - 1.3}
          rx={0.2}
          className="fill-surface stroke-line-strong"
          strokeWidth={0.14}
        />
        {/* 40 tables coloured by zone with warmth ring */}
        {tables.map((t) => {
          const w = warmth({ x: t.x, z: t.z }, hallConfig);
          const isWarm = w >= hallConfig.warmth.warmThreshold;
          const isCold = w < hallConfig.warmth.coldThreshold;
          return (
            <g key={t.id}>
              {(isWarm || isCold) && (
                <circle
                  cx={toX(t.x)}
                  cy={toY(t.z)}
                  r={1.32}
                  className={isWarm ? 'fill-heat-warm/25' : 'fill-heat-cold/25'}
                />
              )}
              <circle
                cx={toX(t.x)}
                cy={toY(t.z)}
                r={0.92}
                className={`${ZONE_FILL[t.zone]} stroke-white`}
                strokeWidth={0.16}
              />
            </g>
          );
        })}
        {pinTbl && (
          <circle
            cx={toX(pinTbl.x)}
            cy={toY(pinTbl.z)}
            r={1.65}
            className={`fill-none ${ringClass}`}
            strokeWidth={0.42}
          />
        )}
      </svg>

      {/* Mandap (Stage) label placed cleanly ABOVE the stage edge with >= 10:1 contrast */}
      <span className="pointer-events-none absolute left-1/2 top-2 -translate-x-1/2 whitespace-nowrap rounded-full bg-brown px-3 py-0.5 text-[12px] font-semibold text-white shadow-1">
        Mandap (Stage)
      </span>
    </div>
  );
}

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

  const warmSeats = solvedPlan.scarcity.warmSeats;
  const warmDemand = solvedPlan.scarcity.warmDemand;
  const maxBar = Math.max(1, warmSeats, warmDemand);
  const seatWidthPct = Math.round((warmSeats / maxBar) * 100);
  const demandWidthPct = Math.round((warmDemand / maxBar) * 100);

  return (
    <HomeSection id="problem" surface="ivory">
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
        <div className="space-y-5 lg:col-span-4">
          <LetterGridHeading as="h2" text={PROBLEM_COPY.headline} className="type-display-2 text-left" />
          <p className="type-body text-ink-2">{PROBLEM_COPY.body}</p>
        </div>

        <div ref={wipeRef} className="min-w-0 space-y-5 lg:col-span-8">
          {/* M3 mask wipe on the before-and-after frame */}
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
            {/* Right layer: Vivaha solved plan */}
            <div className="absolute inset-0">
              <ArchitecturalTopView
                hallConfig={hallConfig}
                tables={tables}
                pin={afterPin}
                ringClass="stroke-gold"
                label="Vivaha seating plan top view"
              />
              <span className="pointer-events-none absolute right-3 top-3 z-10 rounded-full bg-surface/95 px-3 py-1 text-[13px] font-semibold text-brown shadow-1">
                {PROBLEM_COPY.rightLabel}
              </span>
            </div>

            {/* Left layer: Fixed manual by-hand plan, clipped at divider */}
            <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}>
              <ArchitecturalTopView
                hallConfig={hallConfig}
                tables={tables}
                pin={beforePin}
                ringClass="stroke-danger"
                label="Manual by-hand seating plan top view"
              />
              <span className="pointer-events-none absolute left-3 top-3 z-10 rounded-full bg-surface/95 px-3 py-1 text-[13px] font-semibold text-brown shadow-1">
                {PROBLEM_COPY.leftLabel}
              </span>
            </div>

            <div aria-hidden="true" style={{ left: `${splitPct}%` }} className="pointer-events-none absolute bottom-0 top-0 z-20 w-[2px] -translate-x-1/2 bg-maroon" />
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
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {beforePin && (
                <div className="rounded-md border border-line border-l-4 border-l-danger bg-surface p-3.5 shadow-1">
                  <div className="type-caption text-danger">{PROBLEM_COPY.leftLabel}</div>
                  <p className="type-small mt-1 text-brown tabular-nums">{beforePin.text}</p>
                </div>
              )}
              {afterPin && (
                <div className="rounded-md border border-line border-l-4 border-l-success bg-surface p-3.5 shadow-1">
                  <div className="type-caption text-success">{PROBLEM_COPY.rightLabel}</div>
                  <p className="type-small mt-1 text-brown tabular-nums">{afterPin.text}</p>
                </div>
              )}
            </div>
          )}

          <div className="space-y-3 rounded-md border border-line bg-surface p-4 shadow-1">
            <div className="grid grid-cols-[120px_1fr_48px] items-center gap-3">
              <span className="type-ui-label text-brown">Warm seats</span>
              <div className="h-3 overflow-hidden rounded-full bg-ivory">
                <div className="h-full rounded-full bg-heat-warm" style={{ width: `${seatWidthPct}%` }} />
              </div>
              <span className="type-ui-label text-right text-brown tabular-nums">{warmSeats}</span>
            </div>
            <div className="grid grid-cols-[120px_1fr_48px] items-center gap-3">
              <span className="type-ui-label text-brown">Warm requests</span>
              <div className="h-3 overflow-hidden rounded-full bg-ivory">
                <div className="h-full rounded-full bg-maroon" style={{ width: `${demandWidthPct}%` }} />
              </div>
              <span className="type-ui-label text-right text-brown tabular-nums">{warmDemand}</span>
            </div>
          </div>
        </div>
      </div>
    </HomeSection>
  );
}
