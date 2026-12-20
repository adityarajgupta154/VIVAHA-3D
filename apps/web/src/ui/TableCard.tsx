import { useState } from 'react';
import type { Category, Guest, HallConfig, Plan, TableDef } from '@vivaha/shared';
import { CloseIcon, WheelchairIcon } from './icons';

export interface TableCardProps {
  table: TableDef;
  hall: HallConfig;
  plan: Plan | null;
  guestsById: Record<string, Guest>;
  onOpenTable: (tableId: string) => void;
  onViewFromSeat: (seatId: string) => void;
  onClose: () => void;
}

const ZONE_DOT_CLASS: Record<Category, string> = {
  family: 'bg-zone-family',
  friends: 'bg-zone-friends',
  relatives: 'bg-zone-relatives',
  vip: 'bg-zone-vip',
};

const CATEGORY_LABEL: Record<Category, string> = {
  family: 'Family',
  friends: 'Friends',
  relatives: 'Relatives',
  vip: 'VIP',
};

export function TableCard({
  table,
  hall,
  plan,
  guestsById,
  onOpenTable,
  onViewFromSeat,
  onClose,
}: TableCardProps): JSX.Element {
  const [expanded, setExpanded] = useState(false);

  const tableAssignments = (plan?.assignments ?? [])
    .filter((a) => a.tableId === table.id)
    .sort((a, b) => a.seatIndex - b.seatIndex);

  const firstSeatId = `${table.id}-S${String(tableAssignments[0]?.seatIndex ?? 0).padStart(2, '0')}`;
  const isWarm = table.warmth >= hall.warmth.warmThreshold;
  const isCold = table.warmth < hall.warmth.coldThreshold;
  const visibleRows = expanded ? tableAssignments : tableAssignments.slice(0, 4);
  const hiddenCount = Math.max(0, tableAssignments.length - visibleRows.length);

  return (
    <section
      aria-label={`Table ${table.id.slice(1)}`}
      className="w-[320px] rounded-md border border-line bg-surface p-5 shadow-2"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-ui text-[28px] font-semibold leading-[36px] tracking-[-0.005em] text-brown">
            Table {table.id.slice(1)}
          </h2>
          <p className="mt-0.5 text-[14px] leading-[22px] text-ink-2">
            Capacity: <span className="tabular-nums">{table.capacity}</span> seats
          </p>
        </div>
        <button
          type="button"
          aria-label="Close table card"
          onClick={onClose}
          className="inline-flex h-9 w-9 items-center justify-center rounded-sm text-ink-2 transition-colors duration-150 hover:bg-ivory hover:text-brown"
        >
          <CloseIcon size={18} />
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {isWarm ? (
          <span className="inline-flex h-6 items-center rounded-xs bg-success-bg px-2 text-[13px] font-semibold text-success tabular-nums">
            Warm {table.warmth.toFixed(2)}
          </span>
        ) : isCold ? (
          <span className="inline-flex h-6 items-center gap-1.5 rounded-xs bg-ivory px-2 text-[13px] font-semibold text-brown tabular-nums">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-heat-cold" />
            Cold {table.warmth.toFixed(2)}
          </span>
        ) : (
          <span className="inline-flex h-6 items-center rounded-xs bg-ivory px-2 text-[13px] font-semibold text-ink-2 tabular-nums">
            Mild {table.warmth.toFixed(2)}
          </span>
        )}

        {table.accessible && (
          <span className="inline-flex h-6 items-center gap-1 rounded-xs bg-ivory px-2 text-[13px] font-semibold text-maroon">
            <WheelchairIcon size={15} />
            Accessible
          </span>
        )}
      </div>

      <div className="mt-4 border-t border-line pt-3">
        {tableAssignments.length === 0 ? (
          <p className="text-[14px] leading-[22px] text-ink-3">No guests assigned yet</p>
        ) : (
          <ul className="space-y-1.5">
            {visibleRows.map((a) => {
              const g = guestsById[a.guestId];
              const cat: Category = g?.category ?? table.zone;
              return (
                <li key={a.guestId} className="flex items-center justify-between gap-2 text-[14px] leading-[22px]">
                  <span className="flex min-w-0 items-center gap-2 text-brown">
                    <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${ZONE_DOT_CLASS[cat]}`} />
                    <span className="truncate">{g?.name ?? a.guestId}</span>
                  </span>
                  <span className="shrink-0 text-[13px] font-medium text-ink-3">
                    {CATEGORY_LABEL[cat]}
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        {hiddenCount > 0 && (
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="mt-2 py-1 text-[14px] font-semibold text-maroon underline-offset-2 hover:text-crimson hover:underline"
          >
            Show {hiddenCount} more
          </button>
        )}
      </div>

      <div className="mt-4 flex items-center gap-2">
        <button
          type="button"
          onClick={() => onOpenTable(table.id)}
          className="h-9 flex-1 rounded-sm bg-maroon px-4 text-[14px] font-semibold text-white transition-colors duration-150 hover:bg-crimson active:bg-maroon-pressed"
        >
          Open table
        </button>
        <button
          type="button"
          onClick={() => onViewFromSeat(firstSeatId)}
          className="h-9 rounded-sm px-3 text-[14px] font-semibold text-maroon transition-colors duration-150 hover:bg-blush-wash"
        >
          View from seat
        </button>
      </div>
    </section>
  );
}
