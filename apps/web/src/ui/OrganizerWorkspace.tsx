import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildTables, parseHallConfig, parseWeights, type Guest } from '@vivaha/shared';
import hallYaml from '../../../../config/hall.config.yaml?raw';
import weightsYaml from '../../../../config/weights.yaml?raw';
import demoEvent from '../../../../data/demo-event.json';
import { SolveRunner, type ToastNotice } from '../api/solveRunner';
import type { RepairSummary } from '../api/types';
import { parseSeatId } from '../camera/math';
import { preloadHallAssets, type AssetLoadProgress } from '../engine/assetPreloader';
import { HallEngine } from '../engine/HallEngine';
import type { TopViewProjection } from '../engine/topProjection';
import type { HoverTooltipData, SeatTelemetry } from '../engine/types';
import { vivahaActions } from '../state/actions';
import type { InvalidCsvRow } from '../state/csvImport';
import { useVivahaStore } from '../state/store';
import { CanvasOverlays } from './CanvasOverlays';
import { HelpDialog } from './HelpDialog';
import { LateRsvpDialog } from './LateRsvpDialog';
import { LeftPanel } from './LeftPanel';
import { LoadingSplash } from './LoadingSplash';
import { MobileSheet } from './MobileSheet';
import { ShareSeatDialog } from './ShareSeatDialog';
import { SvgTopFallback } from './SvgTopFallback';
import { TopBar } from './TopBar';
import { parseShareGuestHash, resolveGuestSeatTarget } from './seatTelemetry';

const hallConfig = parseHallConfig(hallYaml);
const weightsConfig = parseWeights(weightsYaml);
const HALL_PRELOAD_URLS = ['/textures/carpet.png'] as const;

