import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { deg, viewScore, type Guest, type HallConfig, type Plan, type TableDef } from '@vivaha/shared';
import { clamp, parseSeatId } from '../camera/math';
import type { HallEngine } from '../engine/HallEngine';
import type { TopViewProjection } from '../engine/topProjection';
import type { EngineView, SeatTelemetry } from '../engine/types';
import { HomeSection } from './HomeSection';
import { SeatHud } from './SeatHud';
import { SEAT_THUMB_POSTERS } from './SeatStepControls';
import { TopOverlay } from './TopOverlay';
import { TOTAL_STAGE_STEPS, ViewsStageDesktopSteps } from './ViewsStageDesktopSteps';
import { ViewsStageMobile } from './ViewsStageMobile';
import { computeSeatComparisonThumb, scaleMarkerPercent, SEAT_VIEW_COPY } from './homeSeatSolverData';
import { FIVE_VIEW_ENTRIES, pickActiveViewIndex, resolveViewportMode, type ViewportMode } from './homeSectionsData';
import { useNearViewport } from './motion/reveal';
import { subscribeEngineFrame, subscribeScrollFrame } from './motion/useSmoothScroll';
import { BAND_BADGE_INFO } from './seatTelemetry';

export interface HomeViewsStageProps {
  hallConfig: HallConfig;
  tables: TableDef[];
  plan: Plan;
  guestsById: Record<string, Guest>;
}

const TOTAL_STEPS = TOTAL_STAGE_STEPS; // 5 views + 1 seat step

function applyStageStep(
  engine: HallEngine | null,
  stepIdx: number,
  dadiSeatId: string,
  dadiWc: boolean,
  currentSeatId: string,
  seatWc: boolean,
): void {
  if (!engine) return;
  if (stepIdx >= FIVE_VIEW_ENTRIES.length) {
    engine.flyToSeat(currentSeatId, seatWc);
    return;
  }
  const view = FIVE_VIEW_ENTRIES[stepIdx].id;
  if (view === 'seat') engine.flyToSeat(dadiSeatId, dadiWc);
  else if (view === 'table') engine.setView('table', 'T05');
  else engine.setView(view);
}

/**
 * S3 + S4 combined pinned stage (blush-mat):
 * - One pinned live WebGL context (2nd total on page), dynamically imported when near viewport.
 * - Left column scrolls through 5 view steps + 6th seat step with a 6-tick vertical progress rail.
 * - Driven by shared rAF loop (Lenis + scroll lerp + engine.renderFrame).
 */
