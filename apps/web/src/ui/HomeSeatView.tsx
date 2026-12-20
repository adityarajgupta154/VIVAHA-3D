import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { deg, viewScore, type Guest, type HallConfig, type Plan, type TableDef } from '@vivaha/shared';
import { parseSeatId } from '../camera/math';
import { HallEngine } from '../engine/HallEngine';
import type { SeatTelemetry } from '../engine/types';
import { HomeSection } from './HomeSection';
import { SeatHud } from './SeatHud';
import { LetterGridHeading } from './motion/LetterGridHeading';
import { useNearViewport } from './motion/reveal';
import { clamp } from '../camera/math';
import {
  computeSeatComparisonThumb,
  scaleMarkerPercent,
  SEAT_VIEW_COPY,
  VIEW_SCALE_BANDS,
  type SeatComparisonThumb,
} from './homeSeatSolverData';
import { BAND_BADGE_INFO } from './seatTelemetry';

export interface HomeSeatViewProps {
  hallConfig: HallConfig;
  tables: TableDef[];
  plan: Plan;
  guestsById: Record<string, Guest>;
}

function SeatThumbnailButton({
  thumb,
  active,
  onSelect,
}: {
  thumb: SeatComparisonThumb;
  active: boolean;
  onSelect: () => void;
}): JSX.Element {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onSelect}
      className={`group overflow-hidden rounded-md border text-left transition-colors duration-150 ${
        active
          ? 'border-maroon bg-blush-wash shadow-2'
          : 'border-line bg-surface shadow-1 hover:border-line-strong'
      }`}
    >
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-line">
        {/* Static poster keeps live WebGL contexts within budget (<= 2 total, P5 1c) */}
        <img src="/textures/view-guest.png" alt={thumb.title} className="h-full w-full object-cover object-top" />
        <span
          className={`absolute right-2 top-2 rounded-full border border-line px-2.5 py-0.5 text-[12px] font-semibold shadow-1 tabular-nums ${thumb.bandClass}`}
        >
          {thumb.bandLabel}, {thumb.score}
        </span>
      </div>
      <div className="flex items-center justify-between gap-2 px-3 py-2.5">
        <span className="type-ui-label text-brown">{thumb.title}</span>
        {active && <span className="h-2 w-2 rounded-full bg-maroon" aria-hidden="true" />}
      </div>
    </button>
  );
}