export function OrganizerWorkspace({
  initialLateRsvpOpen = false,
}: {
  initialLateRsvpOpen?: boolean;
}): JSX.Element {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HallEngine | null>(null);
  const runnerRef = useRef<SolveRunner | null>(null);
  const shareBootRef = useRef<string | null>(null);
  const [canvasWidth, setCanvasWidth] = useState(1280);

  const [hover, setHover] = useState<HoverTooltipData | null>(null);
  const [telemetry, setTelemetry] = useState<SeatTelemetry | null>(null);
  const [topProjection, setTopProjection] = useState<TopViewProjection | null>(null);
  const [hintDismissed, setHintDismissed] = useState(false);
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [devMockMode, setDevMockMode] = useState<boolean>(
    () => import.meta.env.VITE_USE_MOCK !== 'false' || !(import.meta.env.VITE_API_URL ?? '').trim(),
  );
  const [invalidImportRows, setInvalidImportRows] = useState<InvalidCsvRow[]>([]);
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [lateRsvpOpen, setLateRsvpOpen] = useState(initialLateRsvpOpen);
  const [shareOpen, setShareOpen] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [repairSummary, setRepairSummary] = useState<RepairSummary | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [webglFallback, setWebglFallback] = useState(false);
  const [splashDone, setSplashDone] = useState(false);
  const [splashProgress, setSplashProgress] = useState<AssetLoadProgress>({
    loadedBytes: 0,
    totalBytes: 0,
    percent: 0,
    done: false,
  });
  const [shareGuestId, setShareGuestId] = useState<string | null>(() =>
    typeof window !== 'undefined' ? parseShareGuestHash(window.location.hash) : null,
  );

  const view = useVivahaStore((s) => s.view);
  const selectedTableId = useVivahaStore((s) => s.selectedTableId);
  const selectedSeatId = useVivahaStore((s) => s.selectedSeatId);
  const quality = useVivahaStore((s) => s.quality);
  const eventMeta = useVivahaStore((s) => s.event);
  const guestsById = useVivahaStore((s) => s.guests);
  const plan = useVivahaStore((s) => s.plan);
  const solve = useVivahaStore((s) => s.solve);
  const overlays = useVivahaStore((s) => s.overlays);
  const movedGuestIds = useVivahaStore((s) => s.movedGuestIds);
  const renderPlan = plan?.status === 'INFEASIBLE' ? null : plan;

  const tables = useMemo(() => buildTables(hallConfig), []);
  const tableById = useMemo(() => new Map(tables.map((t) => [t.id, t])), [tables]);
  const closedTables = eventMeta?.closedTables ?? [];

  const showToast = useCallback((notice: string | ToastNotice): void => {
    const resolved: ToastNotice = typeof notice === 'string' ? { message: notice } : notice;
    setToast(resolved);
    setAnnouncement(resolved.message);
  }, []);

  const getRunner = useCallback((): SolveRunner => {
    if (!runnerRef.current) {
      runnerRef.current = new SolveRunner(
        hallConfig,
        weightsConfig,
        {
          onToast: showToast,
          onElapsed: setElapsedMs,
          onRepairSummary: setRepairSummary,
        },
        devMockMode,
      );
    }
    return runnerRef.current;
  }, [showToast, devMockMode]);

  useEffect(() => {
    let active = true;
    void preloadHallAssets(HALL_PRELOAD_URLS, (p) => {
      if (active) setSplashProgress(p);
    })
      .then(() => engineRef.current?.warmup())
      .finally(() => {
        if (active) setSplashDone(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onHash = (): void => setShareGuestId(parseShareGuestHash(window.location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent): void => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === '?' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setHelpOpen((prev) => !prev);
      } else if (
        e.key === '[' &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        useVivahaStore.getState().view !== 'seat'
      ) {
        e.preventDefault();
        setPanelCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateW = (): void => { if (el.clientWidth > 0) setCanvasWidth(el.clientWidth); };
    updateW();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateW) : null;
    ro?.observe(el);
    const raf = window.requestAnimationFrame(() => engineRef.current?.resize());
    return () => { ro?.disconnect(); window.cancelAnimationFrame(raf); };
  }, [panelCollapsed]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const engine = new HallEngine(el, {
      quality: useVivahaStore.getState().quality,
      hallConfig,
      onHover: setHover,
      onSelectTable: (tableId) => useVivahaStore.getState().selectTable(tableId),
      onSelectSeat: (seatId) => useVivahaStore.getState().selectSeat(seatId),
      onViewChange: (nextView, targetId) => {
        useVivahaStore.getState().setView(nextView);
        if (nextView === 'table' && targetId) useVivahaStore.getState().selectTable(targetId);
        if (nextView === 'seat' && targetId) useVivahaStore.getState().selectSeat(targetId);
      },
      onSeatTelemetry: setTelemetry,
      onTopProjection: setTopProjection,
      onToggleCone: () => vivahaActions.setOverlay({ cone: !useVivahaStore.getState().overlays.cone }),
      onToggleWinter: () => vivahaActions.setOverlay({ winter: !useVivahaStore.getState().overlays.winter }),
      onContextChange: (available) => setWebglFallback(!available),
    });
    engineRef.current = engine;
    vivahaActions.bindEngine(engine);
    if (!engine.getStats().webgl2) {
      setWebglFallback(true);
    }
    const existingPlan = useVivahaStore.getState().plan;
    if (existingPlan && existingPlan.status !== 'INFEASIBLE') {
      vivahaActions.setPlan(existingPlan);
    }
    return () => {
      vivahaActions.bindEngine(null);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!shareGuestId) return;
    if (!renderPlan) {
      if (solve.status === 'idle' && shareBootRef.current !== shareGuestId) {
        shareBootRef.current = shareGuestId;
        if (Object.keys(guestsById).length === 0) {
          vivahaActions.loadGuestRecords((demoEvent as { guests: Guest[] }).guests);
        }
        void getRunner().runFullSolve();
      }
      return;
    }
    const lookup = resolveGuestSeatTarget(shareGuestId, renderPlan, guestsById);
    if (lookup.status === 'seated') {
      useVivahaStore.getState().flyToSeat(lookup.seatId);
      engineRef.current?.loadShareSeat(lookup.seatId, lookup.wheelchair);
      setShareGuestId(null);
    } else if (lookup.status === 'unseated') {
      showToast('Not seated yet. Solve seating to place this guest');
      setShareGuestId(null);
    }
  }, [shareGuestId, renderPlan, guestsById, solve.status, getRunner, showToast]);

  const parsedSeat = selectedSeatId ? parseSeatId(selectedSeatId) : null;
  const activeSeatTable = parsedSeat ? tableById.get(parsedSeat.tableId) : undefined;
  const activeTable = selectedTableId ? tableById.get(selectedTableId) : undefined;
  const isWheelchairSeat = Boolean(
    activeSeatTable &&
      parsedSeat &&
      renderPlan?.assignments.some((a) => {
        if (a.tableId !== activeSeatTable.id || a.seatIndex !== parsedSeat.seatIndex) return false;
        return guestsById[a.guestId]?.wheelchair;
      }),
  );

  useEffect(() => {
    engineRef.current?.setSelectedSeatOverlay(selectedSeatId, isWheelchairSeat);
  }, [selectedSeatId, isWheelchairSeat]);

  const tabProps = {
    guests: guestsById,
    tables,
    closedTables,
    plan,
    solve,
    elapsedMs,
    movedGuestIds,
    selectedSeatId,
    invalidImportRows,
    onSolve: () => void getRunner().runFullSolve(),
    onCancelSolve: () => getRunner().cancel(),
    onSwitchToTop: () => vivahaActions.selectView('top'),
    onSelectGuestSeat: (g: Guest) => {
      const lookup = resolveGuestSeatTarget(g.id, renderPlan, guestsById);
      if (lookup.status === 'seated') vivahaActions.openSeat(lookup.seatId, g.wheelchair);
      else showToast('Not seated yet. Solve seating to place this guest');
    },
    onOpenSeat: (seatId: string, wc: boolean) => vivahaActions.openSeat(seatId, wc),
    onFocusTable: (tid: string) => vivahaActions.focusTable(tid),
    onAddGuest: (draft: Omit<Guest, 'id'>) => vivahaActions.addGuest(draft),
    onEditGuest: (id: string, draft: Omit<Guest, 'id'>) => vivahaActions.updateGuest(id, draft),
    onDeleteGuest: (id: string) => vivahaActions.deleteGuest(id),
    onImportCsvText: (csvText: string) => {
      const summary = vivahaActions.importGuestCsvText(csvText);
      setInvalidImportRows(summary.invalidRows);
      showToast(summary.headerError ?? `Imported ${summary.imported} guests`);
    },
    onLoadDemo: () => {
      const demoList = (demoEvent as { guests: Guest[] }).guests;
      vivahaActions.loadGuestRecords(demoList);
      setInvalidImportRows([]);
      showToast(`Loaded ${demoList.length} demo guests`);
    },
    onAddCannot: (a: string, b: string) => vivahaActions.addCannotSitWith(a, b),
    onRemoveCannot: (a: string, b: string) => vivahaActions.removeCannotSitWith(a, b),
    onAddMust: (a: string, b: string) => vivahaActions.addMustSitWith(a, b),
    onRemoveMust: (a: string, b: string) => vivahaActions.removeMustSitWith(a, b),
    onPinGuest: (gid: string, tid: string, seatIdx?: number) => vivahaActions.pinGuest(gid, tid, seatIdx),
    onUnpinGuest: (gid: string) => vivahaActions.unpinGuest(gid),
    onToggleClosedTable: (tid: string) => vivahaActions.toggleClosedTable(tid),
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-ivory font-ui text-brown">
      <TopBar
        eventTitle={eventMeta?.name ?? 'Sharma wedding, 18 Dec'}
        panelCollapsed={panelCollapsed}
        onTogglePanel={() => setPanelCollapsed((p) => !p)}
        onAddLateRsvp={() => {
          setRepairSummary(null);
          setLateRsvpOpen(true);
        }}
        onShare={() => setShareOpen(true)}
        onSolve={() => void getRunner().runFullSolve()}
        onOpenHelp={() => setHelpOpen(true)}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <LeftPanel collapsed={panelCollapsed} {...tabProps} />
        <main className="relative min-h-0 flex-1 overflow-hidden">
          <div
            ref={containerRef}
            tabIndex={0}
            aria-label="3D banquet hall canvas"
            className={webglFallback ? 'hidden' : 'relative h-full w-full focus:outline-none'}
          />
          {webglFallback && (
            <SvgTopFallback
              config={hallConfig}
              tables={tables}
              plan={renderPlan}
              guestsById={guestsById}
              overlays={overlays}
              selectedTableId={selectedTableId}
              selectedSeatId={selectedSeatId}
              movedGuestIds={movedGuestIds}
              onSelectTable={(tid) => useVivahaStore.getState().selectTable(tid)}
              onSelectSeat={(sid) => useVivahaStore.getState().selectSeat(sid)}
            />
          )}
          <CanvasOverlays
            hallConfig={hallConfig}
            tables={tables}
            view={view}
            quality={quality}
            overlays={overlays}
            renderPlan={renderPlan}
            guestsById={guestsById}
            selectedTableId={selectedTableId}
            selectedSeatId={selectedSeatId}
            activeTable={activeTable}
            activeSeatTable={activeSeatTable}
            parsedSeat={parsedSeat}
            isWheelchairSeat={isWheelchairSeat}
            topProjection={topProjection}
            telemetry={telemetry}
            hover={hover}
            shareGuestId={shareGuestId}
            hintDismissed={hintDismissed}
            toast={toast}
            canvasWidth={canvasWidth}
            onDismissHint={() => setHintDismissed(true)}
            onDismissToast={() => setToast(null)}
            onAnnounce={setAnnouncement}
            onAnglePreset={(p) => engineRef.current?.triggerAnglePreset(p)}
            onDpadHold={(d) => engineRef.current?.setDpadHold(d)}
            onRecentre={() => engineRef.current?.recentreSeat()}
            onStepSeat={(delta) => engineRef.current?.stepSeat(delta)}
            onBack={() => engineRef.current?.back()}
          />
          {import.meta.env.DEV && Boolean((import.meta.env.VITE_API_URL ?? '').trim()) && (
            <button
              type="button"
              onClick={() => {
                const next = !devMockMode;
                setDevMockMode(next);
                getRunner().setMockMode(next);
                showToast(next ? 'Dev mode: local mock solver active' : 'Dev mode: AWS backend active');
              }}
              className="absolute bottom-[108px] right-4 z-10 rounded-pill border border-line bg-surface px-3 py-1 text-[12px] font-medium text-brown shadow-1 hover:bg-ivory md:bottom-4"
            >
              {devMockMode ? 'API: Mock' : 'API: AWS'}
            </button>
          )}
          <LoadingSplash visible={!splashDone && typeof window !== 'undefined'} progress={splashProgress} />
        </main>
      </div>

      <MobileSheet
        {...tabProps}
        onAddLateRsvp={() => {
          setRepairSummary(null);
          setLateRsvpOpen(true);
        }}
        onShare={() => setShareOpen(true)}
      />
      <LateRsvpDialog
        open={lateRsvpOpen}
        guests={guestsById}
        running={solve.status === 'running'}
        repairResult={repairSummary}
        onClose={() => setLateRsvpOpen(false)}
        onRunRepair={(delta) => void getRunner().runRepair(delta)}
      />
      <HelpDialog open={helpOpen} onClose={() => setHelpOpen(false)} />
      <ShareSeatDialog
        open={shareOpen}
        guests={guestsById}
        selectedSeatId={selectedSeatId}
        assignments={renderPlan?.assignments ?? []}
        origin={typeof window !== 'undefined' ? window.location.origin : ''}
        onClose={() => setShareOpen(false)}
        onCopied={(msg) => showToast(msg)}
      />
      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>
    </div>
  );
}
