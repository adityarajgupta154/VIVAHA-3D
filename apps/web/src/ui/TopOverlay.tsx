import type { Category, Guest, HallConfig, Plan, TableDef } from '@vivaha/shared';
import type { TopViewProjection } from '../engine/topProjection';
import { WheelchairIcon } from './icons';

export interface TopOverlayProps {
  projection: TopViewProjection;
  plan: Plan | null;
  guestsById: Record<string, Guest>;
  showZones: boolean;
  showWinter?: boolean;
  tables?: TableDef[];
  config?: HallConfig;
  selectedTableId: string | null;
  selectedSeatId: string | null;
}

const DISC_ZONE_CLASS: Record<Category, string> = {
  family: 'bg-zone-family text-white',
  friends: 'bg-zone-friends text-white',
  relatives: 'bg-zone-relatives text-white',
  vip: 'bg-zone-vip text-white',
};

export function TopOverlay({
  projection,
  plan,
  guestsById,
  showZones,
  showWinter = false,
  tables = [],
  config,
  selectedTableId,
  selectedSeatId,
}: TopOverlayProps): JSX.Element {
  const tableMap = new Map(tables.map((t) => [t.id, t]));
  const filledSeats = new Set<string>();
  const wcSeats = new Set<string>();

  if (plan) {
    for (const a of plan.assignments) {
      const sid = `${a.tableId}-S${String(a.seatIndex).padStart(2, '0')}`;
      filledSeats.add(sid);
      if (guestsById[a.guestId]?.wheelchair) {
        wcSeats.add(sid);
      }
    }
    for (const exp of plan.explanations) {
      if (exp.reasons.some((r) => r.startsWith('accessible seat '))) {
        const a = plan.assignments.find((x) => x.guestId === exp.guestId);
        if (a) wcSeats.add(`${a.tableId}-S${String(a.seatIndex).padStart(2, '0')}`);
      }
    }
  }

  return (
    <div
      aria-label="Top view floor plan labels"
      className="pointer-events-none absolute inset-0 z-[5] overflow-hidden"
    >
      {/* Stage label pill (PRD 3.5) */}
      <div
        style={{ left: projection.mandap.x, top: projection.mandap.y }}
        className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-brown px-3.5 py-1 text-[13px] font-semibold text-white shadow-1 whitespace-nowrap"
      >
        Mandap (Stage)
      </div>

      {/* Chair dots shown when zoomed >= 1.8 (PRD 6.1, 6.8, 9.6) */}
      {projection.seats.map((seat) => {
        const isSelected = selectedSeatId === seat.seatId;
        const isWc = wcSeats.has(seat.seatId);
        const isFilled = plan ? filledSeats.has(seat.seatId) : false;

        let dotClass = 'bg-surface/90 border border-line-strong';
        if (isWc) {
          dotClass = 'bg-maroon border border-white';
        } else if (plan) {
          dotClass = isFilled
            ? 'bg-brown border border-white'
            : 'bg-ivory/80 border border-line-strong';
        }
        if (isSelected) dotClass += ' ring-2 ring-gold';

        return (
          <span
            key={seat.seatId}
            data-seat-dot={seat.seatId}
            style={{ left: seat.x, top: seat.y }}
            className={`absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${dotClass}`}
          />
        );
      })}

      {/* 40 table discs: 26 px, 1.5 px white ring, weight-700 label T01..T40 (DESIGN 3.4, 14.4) */}
      {projection.tables.map((tbl) => {
        const isSelected = selectedTableId === tbl.id;
        const coloured = Boolean(plan && showZones);
        const discStyle = coloured
          ? `${DISC_ZONE_CLASS[tbl.zone]} border-[1.5px] border-white`
          : 'bg-surface/95 text-brown border-[1.5px] border-line-strong';

        return (
          <div
            key={tbl.id}
            data-table-disc={tbl.id}
            style={{ left: tbl.x, top: tbl.y }}
            className="absolute -translate-x-1/2 -translate-y-1/2"
          >
            <div
              className={`flex h-[26px] w-[26px] items-center justify-center rounded-full text-[10px] font-bold leading-none shadow-1 tabular-nums ${discStyle} ${
                isSelected ? 'ring-2 ring-gold' : ''
              }`}
            >
              {tbl.id}
            </div>
            {tbl.accessible && (
              <span
                aria-label={`${tbl.id} wheelchair access`}
                data-wheelchair-icon={tbl.id}
                className="absolute -bottom-1 -right-1.5 flex h-4 w-4 items-center justify-center rounded-full border border-line bg-surface text-maroon shadow-1"
              >
                <WheelchairIcon size={10} />
              </span>
            )}
            {showWinter && config && (() => {
              const tDef = tableMap.get(tbl.id);
              if (!tDef) return null;
              const isWarm = tDef.warmth >= config.warmth.warmThreshold;
              const isCold = tDef.warmth < config.warmth.coldThreshold;
              const tag = isWarm ? ' Warm' : isCold ? ' Cold' : '';
              return (
                <span className="mt-0.5 block whitespace-nowrap rounded-full border border-line bg-surface/90 px-1.5 py-0.5 text-center text-[11px] font-semibold leading-none text-brown shadow-1 tabular-nums">
                  {tDef.warmth.toFixed(2)}{tag}
                </span>
              );
            })()}
          </div>
        );
      })}
    </div>
  );
}
