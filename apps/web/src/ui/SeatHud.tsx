import { useEffect } from 'react';
import { eyePos, viewScore, type Category, type Guest, type HallConfig, type Plan, type TableDef } from '@vivaha/shared';
import type { AngleExplorerName, KeyLookInput } from '../camera/lookController';
import type { SeatTelemetry } from '../engine/types';
import { Minimap } from './Minimap';
import { ChevronIcon, CloseIcon, CompassIcon } from './icons';
import { BAND_BADGE_INFO, computeBearingLine } from './seatTelemetry';

export interface SeatHudProps {
  config: HallConfig;
  tables: TableDef[];
  table: TableDef;
  seatIndex: number;
  seatId: string;
  plan: Plan | null;
  guestsById: Record<string, Guest>;
  telemetry: SeatTelemetry | null;
  showCone: boolean;
  showHint: boolean;
  canvasWidth?: number;
  onDismissHint: () => void;
  onAnglePreset: (preset: AngleExplorerName) => void;
  onDpadHold: (dir: KeyLookInput | null) => void;
  onRecentre: () => void;
  onStepSeat: (delta: 1 | -1) => void;
  onBack: () => void;
  embedded?: boolean;
}

const ZONE_DOT: Record<Category, string> = {
  family: 'bg-zone-family',
  friends: 'bg-zone-friends',
  relatives: 'bg-zone-relatives',
  vip: 'bg-zone-vip',
};

const ANGLE_BUTTONS: readonly { id: AngleExplorerName; label: string }[] = [
  { id: 'mandap', label: 'Mandap' },
  { id: 'left', label: 'Left' },
  { id: 'right', label: 'Right' },
  { id: 'up', label: 'Up' },
  { id: 'down', label: 'Down' },
  { id: 'table', label: 'Table' },
  { id: 'behind', label: 'Behind' },
];

