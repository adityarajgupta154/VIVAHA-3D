import { useEffect, useMemo, useRef, useState } from 'react';
import type { Guest, HallConfig, Plan, TableDef } from '@vivaha/shared';
import { HallEngine } from '../engine/HallEngine';
import type { TopViewProjection } from '../engine/topProjection';
import type { EngineView } from '../engine/types';
import { TopOverlay } from './TopOverlay';
import { HomeSection } from './HomeSection';
import { useNearViewport } from './motion/reveal';
import { subscribeScrollFrame } from './motion/useSmoothScroll';
import {
  FIVE_VIEW_ENTRIES,
  pickActiveViewIndex,
  resolveViewportMode,
  type ViewportMode,
} from './homeSectionsData';

export interface HomeFiveViewsProps {
  hallConfig: HallConfig;
  tables: TableDef[];
  plan: Plan;
  guestsById: Record<string, Guest>;
}

function triggerView(
  engine: HallEngine | null,
  view: EngineView,
  dadiSeatId: string,
  dadiWc: boolean,
): void {
  if (!engine) return;
  if (view === 'seat') {
    engine.flyToSeat(dadiSeatId, dadiWc);
  } else if (view === 'table') {
    engine.setView('table', 'T05');
  } else {
    engine.setView(view);
  }
}