export function HomeSeatView({
  hallConfig,
  tables,
  plan,
  guestsById,
}: HomeSeatViewProps): JSX.Element {
  const [currentSeatId, setCurrentSeatId] = useState('T05-S00');
  const [telemetry, setTelemetry] = useState<SeatTelemetry | null>(null);
  const [showCone, setShowCone] = useState(true);
  const [hintDismissed, setHintDismissed] = useState(false);
  const [webglReady, setWebglReady] = useState(true);

  const stageHostRef = useRef<HTMLDivElement | null>(null);
  const { ref: sectionNearRef, isNear } = useNearViewport<HTMLDivElement>('240px 0px');
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HallEngine | null>(null);

  const wcIds = useMemo(
    () => new Set(Object.values(guestsById).filter((g) => g.wheelchair).map((g) => g.id)),
    [guestsById],
  );

  const table05 = useMemo(() => tables.find((t) => t.id === 'T05') ?? tables[0], [tables]);

  const thumbs = useMemo(
    () => [
      computeSeatComparisonThumb('T05-S00', table05, 0, plan, guestsById, hallConfig),
      computeSeatComparisonThumb('T05-S05', table05, 5, plan, guestsById, hallConfig),
    ],
    [table05, plan, guestsById, hallConfig],
  );

  const parsedCurrent = useMemo(() => parseSeatId(currentSeatId) ?? { tableId: table05.id, seatIndex: 0 }, [currentSeatId, table05.id]);
  const activeTable = useMemo(
    () => tables.find((t) => t.id === parsedCurrent.tableId) ?? table05,
    [tables, parsedCurrent.tableId, table05],
  );
  const activeAssignment = useMemo(
    () => plan.assignments.find((a) => a.tableId === activeTable.id && a.seatIndex === parsedCurrent.seatIndex),
    [plan.assignments, activeTable.id, parsedCurrent.seatIndex],
  );
  const activeWheelchair = activeAssignment ? Boolean(guestsById[activeAssignment.guestId]?.wheelchair) : false;

  const currentView = useMemo(
    () => viewScore(activeTable, parsedCurrent.seatIndex, hallConfig, activeWheelchair),
    [activeTable, parsedCurrent.seatIndex, hallConfig, activeWheelchair],
  );
  const absTurnDeg = Math.min(180, Math.max(0, Math.abs(deg(currentView.turnAngle))));
  const markerLeftPct = clamp(scaleMarkerPercent(absTurnDeg), 2, 98);
  const currentBandInfo = BAND_BADGE_INFO[currentView.band];

  const initialSeatRef = useRef({ seatId: currentSeatId, wc: activeWheelchair });
  initialSeatRef.current = { seatId: currentSeatId, wc: activeWheelchair };

  useEffect(() => {
    if (!isNear) return;
    const el = canvasRef.current;
    if (!el) return;
    const isSmall = typeof window !== 'undefined' && window.innerWidth < 768;
    const engine = new HallEngine(el, {
      quality: isSmall ? 'low' : 'medium',
      hallConfig,
      showcaseMode: true,
      keyboardTarget: stageHostRef.current,
      devMode: false,
      onSeatTelemetry: (tel) => setTelemetry(tel),
      onToggleCone: () => setShowCone((c) => !c),
      onViewChange: (v, tid) => {
        if (v === 'seat' && tid) setCurrentSeatId(tid);
      },
    });
    if (!engine.getStats().webgl2) {
      setWebglReady(false);
      engine.dispose();
      return;
    }
    engine.setPlan(plan, wcIds);
    engine.loadShareSeat(initialSeatRef.current.seatId, initialSeatRef.current.wc);
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [isNear, hallConfig, plan, wcIds]);

  const selectSeat = useCallback(
    (seatId: string) => {
      const parsed = parseSeatId(seatId);
      const assign = parsed
        ? plan.assignments.find((a) => a.tableId === parsed.tableId && a.seatIndex === parsed.seatIndex)
        : undefined;
      const wc = assign ? Boolean(guestsById[assign.guestId]?.wheelchair) : false;
      setCurrentSeatId(seatId);
      engineRef.current?.flyToSeat(seatId, wc);
    },
    [plan.assignments, guestsById],
  );

  return (
    <HomeSection id="seat-preview" surface="ivory">
      <div ref={sectionNearRef} className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
        <div
          ref={stageHostRef}
          tabIndex={0}
          aria-label="Interactive seat view canvas"
          className="relative min-h-[420px] w-full overflow-hidden rounded-lg border border-line bg-line shadow-3 lg:col-span-7 sm:min-h-0 sm:aspect-[16/10]"
        >
          <img src="/textures/view-guest.png" alt="Mandap view from a guest seat" className="pointer-events-none absolute inset-0 h-full w-full object-cover object-top" />
          {webglReady && isNear && <div ref={canvasRef} className="relative h-full w-full" />}

          <SeatHud
            embedded
            config={hallConfig}
            tables={tables}
            table={activeTable}
            seatIndex={parsedCurrent.seatIndex}
            seatId={currentSeatId}
            plan={plan}
            guestsById={guestsById}
            telemetry={telemetry}
            showCone={showCone}
            showHint={!hintDismissed}
            onDismissHint={() => setHintDismissed(true)}
            onAnglePreset={(preset) => engineRef.current?.triggerAnglePreset(preset)}
            onDpadHold={(dir) => engineRef.current?.setDpadHold(dir)}
            onRecentre={() => engineRef.current?.recentreSeat()}
            onStepSeat={(delta) => engineRef.current?.stepSeat(delta)}
            onBack={() => selectSeat('T05-S00')}
          />
        </div>

        <div className="space-y-6 lg:col-span-5">
          <div className="space-y-4">
            <LetterGridHeading as="h2" text={SEAT_VIEW_COPY.headline} className="type-display-2 text-left" />
            <p className="type-body text-ink-2">{SEAT_VIEW_COPY.body}</p>
          </div>

          {/* Four-band turn-angle scale with moving maroon marker (DESIGN 10.6) */}
          <div role="group" aria-label="Turn angle scale from 0 to 180 degrees" className="space-y-2.5 rounded-md border border-line bg-surface p-4 shadow-1">
            <div className="flex items-center justify-between gap-2">
              <span className="type-ui-label text-brown">Turn angle to mandap</span>
              <span className="type-caption text-ink-2 tabular-nums">
                {Math.round(absTurnDeg)}° ({currentBandInfo.label})
              </span>
            </div>

            <div className="relative py-1">
              <div className="flex h-4 w-full overflow-hidden rounded-full border border-line">
                {VIEW_SCALE_BANDS.map((band) => (
                  <div
                    key={band.band}
                    style={{ width: `${band.widthPct}%` }}
                    className={`h-full ${band.bgClass}`}
                    title={`${band.label}: ${band.rangeLabel}`}
                  />
                ))}
              </div>
              <span
                aria-hidden="true"
                style={{ left: `${markerLeftPct}%` }}
                className="pointer-events-none absolute top-1/2 h-[14px] w-[14px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-maroon ring-2 ring-white shadow-1 transition-[left] duration-200"
              />
            </div>

            <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 sm:grid-cols-[0.85fr_0.85fr_1.45fr_1.1fr]">
              {VIEW_SCALE_BANDS.map((band) => (
                <div key={band.band} className="min-w-0">
                  <div className={`text-[12px] font-semibold leading-[1.3] ${band.textClass}`}>
                    {band.label}
                  </div>
                  <div className="text-[11px] leading-[1.3] text-ink-3 tabular-nums">{band.rangeLabel}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Two live thumbnails Table 05 seat 1 and seat 6 (DESIGN 10.6, PRD 6.10) */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {thumbs.map((thumb) => (
              <SeatThumbnailButton
                key={thumb.seatId}
                thumb={thumb}
                active={currentSeatId === thumb.seatId}
                onSelect={() => selectSeat(thumb.seatId)}
              />
            ))}
          </div>
        </div>
      </div>
    </HomeSection>
  );
}