export function SeatHud({
  config,
  tables,
  table,
  seatIndex,
  seatId,
  plan,
  guestsById,
  telemetry,
  showCone,
  showHint,
  canvasWidth = 1280,
  onDismissHint,
  onAnglePreset,
  onDpadHold,
  onRecentre,
  onStepSeat,
  onBack,
  embedded = false,
}: SeatHudProps): JSX.Element {
  useEffect(() => {
    if (!showHint || typeof window === 'undefined') return;
    const timer = window.setTimeout(onDismissHint, 6000);
    return () => window.clearTimeout(timer);
  }, [showHint, onDismissHint]);

  const assignment = plan?.assignments.find(
    (a) => a.tableId === table.id && a.seatIndex === seatIndex,
  );
  const guest = assignment ? guestsById[assignment.guestId] : undefined;
  const wheelchair = guest?.wheelchair ?? false;

  const eye = eyePos(table, seatIndex, config, wheelchair);
  const view = viewScore(table, seatIndex, config, wheelchair);
  const bandInfo = BAND_BADGE_INFO[view.band];
  const bearing = computeBearingLine(eye, config.mandapFocal);
  const isBackTurned = view.band === 'Back-turned';
  // P4 item 1: keep seat chip + bearing in a clean second row under ViewPills below 1100 px canvas width.
  const narrowCanvas = !embedded && canvasWidth < 1100;

  return (
    <div
      className={`pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-3 sm:p-4 ${
        embedded ? 'pb-3 md:pb-4' : 'pb-[164px] md:pb-[64px]'
      }`}
    >
      {/* Top row: seat chip + bearing centred; hint auto-dismisses below chip row (DESIGN 8.7, 13) */}
      <div className={`flex flex-col items-center gap-1.5 ${embedded ? 'pt-0' : narrowCanvas ? 'pt-[64px]' : 'pt-0'}`}>
        <div className="pointer-events-auto flex min-h-[40px] max-w-full items-center gap-2 rounded-full border border-line bg-surface/90 px-4 py-1.5 shadow-1 backdrop-blur-[10px]">
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${ZONE_DOT[table.zone]}`} aria-hidden="true" />
          <span className="truncate text-[14px] font-semibold text-brown tabular-nums">
            Table {table.id.slice(1)}, seat {seatIndex + 1}
            {guest ? `, ${guest.name}` : ''}
          </span>
        </div>

        <p className="pointer-events-auto max-w-full truncate rounded-full border border-line bg-surface/90 px-3 py-1 text-[13px] font-medium text-ink-2 shadow-1 tabular-nums backdrop-blur-[10px]">
          {bearing}
        </p>

        {embedded && (
          <div className="pointer-events-auto sm:hidden">
            <span
              aria-label={`View quality ${bandInfo.label}, score ${Math.round(view.score)}`}
              className={`inline-flex min-h-[30px] items-center rounded-full border border-line px-3 py-0.5 text-[13px] font-semibold shadow-1 tabular-nums ${bandInfo.className}`}
            >
              {bandInfo.label}, {Math.round(view.score)}
            </span>
          </div>
        )}

        {isBackTurned && (
          <p className="pointer-events-auto rounded-sm border border-line bg-warning-bg px-3 py-1 text-center text-[13px] font-medium text-warning shadow-1">
            This seat faces away from the mandap. Guests can turn their chair
          </p>
        )}

        {showHint && (
          <div className="pointer-events-auto flex max-w-full items-center gap-2 rounded-sm border border-line bg-surface/95 px-3 py-1.5 text-[13px] text-ink-2 shadow-1">
            <span>Drag to look around. Press R to face the mandap</span>
            <button
              type="button"
              aria-label="Dismiss look hint"
              onClick={onDismissHint}
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-xs text-ink-2 hover:bg-ivory hover:text-brown"
            >
              <CloseIcon size={14} />
            </button>
          </div>
        )}
      </div>

      {/* Embedded view badge stays top-right on desktop inside HomeSeatView (workspace badge lives under Quality) */}
      {embedded && (
        <div className="pointer-events-auto absolute right-4 top-4 z-10 hidden sm:block">
          <span
            aria-label={`View quality ${bandInfo.label}, score ${Math.round(view.score)}`}
            className={`inline-flex min-h-[32px] items-center rounded-full border border-line px-3 py-1 text-[13px] font-semibold shadow-1 tabular-nums ${bandInfo.className}`}
          >
            {bandInfo.label}, {Math.round(view.score)}
          </span>
        </div>
      )}

      {/* Bottom bar: Minimap (left), D-pad + Angle pills (centre), Seat switcher + Ghost Back (right) */}
      <div className="flex flex-col items-center gap-2.5 md:flex-row md:items-end md:justify-between md:gap-3">
        <div className="hidden self-start sm:block md:self-end">
          <Minimap
            config={config}
            tables={tables}
            seatId={seatId}
            telemetry={telemetry}
            wheelchair={wheelchair}
            showCone={showCone}
          />
        </div>

        <div className="pointer-events-auto flex w-full max-w-xl flex-col items-center gap-2 md:w-auto">
          {/* DESIGN 8.7: four 44px round buttons around a 36px centre button with per-button surface/90 backdrop (no large card) */}
          <div role="group" aria-label="Look direction pad" className="grid w-fit grid-cols-3 place-items-center gap-1.5">
            <span />
            <DpadButton label="Look up" dir={{ up: true }} onHold={onDpadHold}>
              <ChevronIcon dir="up" size={18} />
            </DpadButton>
            <span />
            <DpadButton label="Turn left" dir={{ left: true }} onHold={onDpadHold}>
              <ChevronIcon dir="left" size={18} />
            </DpadButton>
            <button
              type="button"
              aria-label="Face the mandap"
              title="Face the mandap (R)"
              onClick={onRecentre}
              className="flex h-[36px] w-[36px] items-center justify-center rounded-full border border-line bg-surface/90 text-brown shadow-1 backdrop-blur-[10px] transition-colors duration-150 hover:bg-maroon hover:text-white"
            >
              <CompassIcon size={16} />
            </button>
            <DpadButton label="Turn right" dir={{ right: true }} onHold={onDpadHold}>
              <ChevronIcon dir="right" size={18} />
            </DpadButton>
            <span />
            <DpadButton label="Look down" dir={{ down: true }} onHold={onDpadHold}>
              <ChevronIcon dir="down" size={18} />
            </DpadButton>
            <span />
          </div>

          {/* 7 angle explorer pills (PRD 6.5, no Panorama) */}
          <div
            role="group"
            aria-label="Quick view angles"
            className="flex max-w-[calc(100vw-24px)] items-center gap-1 overflow-x-auto rounded-full border border-line bg-surface/90 px-2 py-1 shadow-1 backdrop-blur-[10px]"
          >
            {ANGLE_BUTTONS.map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => onAnglePreset(btn.id)}
                className="min-h-[44px] shrink-0 whitespace-nowrap rounded-full px-3 text-[13px] font-medium text-brown transition-colors duration-150 hover:bg-ivory active:bg-maroon active:text-white md:min-h-[34px]"
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        {/* DESIGN 8.7: two 40px round switcher buttons + Ghost Back button */}
        <div className="pointer-events-auto flex shrink-0 items-center gap-2 self-end">
          <button
            type="button"
            aria-label="Previous seat"
            title="Previous seat (Q)"
            onClick={() => onStepSeat(-1)}
            className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full border border-line bg-surface/90 text-brown shadow-1 backdrop-blur-[10px] transition-colors duration-150 hover:bg-ivory"
          >
            <ChevronIcon dir="left" size={18} />
          </button>
          <button
            type="button"
            aria-label="Next seat"
            title="Next seat (E)"
            onClick={() => onStepSeat(1)}
            className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full border border-line bg-surface/90 text-brown shadow-1 backdrop-blur-[10px] transition-colors duration-150 hover:bg-ivory"
          >
            <ChevronIcon dir="right" size={18} />
          </button>
          <button
            type="button"
            onClick={onBack}
            className="min-h-[40px] shrink-0 whitespace-nowrap rounded-sm border border-line bg-surface/90 px-4 text-[14px] font-semibold text-brown shadow-1 backdrop-blur-[10px] transition-colors duration-150 hover:bg-ivory"
          >
            Back
          </button>
        </div>
      </div>
    </div>
  );
}

function DpadButton({
  label,
  dir,
  onHold,
  children,
}: {
  label: string;
  dir: KeyLookInput;
  onHold: (dir: KeyLookInput | null) => void;
  children: JSX.Element;
}): JSX.Element {
  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={() => onHold(dir)}
      onPointerUp={() => onHold(null)}
      onPointerLeave={() => onHold(null)}
      onPointerCancel={() => onHold(null)}
      className="flex h-[44px] w-[44px] touch-none select-none items-center justify-center rounded-full border border-line bg-surface/90 text-brown shadow-1 backdrop-blur-[10px] transition-colors duration-150 hover:bg-ivory active:bg-maroon active:text-white"
    >
      {children}
    </button>
  );
}
