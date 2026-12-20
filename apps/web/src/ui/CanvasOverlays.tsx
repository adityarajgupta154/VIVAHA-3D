import { viewScore, type Guest, type HallConfig, type Plan, type TableDef } from '@vivaha/shared';
import type { AngleExplorerName, KeyLookInput } from '../camera/lookController';
import type { ToastNotice } from '../api/solveRunner';
import type { QualityPresetName } from '../engine/quality';
import type { TopViewProjection } from '../engine/topProjection';
import type { EngineOverlays, EngineView, HoverTooltipData, SeatTelemetry } from '../engine/types';
import { vivahaActions } from '../state/actions';
import { LegendCard } from './LegendCard';
import { Minimap } from './Minimap';
import { OverlayBar } from './OverlayBar';
import { SeatCard } from './SeatCard';
import { SeatHud } from './SeatHud';
import { TableCard } from './TableCard';
import { TopOverlay } from './TopOverlay';
import { ViewPills } from './ViewPills';
import { SkeletonBlock, Toast } from './base/Feedback';
import { BAND_BADGE_INFO } from './seatTelemetry';

const PRESETS: readonly QualityPresetName[] = ['high', 'medium', 'low'];
const PRESET_LABEL: Record<QualityPresetName, string> = { high: 'High', medium: 'Medium', low: 'Low' };

export interface CanvasOverlaysProps {
  hallConfig: HallConfig;
  tables: TableDef[];
  view: EngineView;
  quality: QualityPresetName;
  overlays: EngineOverlays;
  renderPlan: Plan | null;
  guestsById: Record<string, Guest>;
  selectedTableId: string | null;
  selectedSeatId: string | null;
  activeTable?: TableDef;
  activeSeatTable?: TableDef;
  parsedSeat: { tableId: string; seatIndex: number } | null;
  isWheelchairSeat: boolean;
  topProjection: TopViewProjection | null;
  telemetry: SeatTelemetry | null;
  hover: HoverTooltipData | null;
  shareGuestId: string | null;
  hintDismissed: boolean;
  toast: ToastNotice | null;
  canvasWidth?: number;
  onDismissHint: () => void;
  onDismissToast: () => void;
  onAnnounce: (msg: string) => void;
  onAnglePreset: (p: AngleExplorerName) => void;
  onDpadHold: (d: KeyLookInput | null) => void;
  onRecentre: () => void;
  onStepSeat: (delta: 1 | -1) => void;
  onBack: () => void;
}

