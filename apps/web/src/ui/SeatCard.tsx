import { viewScore, type Guest, type HallConfig, type Plan, type TableDef, type Tier } from '@vivaha/shared';
import type { ViewBand } from '@vivaha/shared';
import { CloseIcon } from './icons';

export interface SeatCardProps {
  seatId: string;
  table: TableDef;
  seatIndex: number;
  hall: HallConfig;
  plan: Plan | null;
  guestsById: Record<string, Guest>;
  onFlyToSeat: (seatId: string) => void;
  onClose: () => void;
}

const TIER_TEXT: Record<Tier, string> = {
  P0: 'Needs warmth',
  P1: 'Prefers warmth',
  P2: 'Host and VIP',
  P3: 'Asked for warmth',
  P4: 'No preference',
};

const BAND_STYLE: Record<ViewBand, { label: string; className: string }> = {
  Front: { label: 'Front', className: 'bg-success-bg text-success' },
  Side: { label: 'Side', className: 'bg-blush-wash text-maroon' },
  'Over-shoulder': { label: 'Over the shoulder', className: 'bg-warning-bg text-warning' },
  'Back-turned': { label: 'Back turned', className: 'bg-danger-bg text-danger' },
};

export function SeatCard({
  seatId,
  table,
  seatIndex,
  hall,
  plan,
  guestsById,
  onFlyToSeat,
  onClose,
}: SeatCardProps): JSX.Element {
  const assignment = plan?.assignments.find(
    (a) => a.tableId === table.id && a.seatIndex === seatIndex,
  );
  const guest = assignment ? guestsById[assignment.guestId] : undefined;
  const explanation = assignment
    ? plan?.explanations.find((e) => e.guestId === assignment.guestId)
    : undefined;

  const view = viewScore(table, seatIndex, hall, guest?.wheelchair ?? false);
  const bandInfo = BAND_STYLE[view.band];
  const reasons = (explanation?.reasons ?? []).slice(0, 3);

  return (
    <section
      aria-label={`Table ${table.id.slice(1)}, seat ${seatIndex + 1}`}
      className="w-[320px] rounded-md border border-line bg-surface p-5 shadow-2"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[13px] font-medium text-ink-3 tabular-nums">
            Table {table.id.slice(1)}, seat {seatIndex + 1}
          </p>
          <h2 className="mt-0.5 font-ui text-[28px] font-semibold leading-[36px] tracking-[-0.005em] text-brown">
            {guest?.name ?? 'Open seat'}
          </h2>
        </div>
        <button
          type="button"
          aria-label="Close seat card"
          onClick={onClose}
          className="inline-flex h-9 w-9 items-center justify-center rounded-sm text-ink-2 transition-colors duration-150 hover:bg-ivory hover:text-brown"
        >
          <CloseIcon size={18} />
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {explanation && (
          <span className="inline-flex h-6 items-center rounded-xs bg-ivory px-2 text-[13px] font-semibold text-brown">
            {TIER_TEXT[explanation.tier]}
          </span>
        )}
        <span
          className={`inline-flex h-6 items-center rounded-xs px-2 text-[13px] font-semibold tabular-nums ${bandInfo.className}`}
        >
          {bandInfo.label}, {Math.round(view.score)}
        </span>
      </div>

      {reasons.length > 0 && (
        <ul className="mt-3 space-y-1 border-t border-line pt-3 text-[14px] leading-[22px] text-ink-2">
          {reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      )}

      <div className="mt-4">
        <button
          type="button"
          onClick={() => onFlyToSeat(seatId)}
          className="h-10 w-full rounded-sm bg-maroon px-4 text-[14px] font-semibold text-white transition-colors duration-150 hover:bg-crimson active:bg-maroon-pressed"
        >
          View from this seat
        </button>
      </div>
    </section>
  );
}
