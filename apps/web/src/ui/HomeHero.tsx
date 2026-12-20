import { useEffect, useMemo, useRef, useState } from 'react';
import { viewScore, type Guest, type HallConfig, type Plan, type TableDef } from '@vivaha/shared';
import type { HallEngine } from '../engine/HallEngine';
import type { EngineView } from '../engine/types';
import { ViewPills } from './ViewPills';
import { HeroOverlayCards } from './HeroOverlayCards';
import { Button } from './base/Button';
import { LetterGridHeading } from './motion/LetterGridHeading';
import { markHeroEngineReady } from './motion/motionReady';
import { prefersReducedMotion } from './motion/reveal';
import { subscribeEngineFrame } from './motion/useSmoothScroll';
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

const POSTER_IMAGE = '/posters/hero.webp';
const HERO_HEADLINE_LINES = ['A seating plan', 'you can walk', 'through.'] as const;
const ENGINE_TIMEOUT_MS = 4000;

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
  const sectionRef = useRef<HTMLElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HallEngine | null>(null);
  const [heroView, setHeroView] = useState<EngineView>('side');
  const [selectedSeatId, setSelectedSeatId] = useState<string | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(webglFallbackOverride);
  const [engineReady, setEngineReady] = useState(false);
  const [cardsVisible, setCardsVisible] = useState(() => prefersReducedMotion());
  const [secondCardVisible, setSecondCardVisible] = useState(cardsVisible);
  const [mobileExplored, setMobileExplored] = useState(false);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = (): void => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const wcIds = useMemo(
    () => new Set(Object.values(guestsById).filter((g) => g.wheelchair).map((g) => g.id)),
    [guestsById],
  );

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

  const statItems = useMemo(
    () => [
      { value: Object.keys(guestsById).length, label: 'guests' },
      { value: tables.length, label: 'tables' },
      { value: plan.scarcity.warmSeats, label: 'warm seats' },
    ],
    [guestsById, tables.length, plan.scarcity.warmSeats],
  );

  // Dynamically import HallEngine (and Three.js) after first paint.
  // On mobile (< 768 px), wait until the visitor taps "Explore the hall" (H2 Step 4).
  const shouldBootEngine = !webglUnavailable && (!isMobile || mobileExplored);

  useEffect(() => {
    if (!shouldBootEngine) {
      markHeroEngineReady();
      setCardsVisible(true);
      onReady?.();
      return;
    }
    const el = containerRef.current;
    if (!el) return;
    const reduced = prefersReducedMotion();
    let cancelled = false;
    let engine: HallEngine | null = null;

    const timeoutId = window.setTimeout(() => {
      if (!cancelled) {
        markHeroEngineReady();
        onReady?.();
      }
    }, ENGINE_TIMEOUT_MS);

    const mountEngine = async (): Promise<void> => {
      if (cancelled) return;
      try {
        const { HallEngine: EngineClass } = await import('../engine/HallEngine');
        if (cancelled) return;
        engine = new EngineClass(el, {
          quality: isMobile ? 'low' : 'medium',
          hallConfig,
          externalLoop: true,
          devMode: false,
          onViewChange: (v) => setHeroView(v),
          onSelectSeat: (sid) => setSelectedSeatId(sid),
        });
        if (!engine.getStats().webgl2) {
          engine.dispose();
          engine = null;
          setWebglUnavailable(true);
          window.clearTimeout(timeoutId);
          markHeroEngineReady();
          onReady?.();
          return;
        }
        engine.setPlan(plan, wcIds);
        engine.renderFrame();
        engineRef.current = engine;
        window.clearTimeout(timeoutId);
        setEngineReady(true);
        markHeroEngineReady();
        engine.startHeroSequence(reduced, () => setCardsVisible(true));
        onReady?.();
      } catch {
        setWebglUnavailable(true);
        window.clearTimeout(timeoutId);
        markHeroEngineReady();
        onReady?.();
      }
    };

    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    let idleId = 0;
    let timerId = 0;
    if (mobileExplored) {
      void mountEngine();
    } else if (typeof win.requestIdleCallback === 'function') {
      idleId = win.requestIdleCallback(() => void mountEngine(), { timeout: 600 });
    } else {
      timerId = window.setTimeout(() => void mountEngine(), 16);
    }

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      if (idleId && typeof win.cancelIdleCallback === 'function') win.cancelIdleCallback(idleId);
      if (timerId) window.clearTimeout(timerId);
      engine?.dispose();
      engineRef.current = null;
    };
  }, [shouldBootEngine, isMobile, mobileExplored, hallConfig, plan, wcIds, onReady]);

  // Shared rAF loop drives hero engine and pauses (does NOT destroy) it when > 120% viewport away (H2 Step 1.3 & 1.5).
  useEffect(() => {
    if (!engineReady) return;
    return subscribeEngineFrame((tsMs) => {
      const engine = engineRef.current;
      const section = sectionRef.current;
      if (!engine || !section) return;
      const rect = section.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const farAway = rect.bottom < -vh * 1.2 || rect.top > vh * 2.2;
      if (farAway) {
        if (!engine.isPaused()) engine.pause();
        return;
      }
      if (engine.isPaused()) engine.resume();
      engine.renderFrame(tsMs);
    });
  }, [engineReady]);

  useEffect(() => {
    if (!cardsVisible || secondCardVisible) return;
    const id = window.setTimeout(() => setSecondCardVisible(true), 400);
    return () => window.clearTimeout(id);
  }, [cardsVisible, secondCardVisible]);

  return (
    <section
      id="top"
      ref={sectionRef}
      className="relative w-full overflow-x-clip bg-ivory pt-[68px]"
    >
      <div className="mx-auto grid min-h-[calc(100svh-68px)] max-w-[1240px] grid-cols-1 items-center gap-8 px-4 pb-12 pt-4 sm:px-6 md:px-10 lg:grid-cols-12 lg:gap-10 lg:py-0">
        {/* Left 5 columns: Headline + M6 stroke under "walk", lead, CTAs, stat strip */}
        <div className="relative z-10 min-w-0 space-y-6 lg:col-span-5 lg:py-16">
          <LetterGridHeading
            as="h1"
            text="A seating plan you can walk through."
            lines={HERO_HEADLINE_LINES}
            underlineWord="walk"
            active={introDone}
            className="type-display-1 max-w-none text-left"
          />
          <p className="type-lead max-w-[46ch] text-ink-2">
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
          <dl
            aria-label="Demo wedding overview"
            className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line pt-5"
          >
            {statItems.map((item, idx) => (
              <div
                key={item.label}
                className={idx > 0 ? 'border-l border-line pl-6' : ''}
              >
                <dd className="font-display text-[28px] leading-none text-maroon tabular-nums">
                  {item.value}
                </dd>
                <dt className="type-caption mt-1 text-ink-3">{item.label}</dt>
              </div>
            ))}
          </dl>
          <p className="type-small text-ink-3">
            Runs on AWS Amplify, Step Functions and Lambda. Built for Winter Hacks 2026.
          </p>
        </div>

        {/* Right 7 columns: bleeding hall canvas with left corners 32px, blush mat offset 16px */}
        <div className="relative min-w-0 pb-4 pl-4 lg:col-span-7 lg:-mr-10 lg:-mt-[68px] lg:self-stretch xl:-mr-[max(40px,calc(50vw-620px))]">
          <div
            aria-hidden="true"
            className="absolute bottom-0 left-0 right-4 top-4 rounded-l-[32px] rounded-r-none bg-blush-mat lg:top-4 lg:right-0"
          />

          <div
            onPointerDown={() => engineRef.current?.stopHeroSequence()}
            className={`mask-wipe relative aspect-[4/5] w-full overflow-hidden rounded-[28px] border border-line bg-surface shadow-3 md:aspect-auto md:h-[560px] lg:h-full lg:min-h-[100svh] lg:rounded-l-[32px] lg:rounded-r-none lg:border-r-0 ${
              introDone ? 'mask-wipe-active' : ''
            }`}
          >
            {!webglUnavailable && (
              <img
                src={POSTER_IMAGE}
                width={1280}
                height={720}
                decoding="async"
                alt="Side angle view of the 3D wedding banquet hall"
                className={`pointer-events-none absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
                  engineReady ? 'opacity-0' : 'opacity-100'
                }`}
              />
            )}

            {webglUnavailable ? (
              <div className="relative h-full w-full">
                <img
                  src={POSTER_IMAGE}
                  width={1280}
                  height={720}
                  alt="Side angle view of the 3D wedding banquet hall"
                  className="h-full w-full object-cover"
                />
                <div className="absolute bottom-4 right-4 z-20">
                  <Button variant="secondary" size="compact" onClick={() => setWebglUnavailable(false)}>
                    Load the live hall
                  </Button>
                </div>
              </div>
            ) : (
              <div
                ref={containerRef}
                className={`relative h-full w-full transition-opacity duration-300 ${
                  engineReady ? 'opacity-100' : 'opacity-0'
                } ${!mobileExplored ? 'pointer-events-none md:pointer-events-auto' : 'pointer-events-auto'}`}
              />
            )}

            {!webglUnavailable && (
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
            )}

            {!webglUnavailable && !mobileExplored && (
              <div className="absolute bottom-4 left-1/2 z-20 -translate-x-1/2 md:hidden">
                <Button variant="secondary" size="compact" onClick={() => setMobileExplored(true)}>
                  Explore the hall
                </Button>
              </div>
            )}
          </div>

          <HeroOverlayCards
            table05={table05Info}
            dadiInfo={dadiInfo}
            cardsVisible={cardsVisible}
            secondCardVisible={secondCardVisible}
            onSelectDadi={(info) => {
              engineRef.current?.stopHeroSequence();
              setSelectedSeatId(info.seatId);
              engineRef.current?.flyToSeat(info.seatId, info.wheelchair);
            }}
          />
        </div>
      </div>
    </section>
  );
}
