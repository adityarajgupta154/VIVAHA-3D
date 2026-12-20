import { useEffect, useMemo, useRef, useState } from 'react';
import { viewScore, type Guest, type HallConfig, type Plan, type TableDef } from '@vivaha/shared';
import { HallEngine } from '../engine/HallEngine';
import type { EngineView } from '../engine/types';
import { ViewPills } from './ViewPills';
import { Button } from './base/Button';
import { LetterGridHeading } from './motion/LetterGridHeading';
import { prefersReducedMotion } from './motion/reveal';
import { BAND_BADGE_INFO } from './seatTelemetry';

export interface HomeHeroProps {
  hallConfig: HallConfig;
  tables: TableDef[];
  plan: Plan;
  guestsById: Record<string, Guest>;
  onOpenDemo: () => void;
  onWatchVideo: () => void;
  webglFallbackOverride?: boolean;
  introDone?: boolean;
  onReady?: () => void;
}

const FALLBACK_IMAGE = '/textures/hero-fallback.png';
const POSTER_IMAGE = '/textures/view-side.png';
const HERO_HEADLINE_LINES = ['A seating plan', 'you can walk', 'through.'] as const;

export function HomeHero({
  hallConfig,
  tables,
  plan,
  guestsById,
  onOpenDemo,
  onWatchVideo,
  webglFallbackOverride = false,
  introDone = true,
  onReady,
}: HomeHeroProps): JSX.Element {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HallEngine | null>(null);
  const [heroView, setHeroView] = useState<EngineView>('side');
  const [selectedSeatId, setSelectedSeatId] = useState<string | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(webglFallbackOverride);
  const [engineReady, setEngineReady] = useState(false);
  const [cardsVisible, setCardsVisible] = useState(() => prefersReducedMotion());
  const [secondCardVisible, setSecondCardVisible] = useState(cardsVisible);
  const [mobileExplored, setMobileExplored] = useState(false);

  const wcIds = useMemo(
    () => new Set(Object.values(guestsById).filter((g) => g.wheelchair).map((g) => g.id)),
    [guestsById],
  );

  // Live Dadi (G0201) seat and Table 05 summary derived from the real solved plan
  const dadiInfo = useMemo(() => {
    const a = plan.assignments.find((x) => x.guestId === 'G0201') ?? plan.assignments[0];
    const guest = a ? guestsById[a.guestId] : undefined;
    const tbl = a ? tables.find((t) => t.id === a.tableId) : undefined;
    if (!a || !guest || !tbl) return null;
    const vs = viewScore(tbl, a.seatIndex, hallConfig, guest.wheelchair);
    const seatId = `${tbl.id}-S${String(a.seatIndex).padStart(2, '0')}`;
    return {
      seatId,
      guestName: guest.name,
      tableId: tbl.id,
      seatNumber: a.seatIndex + 1,
      wheelchair: guest.wheelchair,
      band: BAND_BADGE_INFO[vs.band],
      score: Math.round(vs.score),
    };
  }, [plan, guestsById, tables, hallConfig]);

  const table05Info = useMemo(() => {
    const tbl = tables.find((t) => t.id === 'T05') ?? tables[0];
    const seated = plan.assignments
      .filter((a) => a.tableId === tbl.id)
      .sort((a, b) => a.seatIndex - b.seatIndex)
      .map((a) => ({ id: a.guestId, guest: guestsById[a.guestId] }))
      .filter((x) => Boolean(x.guest));
    return { table: tbl, guests: seated };
  }, [plan, tables, guestsById]);

  useEffect(() => {
    if (webglUnavailable) {
      onReady?.();
      return;
    }
    const el = containerRef.current;
    if (!el) return;
    const reduced = prefersReducedMotion();

    const engine = new HallEngine(el, {
      quality: typeof window !== 'undefined' && window.innerWidth < 768 ? 'low' : 'medium',
      hallConfig,
      devMode: false,
      onViewChange: (v) => setHeroView(v),
      onSelectSeat: (sid) => setSelectedSeatId(sid),
    });

    if (!engine.getStats().webgl2) {
      setWebglUnavailable(true);
      engine.dispose();
      onReady?.();
      return;
    }

    engine.setPlan(plan, wcIds);
    engine.renderFrame();
    setEngineReady(true);
    engine.startHeroSequence(reduced, () => setCardsVisible(true));
    engineRef.current = engine;
    onReady?.();
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [hallConfig, plan, wcIds, webglUnavailable, onReady]);

  useEffect(() => {
    if (!cardsVisible || secondCardVisible) return;
    const id = window.setTimeout(() => setSecondCardVisible(true), 400);
    return () => window.clearTimeout(id);
  }, [cardsVisible, secondCardVisible]);

  return (
    <section id="top" className="w-full overflow-x-clip bg-ivory">
      <div className="mx-auto grid max-w-[1240px] grid-cols-1 items-center gap-8 px-4 pb-20 pt-6 sm:px-6 md:px-10 lg:grid-cols-12 lg:gap-10 lg:pb-24 lg:pt-0">
        <div className="min-w-0 space-y-6 lg:col-span-5 lg:py-16">
          <LetterGridHeading
            as="h1"
            text="A seating plan you can walk through."
            lines={HERO_HEADLINE_LINES}
            active={introDone}
            className="type-display-1 max-w-[11ch] text-left lg:max-w-[490px]"
          />
          <p className="type-lead text-ink-2">
            Solve who sits where for 400 guests, keep Dadi warm and away from the door, then stand at any seat and see what the guest will see.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary" onClick={onOpenDemo}>
              Open demo wedding
            </Button>
            <Button variant="secondary" onClick={onWatchVideo}>
              Watch the video (3 min)
            </Button>
          </div>
          <p className="type-small text-ink-3">
            Runs on AWS Amplify, Step Functions and Lambda. Built for Winter Hacks 2026.
          </p>
        </div>

        <div className="relative min-w-0 pb-4 pl-4 lg:col-span-7 lg:-mr-10 lg:-mt-[68px] xl:-mr-[max(40px,calc(50vw-620px))]">
          {/* Signature blush mat offset 16 px down and left behind the canvas (DESIGN 10.3) */}
          <div aria-hidden="true" className="absolute bottom-0 left-0 right-4 top-4 rounded-lg bg-blush-mat" />

          {/* M3 mask wipe frame bleeding to right and top edge under sticky nav */}
          <div
            onPointerDown={() => engineRef.current?.stopHeroSequence()}
            className={`mask-wipe relative aspect-[4/5] w-full overflow-hidden rounded-lg border border-line bg-surface shadow-3 md:aspect-auto md:h-[580px] lg:h-[748px] lg:rounded-r-none lg:rounded-tr-none ${
              introDone ? 'mask-wipe-active' : ''
            }`}
          >
            {/* Poster frame shows immediately while HallEngine boots so hero is never blank (P5 1a) */}
            {!webglUnavailable && (
              <img
                src={POSTER_IMAGE}
                alt=""
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
                  engineReady ? 'opacity-0' : 'opacity-100'
                }`}
              />
            )}

            {webglUnavailable ? (
              <div className="relative h-full w-full">
                <img
                  src={FALLBACK_IMAGE}
                  alt="Side angle view of the 3D wedding banquet hall"
                  className="h-full w-full object-cover"
                />
                <div className="absolute bottom-4 right-4 z-20">
                  <Button
                    variant="secondary"
                    size="compact"
                    onClick={() => setWebglUnavailable(false)}
                  >
                    Load the live hall
                  </Button>
                </div>
              </div>
            ) : (
              <div
                ref={containerRef}
                className={`relative h-full w-full transition-opacity duration-300 ${
                  engineReady ? 'opacity-100' : 'opacity-0'
                } ${
                  !mobileExplored ? 'pointer-events-none md:pointer-events-auto' : 'pointer-events-auto'
                }`}
              />
            )}

            {!webglUnavailable && (
              <div className="lg:pt-[68px]">
                <div className="lg:absolute lg:inset-x-0 lg:top-[68px]">
                  <ViewPills
                    view={heroView}
                    hasSeatSelection={Boolean(selectedSeatId ?? dadiInfo?.seatId)}
                    onSelectView={(next) => {
                      engineRef.current?.stopHeroSequence();
                      if (next === 'seat') {
                        const sid = selectedSeatId ?? dadiInfo?.seatId;
                        if (sid) engineRef.current?.flyToSeat(sid, dadiInfo?.wheelchair);
                      } else if (next === 'table') {
                        engineRef.current?.setView('table', 'T05');
                      } else {
                        engineRef.current?.setView(next);
                      }
                    }}
                  />
                </div>
              </div>
            )}

            {!webglUnavailable && !mobileExplored && (
              <div className="absolute bottom-4 left-1/2 z-20 -translate-x-1/2 md:hidden">
                <Button variant="secondary" size="compact" onClick={() => setMobileExplored(true)}>
                  Explore the hall
                </Button>
              </div>
            )}
          </div>

          {/* Compact Table 05 card overlapping canvas edge by 24 px (DESIGN 10.3, P5 4) */}
          <aside
            aria-label="Table 05 summary"
            className={`absolute right-4 top-20 z-20 hidden w-[256px] rounded-md border border-line bg-surface/95 p-4 shadow-2 backdrop-blur-md transition-opacity duration-200 sm:block lg:right-6 lg:top-[152px] ${
              cardsVisible ? 'opacity-100' : 'pointer-events-none opacity-0'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-ui text-[18px] font-semibold text-brown">
                Table {table05Info.table.id.slice(1)}
              </h2>
              <span className="rounded-xs bg-success-bg px-2 py-0.5 text-[12px] font-semibold text-success tabular-nums">
                Warm {table05Info.table.warmth.toFixed(2)}
              </span>
            </div>
            <ul className="mt-2 space-y-1 text-[13px] text-ink-2">
              {table05Info.guests.slice(0, 4).map(({ id, guest }) => (
                <li key={id} className="truncate">
                  {guest.name}
                </li>
              ))}
              {table05Info.guests.length > 4 && (
                <li className="text-ink-3 tabular-nums">
                  + {table05Info.guests.length - 4} more
                </li>
              )}
            </ul>
          </aside>

          {/* Dadi (Kamla Devi, G0201) PiP seat card overlapping canvas edge by 24 px (DESIGN 10.3, P5 4) */}
          {dadiInfo && (
            <button
              type="button"
              tabIndex={secondCardVisible ? 0 : -1}
              aria-hidden={!secondCardVisible}
              onClick={() => {
                engineRef.current?.stopHeroSequence();
                setSelectedSeatId(dadiInfo.seatId);
                engineRef.current?.flyToSeat(dadiInfo.seatId, dadiInfo.wheelchair);
              }}
              className={`absolute -left-2 bottom-8 z-20 hidden h-[170px] w-[280px] flex-col justify-between rounded-md border-2 border-surface bg-surface/95 p-3.5 text-left shadow-2 backdrop-blur-md transition-opacity duration-200 hover:bg-surface sm:flex lg:-left-6 ${
                secondCardVisible ? 'opacity-100' : 'pointer-events-none opacity-0'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-maroon tabular-nums">
                  Table {dadiInfo.tableId.slice(1)}, seat {dadiInfo.seatNumber}
                </span>
                <span className={`rounded-xs px-2 py-0.5 text-[12px] font-semibold tabular-nums ${dadiInfo.band.className}`}>
                  {dadiInfo.band.label}, {dadiInfo.score}
                </span>
              </div>
              <div>
                <p className="text-[16px] font-semibold text-brown">{dadiInfo.guestName}</p>
                <p className="text-[13px] text-ink-2">Stand at this seat in the hall</p>
              </div>
              <span className="text-[13px] font-semibold text-maroon">View from this seat</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