export function CanvasOverlays(props: CanvasOverlaysProps): JSX.Element {
  const {
    hallConfig,
    tables,
    view,
    quality,
    overlays,
    renderPlan,
    guestsById,
    selectedTableId,
    selectedSeatId,
    activeTable,
    activeSeatTable,
    parsedSeat,
    isWheelchairSeat,
    topProjection,
    telemetry,
    hover,
    shareGuestId,
    hintDismissed,
    toast,
  } = props;

  return (
    <>
      <ViewPills
        view={view}
        hasSeatSelection={Boolean(selectedSeatId)}
        onSelectView={(next) => vivahaActions.selectView(next)}
      />

      <div className="absolute right-4 top-16 z-10 flex flex-col items-end gap-2 lg:top-4">
        <div
          role="group"
          aria-label="Quality preset"
          className="flex items-center gap-1 rounded-sm border border-line bg-surface px-2 py-1 shadow-1"
        >
          <span className="hidden px-2 text-[13px] font-medium text-ink-2 sm:inline">Quality</span>
          {PRESETS.map((preset) => {
            const active = preset === quality;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => vivahaActions.setQuality(preset)}
                aria-pressed={active}
                className={`h-9 rounded-xs px-3 text-[14px] font-semibold transition-colors duration-150 ${
                  active ? 'border-b-2 border-gold bg-brown text-white' : 'text-brown hover:bg-ivory'
                }`}
              >
                {PRESET_LABEL[preset]}
              </button>
            );
          })}
        </div>

        {view === 'seat' && activeSeatTable && parsedSeat && (() => {
          const scoreInfo = viewScore(activeSeatTable, parsedSeat.seatIndex, hallConfig, isWheelchairSeat);
          const badge = BAND_BADGE_INFO[scoreInfo.band];
          return (
            <span
              aria-label={`View quality ${badge.label}, score ${Math.round(scoreInfo.score)}`}
              className={`inline-flex min-h-[32px] items-center rounded-full border border-line px-3 py-1 text-[13px] font-semibold shadow-1 tabular-nums ${badge.className}`}
            >
              {badge.label}, {Math.round(scoreInfo.score)}
            </span>
          );
        })()}
      </div>

      {shareGuestId && !renderPlan && (
        <div
          role="status"
          aria-label="Loading guest seat view"
          className="absolute left-1/2 top-20 z-20 w-[300px] -translate-x-1/2 space-y-2 rounded-md border border-line bg-surface p-5 shadow-2"
        >
          <SkeletonBlock className="h-3 w-28" />
          <SkeletonBlock className="h-6 w-48" />
          <SkeletonBlock className="h-4 w-40" />
        </div>
      )}

      {view === 'top' && topProjection && (
        <TopOverlay
          projection={topProjection}
          plan={renderPlan}
          guestsById={guestsById}
          showZones={overlays.zones}
          showWinter={overlays.winter}
          tables={tables}
          config={hallConfig}
          selectedTableId={selectedTableId}
          selectedSeatId={selectedSeatId}
        />
      )}

      {view === 'seat' && selectedSeatId && activeSeatTable && parsedSeat ? (
        <SeatHud
          config={hallConfig}
          tables={tables}
          table={activeSeatTable}
          seatIndex={parsedSeat.seatIndex}
          seatId={selectedSeatId}
          plan={renderPlan}
          guestsById={guestsById}
          telemetry={telemetry}
          showCone={overlays.cone}
          showHint={!hintDismissed}
          canvasWidth={props.canvasWidth}
          onDismissHint={props.onDismissHint}
          onAnglePreset={props.onAnglePreset}
          onDpadHold={props.onDpadHold}
          onRecentre={props.onRecentre}
          onStepSeat={props.onStepSeat}
          onBack={props.onBack}
        />
      ) : (
        <div className="absolute right-4 top-28 z-10 flex flex-col items-end gap-3 xl:flex-row xl:items-start lg:top-16">
          {selectedSeatId && activeSeatTable && parsedSeat ? (
            <SeatCard
              seatId={selectedSeatId}
              table={activeSeatTable}
              seatIndex={parsedSeat.seatIndex}
              hall={hallConfig}
              plan={renderPlan}
              guestsById={guestsById}
              onFlyToSeat={(sid) => vivahaActions.openSeat(sid, isWheelchairSeat)}
              onClose={() => vivahaActions.selectSeat(null)}
            />
          ) : activeTable ? (
            <TableCard
              table={activeTable}
              hall={hallConfig}
              plan={renderPlan}
              guestsById={guestsById}
              onOpenTable={(tid) => vivahaActions.focusTable(tid)}
              onViewFromSeat={(sid) => vivahaActions.openSeat(sid)}
              onClose={() => vivahaActions.selectTable(null)}
            />
          ) : null}

          {view === 'top' && (
            <div className={activeTable || selectedSeatId ? 'hidden md:block' : 'block'}>
              <LegendCard
                tables={tables}
                config={hallConfig}
                plan={renderPlan}
                guestCount={Object.keys(guestsById).length}
              />
            </div>
          )}
        </div>
      )}

      {view === 'top' && selectedSeatId && (
        <div className="pointer-events-none absolute bottom-[108px] left-4 z-10 md:bottom-4">
          <Minimap
            config={hallConfig}
            tables={tables}
            seatId={selectedSeatId}
            telemetry={null}
            wheelchair={isWheelchairSeat}
            showCone={overlays.cone}
          />
        </div>
      )}

      <OverlayBar
        view={view}
        overlays={overlays}
        onToggle={(key) => {
          const nextVal = !overlays[key];
          vivahaActions.setOverlay({ [key]: nextVal });
          props.onAnnounce(`${key} overlay ${nextVal ? 'on' : 'off'}`);
        }}
      />

      {toast && (
        <div className="absolute bottom-[108px] left-1/2 z-30 -translate-x-1/2 md:bottom-16">
          <Toast
            title={toast.message}
            tone={toast.tone}
            actionLabel={toast.actionLabel}
            onAction={toast.onAction}
            onClose={props.onDismissToast}
          />
        </div>
      )}

      {hover && view !== 'seat' && (
        <div
          role="tooltip"
          style={{ left: hover.x + 12, top: hover.y + 12 }}
          className="pointer-events-none fixed z-20 rounded-xs bg-brown px-2 py-1.5 text-[13px] font-medium text-white shadow-1 tabular-nums"
        >
          {hover.seatIndex !== undefined
            ? `Table ${hover.tableId.slice(1)}, seat ${hover.seatIndex + 1}`
            : `Table ${hover.tableId.slice(1)}`}
        </div>
      )}
    </>
  );
}