export function HomeViewsStage({
  hallConfig,
  tables,
  plan,
  guestsById,
}: HomeViewsStageProps): JSX.Element {
  const [viewportMode, setViewportMode] = useState<ViewportMode>(() =>
    typeof window !== 'undefined' ? resolveViewportMode(window.innerWidth) : 'desktop',
  );
  const [activeStep, setActiveStep] = useState(0);
  const [engineView, setEngineView] = useState<EngineView>('mandap');
  const [topProjection, setTopProjection] = useState<TopViewProjection | null>(null);
  const [currentSeatId, setCurrentSeatId] = useState('T05-S00');
  const [telemetry, setTelemetry] = useState<SeatTelemetry | null>(null);
  const [showCone, setShowCone] = useState(true);
  const [hintDismissed, setHintDismissed] = useState(false);
  const [webglReady, setWebglReady] = useState(true);

  const stageHostRef = useRef<HTMLDivElement | null>(null);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const { ref: sectionNearRef, isNear } = useNearViewport<HTMLDivElement>('80px 0px');
  const engineRef = useRef<HallEngine | null>(null);
  const stepRefs = useRef<Array<HTMLElement | null>>([]);
  const activeStepRef = useRef(0);
  const smoothedStepRef = useRef(0);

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

  const dadiSeat = useMemo(() => {
    const a = plan.assignments.find((x) => x.guestId === 'G0201') ?? plan.assignments[0];
    const g = a ? guestsById[a.guestId] : undefined;
    return {
      seatId: a ? `${a.tableId}-S${String(a.seatIndex).padStart(2, '0')}` : 'T05-S00',
      wheelchair: Boolean(g?.wheelchair),
    };
  }, [plan, guestsById]);

  const parsedCurrent = useMemo(
    () => parseSeatId(currentSeatId) ?? { tableId: table05.id, seatIndex: 0 },
    [currentSeatId, table05.id],
  );
  const activeTable = useMemo(
    () => tables.find((t) => t.id === parsedCurrent.tableId) ?? table05,
    [tables, parsedCurrent.tableId, table05],
  );
  const activeAssign = useMemo(
    () => plan.assignments.find((a) => a.tableId === activeTable.id && a.seatIndex === parsedCurrent.seatIndex),
    [plan.assignments, activeTable.id, parsedCurrent.seatIndex],
  );
  const activeWc = activeAssign ? Boolean(guestsById[activeAssign.guestId]?.wheelchair) : false;
  const currentView = useMemo(
    () => viewScore(activeTable, parsedCurrent.seatIndex, hallConfig, activeWc),
    [activeTable, parsedCurrent.seatIndex, hallConfig, activeWc],
  );
  const absTurnDeg = Math.min(180, Math.max(0, Math.abs(deg(currentView.turnAngle))));
  const markerLeftPct = clamp(scaleMarkerPercent(absTurnDeg), 2, 98);
  const currentBandInfo = BAND_BADGE_INFO[currentView.band];

  const seatStateRef = useRef({ seatId: currentSeatId, wc: activeWc });
  seatStateRef.current = { seatId: currentSeatId, wc: activeWc };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = (): void => setViewportMode(resolveViewportMode(window.innerWidth));
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Dynamically import 2nd HallEngine ONLY when pinned stage nears viewport (desktop & tablet).
  useEffect(() => {
    if (viewportMode === 'mobile' || !isNear) return;
    const el = canvasWrapRef.current;
    if (!el) return;
    let cancelled = false;
    let engine: HallEngine | null = null;

    void (async () => {
      try {
        const { HallEngine: EngineClass } = await import('../engine/HallEngine');
        if (cancelled) return;
        engine = new EngineClass(el, {
          quality: viewportMode === 'tablet' ? 'low' : 'medium',
          hallConfig,
          initialView: 'mandap',
          showcaseMode: true,
          externalLoop: true,
          keyboardTarget: stageHostRef.current,
          devMode: false,
          onViewChange: (v, tid) => {
            setEngineView(v);
            if (v === 'seat' && tid) setCurrentSeatId(tid);
          },
          onTopProjection: (proj) => setTopProjection(proj),
          onSeatTelemetry: (tel) => setTelemetry(tel),
          onToggleCone: () => setShowCone((c) => !c),
        });
        if (!engine.getStats().webgl2) {
          setWebglReady(false);
          engine.dispose();
          return;
        }
        engine.setPlan(plan, wcIds);
        applyStageStep(
          engine,
          activeStepRef.current,
          dadiSeat.seatId,
          dadiSeat.wheelchair,
          seatStateRef.current.seatId,
          seatStateRef.current.wc,
        );
        engine.renderFrame();
        engineRef.current = engine;
      } catch {
        setWebglReady(false);
      }
    })();

    return () => {
      cancelled = true;
      engine?.dispose();
      engineRef.current = null;
    };
  }, [viewportMode, isNear, hallConfig, plan, wcIds, dadiSeat]);

  // Shared rAF loop: drive pinned camera flight selection with dt-based lerp + renderFrame.
  useEffect(() => {
    if (viewportMode !== 'desktop' || typeof window === 'undefined') return;
    const unsubScroll = subscribeScrollFrame((dtSec) => {
      const tops = stepRefs.current.map((n) => n?.getBoundingClientRect().top ?? Number.POSITIVE_INFINITY);
      const targetIdx = pickActiveViewIndex(tops, window.innerHeight);
      const alpha = 1 - Math.exp(-6.3 * dtSec);
      smoothedStepRef.current += (targetIdx - smoothedStepRef.current) * alpha;
      const snapped = clamp(Math.round(smoothedStepRef.current), 0, TOTAL_STEPS - 1);
      if (snapped !== activeStepRef.current) {
        activeStepRef.current = snapped;
        setActiveStep(snapped);
        applyStageStep(
          engineRef.current,
          snapped,
          dadiSeat.seatId,
          dadiSeat.wheelchair,
          seatStateRef.current.seatId,
          seatStateRef.current.wc,
        );
      }
    });
    const unsubEngine = subscribeEngineFrame((tsMs) => {
      if (isNear && engineRef.current && !engineRef.current.isPaused()) {
        engineRef.current.renderFrame(tsMs);
      }
    });
    return () => {
      unsubScroll();
      unsubEngine();
    };
  }, [viewportMode, isNear, dadiSeat]);

  const handleSelectStep = useCallback(
    (idx: number) => {
      activeStepRef.current = idx;
      smoothedStepRef.current = idx;
      setActiveStep(idx);
      applyStageStep(
        engineRef.current,
        idx,
        dadiSeat.seatId,
        dadiSeat.wheelchair,
        seatStateRef.current.seatId,
        seatStateRef.current.wc,
      );
    },
    [dadiSeat],
  );

  const selectSeat = useCallback(
    (seatId: string) => {
      const parsed = parseSeatId(seatId);
      const assign = parsed
        ? plan.assignments.find((a) => a.tableId === parsed.tableId && a.seatIndex === parsed.seatIndex)
        : undefined;
      const wc = assign ? Boolean(guestsById[assign.guestId]?.wheelchair) : false;
      setCurrentSeatId(seatId);
      activeStepRef.current = FIVE_VIEW_ENTRIES.length;
      setActiveStep(FIVE_VIEW_ENTRIES.length);
      engineRef.current?.flyToSeat(seatId, wc);
    },
    [plan.assignments, guestsById],
  );

  const isSeatStep = activeStep >= FIVE_VIEW_ENTRIES.length;
  const posterSrc = isSeatStep
    ? SEAT_THUMB_POSTERS[currentSeatId] ?? '/posters/seat-t05-s01.webp'
    : FIVE_VIEW_ENTRIES[activeStep].screenshotPath;
  const activeLabel = isSeatStep ? 'Guest' : FIVE_VIEW_ENTRIES[activeStep].label;

  return (
    <HomeSection id="views" surface="blush-mat">
      {viewportMode === 'mobile' ? (
        <ViewsStageMobile
          thumbs={thumbs}
          currentSeatId={currentSeatId}
          onSelectSeat={setCurrentSeatId}
        />
      ) : (
        <div ref={sectionNearRef} className={viewportMode === 'desktop' ? 'grid grid-cols-12 items-start gap-8' : 'space-y-6'}>
          {/* Left column: 6-step scroll column with thin vertical progress rail (6 ticks) */}
          {viewportMode === 'desktop' ? (
            <ViewsStageDesktopSteps
              activeStep={activeStep}
              isSeatStep={isSeatStep}
              stepRefs={stepRefs}
              absTurnDeg={absTurnDeg}
              markerLeftPct={markerLeftPct}
              bandLabel={currentBandInfo.label}
              thumbs={thumbs}
              currentSeatId={currentSeatId}
              onSelectStep={handleSelectStep}
              onSelectSeat={selectSeat}
            />
          ) : (
            <div className="space-y-4">
              <div role="tablist" aria-label="Hall views" className="flex flex-wrap gap-2">
                {FIVE_VIEW_ENTRIES.map((entry, idx) => (
                  <button
                    key={entry.id}
                    type="button"
                    role="tab"
                    aria-selected={idx === activeStep}
                    onClick={() => handleSelectStep(idx)}
                    className={`min-h-[44px] rounded-sm border px-4 text-[14px] font-semibold transition-colors duration-150 ${
                      idx === activeStep
                        ? 'border-gold bg-brown text-white'
                        : 'border-line-strong/40 bg-surface text-brown hover:bg-ivory'
                    }`}
                  >
                    {entry.label}
                  </button>
                ))}
                <button
                  type="button"
                  role="tab"
                  aria-selected={isSeatStep}
                  onClick={() => handleSelectStep(FIVE_VIEW_ENTRIES.length)}
                  className={`min-h-[44px] rounded-sm border px-4 text-[14px] font-semibold transition-colors duration-150 ${
                    isSeatStep
                      ? 'border-gold bg-brown text-white'
                      : 'border-line-strong/40 bg-surface text-brown hover:bg-ivory'
                  }`}
                >
                  Stand at a seat
                </button>
              </div>
            </div>
          )}

          {/* Right column: ONE pinned live WebGL canvas (2nd total context) */}
          <div className={viewportMode === 'desktop' ? 'sticky top-[104px] col-span-7' : 'w-full'}>
            <div
              ref={stageHostRef}
              tabIndex={0}
              aria-label="Pinned interactive banquet hall view"
              className="relative h-[560px] w-full overflow-hidden rounded-[28px] border border-line bg-line shadow-3"
            >
              <img
                src={posterSrc}
                width={960}
                height={600}
                loading="lazy"
                decoding="async"
                alt={isSeatStep ? SEAT_VIEW_COPY.headline : FIVE_VIEW_ENTRIES[activeStep].heading}
                className="pointer-events-none absolute inset-0 h-full w-full object-cover"
              />
              {webglReady && isNear && <div ref={canvasWrapRef} className="relative h-full w-full" />}

              {engineView === 'top' && topProjection && !isSeatStep && (
                <TopOverlay
                  projection={topProjection}
                  plan={plan}
                  guestsById={guestsById}
                  showZones
                  tables={tables}
                  config={hallConfig}
                  selectedTableId={null}
                  selectedSeatId={null}
                />
              )}

              {isSeatStep ? (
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
                  onBack={() => handleSelectStep(0)}
                />
              ) : (
                <span className="pointer-events-none absolute left-4 top-4 z-10 rounded-full border-b-[3px] border-gold bg-brown px-4 py-1.5 text-[14px] font-semibold text-white shadow-1">
                  {activeLabel}
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </HomeSection>
  );
}
