import {
  eyePos,
  warmth,
  type Category,
  type Guest,
  type HallConfig,
  type Plan,
  type TableDef,
} from '@vivaha/shared';
import type { EngineOverlays } from '../engine/types';

export interface SvgTopFallbackProps {
  config: HallConfig;
  tables: TableDef[];
  plan: Plan | null;
  guestsById: Record<string, Guest>;
  overlays: EngineOverlays;
  selectedTableId: string | null;
  selectedSeatId: string | null;
  movedGuestIds: string[];
  onSelectTable: (tableId: string) => void;
  onSelectSeat: (seatId: string) => void;
}

const ZONE_FILL: Record<Category, string> = {
  family: 'fill-zone-family',
  friends: 'fill-zone-friends',
  relatives: 'fill-zone-relatives',
  vip: 'fill-zone-vip',
};

/** 2D SVG Top view fallback when WebGL2 is unavailable or context lost (PRD 6.9, 9.9). */
export function SvgTopFallback({
  config,
  tables,
  plan,
  overlays,
  selectedTableId,
  selectedSeatId,
  movedGuestIds,
  onSelectTable,
  onSelectSeat,
}: SvgTopFallbackProps): JSX.Element {
  const hw = config.hall.width;
  const hd = config.hall.depth;
  const toX = (x: number) => x + hw * 0.5;
  const toY = (z: number) => z + hd * 0.5;

  const conflictTables = new Set<string>();
  if (plan && overlays.conflicts) {
    for (const v of plan.violations) {
      if (v.tableId) conflictTables.add(v.tableId);
    }
  }
  const movedSet = new Set(movedGuestIds);
  const movedSeatKeys = new Set(
    (plan?.assignments ?? [])
      .filter((a) => movedSet.has(a.guestId))
      .map((a) => `${a.tableId}-S${String(a.seatIndex).padStart(2, '0')}`),
  );
  const filledSeats = new Set(
    (plan?.assignments ?? []).map((a) => `${a.tableId}-S${String(a.seatIndex).padStart(2, '0')}`),
  );

  return (
    <div
      role="region"
      aria-label="2D floor plan fallback"
      className="flex h-full w-full items-center justify-center bg-canvas-bg p-4 pt-16 pb-[108px] md:pb-14"
    >
      <svg
        viewBox={`0 0 ${hw} ${hd}`}
        className="max-h-full w-full max-w-[960px] rounded-md border border-line bg-ivory shadow-1"
      >
        {/* Stage & Mandap */}
        <rect
          x={toX(-config.stage.width * 0.5)}
          y={toY(config.stage.frontZ - config.stage.depth)}
          width={config.stage.width}
          height={config.stage.depth}
          rx={0.4}
          className="fill-surface stroke-gold"
          strokeWidth={0.22}
        />
        <text
          x={toX(0)}
          y={toY(config.stage.frontZ - config.stage.depth * 0.5) + 0.35}
          textAnchor="middle"
          className="fill-brown font-ui text-[1.1px] font-semibold"
        >
          Mandap (Stage)
        </text>

        {/* Red carpet */}
        <rect
          x={toX(-config.carpet.width * 0.5)}
          y={toY(config.carpet.fromZ)}
          width={config.carpet.width}
          height={config.carpet.toZ - config.carpet.fromZ}
          className="fill-crimson/75"
        />

        {tables.map((tbl) => {
          const cx = toX(tbl.x);
          const cy = toY(tbl.z);
          const selected = selectedTableId === tbl.id;
          const hasConflict = conflictTables.has(tbl.id);
          const wScore = warmth({ x: tbl.x, z: tbl.z }, config);
          const showHeat = overlays.winter;
          const discClass =
            plan && overlays.zones ? ZONE_FILL[tbl.zone] : 'fill-surface';

          return (
            <g key={tbl.id}>
              {showHeat && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={1.75}
                  className={
                    wScore >= config.warmth.warmThreshold
                      ? 'fill-heat-warm/30'
                      : wScore < config.warmth.coldThreshold
                        ? 'fill-heat-cold/30'
                        : 'fill-ivory/10'
                  }
                />
              )}
              {hasConflict && (
                <circle cx={cx} cy={cy} r={1.4} fill="none" className="stroke-danger" strokeWidth={0.2} />
              )}
              {selected && (
                <circle cx={cx} cy={cy} r={1.25} fill="none" className="stroke-gold" strokeWidth={0.22} />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={0.95}
                tabIndex={0}
                role="button"
                aria-label={`Select ${tbl.id}${tbl.accessible ? ', accessible' : ''}`}
                onClick={() => onSelectTable(tbl.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectTable(tbl.id);
                  }
                }}
                className={`cursor-pointer stroke-white ${discClass}`}
                strokeWidth={0.14}
              />
              <text
                x={cx}
                y={cy + 0.25}
                textAnchor="middle"
                className={`pointer-events-none font-ui text-[0.7px] font-bold ${
                  plan && overlays.zones ? 'fill-white' : 'fill-brown'
                }`}
              >
                {tbl.id}
              </text>

              {selected &&
                Array.from({ length: tbl.capacity }, (_, i) => {
                  const sid = `${tbl.id}-S${String(i).padStart(2, '0')}`;
                  const pt = eyePos(tbl, i, config, false);
                  const sx = toX(pt.x);
                  const sy = toY(pt.z);
                  const isSel = selectedSeatId === sid;
                  const isMoved = overlays.moved && movedSeatKeys.has(sid);
                  const isFilled = filledSeats.has(sid);
                  return (
                    <circle
                      key={sid}
                      cx={sx}
                      cy={sy}
                      r={0.24}
                      role="button"
                      tabIndex={0}
                      aria-label={`Select ${tbl.id} seat ${i + 1}`}
                      onClick={() => onSelectSeat(sid)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectSeat(sid);
                        }
                      }}
                      style={isMoved ? { fill: 'var(--moved-glow)' } : undefined}
                      className={`cursor-pointer ${
                        isSel
                          ? 'fill-maroon stroke-gold'
                          : isFilled
                            ? 'fill-brown stroke-white'
                            : 'fill-ivory stroke-line-strong'
                      }`}
                      strokeWidth={0.08}
                    />
                  );
                })}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