export function HomeFiveViews({
  hallConfig,
  tables,
  plan,
  guestsById,
}: HomeFiveViewsProps): JSX.Element {
  const [viewportMode, setViewportMode] = useState<ViewportMode>(() =>
    typeof window !== 'undefined' ? resolveViewportMode(window.innerWidth) : 'desktop',
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const [engineView, setEngineView] = useState<EngineView>('mandap');
  const [topProjection, setTopProjection] = useState<TopViewProjection | null>(null);
  const [webglReady, setWebglReady] = useState(true);

  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const { ref: sectionNearRef, isNear } = useNearViewport<HTMLDivElement>('240px 0px');
  const engineRef = useRef<HallEngine | null>(null);
  const entryRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeIdxRef = useRef(0);
  const smoothedIdxRef = useRef(0);

  const wcIds = useMemo(
    () => new Set(Object.values(guestsById).filter((g) => g.wheelchair).map((g) => g.id)),
    [guestsById],
  );

  const dadiSeat = useMemo(() => {
    const a = plan.assignments.find((x) => x.guestId === 'G0201') ?? plan.assignments[0];
    const g = a ? guestsById[a.guestId] : undefined;
    return {
      seatId: a ? `${a.tableId}-S${String(a.seatIndex).padStart(2, '0')}` : 'T05-S00',
      wheelchair: Boolean(g?.wheelchair),
    };
  }, [plan, guestsById]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = (): void => setViewportMode(resolveViewportMode(window.innerWidth));
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Mount showcase HallEngine ONLY when near viewport to stay within <= 2 live WebGL contexts (P5 1c)
  useEffect(() => {
    if (viewportMode === 'mobile' || !isNear) return;
    const el = canvasWrapRef.current;
    if (!el) return;
    const engine = new HallEngine(el, {
      quality: viewportMode === 'tablet' ? 'low' : 'medium',
      hallConfig,
      initialView: 'mandap',
      showcaseMode: true,
      devMode: false,
      onViewChange: (v) => setEngineView(v),
      onTopProjection: (proj) => setTopProjection(proj),
    });
    if (!engine.getStats().webgl2) {
      setWebglReady(false);
      engine.dispose();
      return;
    }
    engine.setPlan(plan, wcIds);
    triggerView(engine, FIVE_VIEW_ENTRIES[activeIdxRef.current].id, dadiSeat.seatId, dadiSeat.wheelchair);
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [viewportMode, isNear, hallConfig, plan, wcIds, dadiSeat]);

  // M4: Drive active view & camera flights from the shared Lenis/rAF loop with dt-based lerp (~0.1 @ 60fps)
  useEffect(() => {
    if (viewportMode !== 'desktop' || typeof window === 'undefined') return;
    return subscribeScrollFrame((dtSec) => {
      const tops = entryRefs.current.map((node) => node?.getBoundingClientRect().top ?? Number.POSITIVE_INFINITY);
      const targetIdx = pickActiveViewIndex(tops, window.innerHeight);
      const alpha = 1 - Math.exp(-6.3 * dtSec);
      smoothedIdxRef.current += (targetIdx - smoothedIdxRef.current) * alpha;
      const snapped = Math.round(smoothedIdxRef.current);
      if (snapped !== activeIdxRef.current && snapped >= 0 && snapped < FIVE_VIEW_ENTRIES.length) {
        activeIdxRef.current = snapped;
        setActiveIndex(snapped);
        triggerView(engineRef.current, FIVE_VIEW_ENTRIES[snapped].id, dadiSeat.seatId, dadiSeat.wheelchair);
      }
    });
  }, [viewportMode, dadiSeat]);

  const handleSelectEntry = (idx: number): void => {
    activeIdxRef.current = idx;
    setActiveIndex(idx);
    triggerView(engineRef.current, FIVE_VIEW_ENTRIES[idx].id, dadiSeat.seatId, dadiSeat.wheelchair);
  };

  const activeEntry = FIVE_VIEW_ENTRIES[activeIndex];

  return (
    <HomeSection id="views" surface="blush-mat">
        {viewportMode === 'mobile' ? (
          <div
            role="region"
            aria-label="Five views of the banquet hall"
            className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {FIVE_VIEW_ENTRIES.map((entry) => (
              <article
                key={entry.id}
                className="w-[86%] shrink-0 snap-center overflow-hidden rounded-md border border-line bg-ivory shadow-1"
              >
                <img
                  src={entry.screenshotPath}
                  alt={entry.heading}
                  className="aspect-[16/10] w-full object-cover"
                />
                <div className="space-y-1.5 p-4">
                  <h3 className="text-[20px] font-semibold leading-[1.3] text-maroon">{entry.heading}</h3>
                  <p className="type-body text-ink-2">{entry.description}</p>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className={viewportMode === 'desktop' ? 'grid grid-cols-12 items-start gap-10' : 'space-y-6'}>
            {viewportMode === 'desktop' ? (
              <div className="col-span-5 space-y-12 py-8">
                {FIVE_VIEW_ENTRIES.map((entry, idx) => {
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={entry.id}
                      ref={(node) => { entryRefs.current[idx] = node; }}
                      type="button"
                      onClick={() => handleSelectEntry(idx)}
                      className={`block w-full border-l-[3px] py-4 pl-5 text-left transition-colors duration-150 ${
                        isActive ? 'border-gold' : 'border-transparent'
                      }`}
                    >
                      <h3
                        className={`text-[28px] font-semibold leading-[1.28] tracking-[-0.005em] ${
                          isActive ? 'text-maroon' : 'text-brown hover:text-maroon'
                        }`}
                      >
                        {entry.heading}
                      </h3>
                      <p className="type-body mt-2 text-ink-2">{entry.description}</p>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-4">
                <div role="tablist" aria-label="Five views" className="flex flex-wrap gap-2">
                  {FIVE_VIEW_ENTRIES.map((entry, idx) => {
                    const isActive = idx === activeIndex;
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => handleSelectEntry(idx)}
                        className={`min-h-[44px] rounded-sm border px-4 text-[14px] font-semibold transition-colors duration-150 ${
                          isActive
                            ? 'border-gold bg-brown text-white'
                            : 'border-line bg-ivory text-brown hover:bg-blush-wash'
                        }`}
                      >
                        {entry.label}
                      </button>
                    );
                  })}
                </div>
                <div className="border-l-[3px] border-gold pl-4">
                  <h3 className="type-title text-maroon">{activeEntry.heading}</h3>
                  <p className="type-body mt-1 text-ink-2">{activeEntry.description}</p>
                </div>
              </div>
            )}

            <div ref={sectionNearRef} className={viewportMode === 'desktop' ? 'sticky top-[104px] col-span-7' : 'w-full'}>
              <div className="relative pl-4 pb-4">
                <div aria-hidden="true" className="absolute bottom-0 left-0 right-4 top-4 rounded-lg bg-blush-mat" />
                <div className="relative h-[560px] w-full overflow-hidden rounded-lg border border-line bg-line shadow-3">
                  <img
                    src={activeEntry.screenshotPath}
                    alt={activeEntry.heading}
                    className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                  />
                  {webglReady && isNear && <div ref={canvasWrapRef} className="relative h-full w-full" />}
                  {engineView === 'top' && topProjection && (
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
                  <span className="pointer-events-none absolute left-4 top-4 z-10 rounded-full border-b-[3px] border-gold bg-brown px-4 py-1.5 text-[14px] font-semibold text-white shadow-1">
                    {activeEntry.label}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
    </HomeSection>
  );
}
