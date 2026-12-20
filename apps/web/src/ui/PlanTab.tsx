import type { Guest, Plan, TableDef } from '@vivaha/shared';
import type { SolveUiState } from '../state/store';
import { SolvePanel } from './SolvePanel';
import { ZoneChip } from './base/ChipAndBadge';
import { EmptyState, InfeasibleBanner } from './base/Feedback';

export interface PlanTabProps {
  guests: Record<string, Guest>;
  tables: TableDef[];
  plan: Plan | null;
  solve?: SolveUiState;
  elapsedMs?: number;
  confirmedCount: number;
  onSolve?: () => void;
  onCancelSolve?: () => void;
  onSwitchToTop?: () => void;
  onFocusTable: (tableId: string) => void;
  onOpenSeat: (seatId: string, wheelchair: boolean) => void;
}

const TIER_ROWS: ReadonlyArray<{ key: 'P0' | 'P1' | 'P2' | 'P3'; label: string }> = [
  { key: 'P0', label: 'P0 Needs warmth' },
  { key: 'P1', label: 'P1 Prefers warmth' },
  { key: 'P2', label: 'P2 Hosts and VIP' },
  { key: 'P3', label: 'P3 Asked for warmth' },
];

export function PlanTab({
  guests,
  tables,
  plan,
  solve,
  elapsedMs = 0,
  confirmedCount,
  onSolve,
  onCancelSolve,
  onSwitchToTop,
  onFocusTable,
  onOpenSeat,
}: PlanTabProps): JSX.Element {
  const solverBox =
    solve && onSolve && onCancelSolve ? (
      <SolvePanel
        solve={solve}
        plan={plan}
        confirmedCount={confirmedCount}
        elapsedMs={elapsedMs}
        onSolve={onSolve}
        onCancel={onCancelSolve}
        onSwitchToTop={onSwitchToTop}
      />
    ) : null;

  if (!plan) {
    return (
      <div className="space-y-3">
        {solverBox}
        <EmptyState
          message={`No seating plan yet. Press Solve seating to place ${confirmedCount} confirmed guests.`}
        />
      </div>
    );
  }

  if (plan.status === 'INFEASIBLE') {
    return (
      <div className="space-y-3">
        {solverBox}
        <InfeasibleBanner reasons={plan.infeasibleReasons ?? ['No feasible plan found']} />
      </div>
    );
  }

  const byTable = new Map<string, Array<{ guestId: string; seatIndex: number }>>();
  for (const a of plan.assignments) {
    const list = byTable.get(a.tableId) ?? [];
    list.push({ guestId: a.guestId, seatIndex: a.seatIndex });
    byTable.set(a.tableId, list);
  }

  return (
    <div className="space-y-4 text-[14px] text-brown">
      {solverBox}
      <section className="rounded-sm border border-line bg-ivory/60 p-3">
        <div className="flex items-baseline justify-between">
          <h3 className="font-semibold">Score breakdown</h3>
          <span className="font-semibold text-maroon tabular-nums">
            Total {Math.round(plan.score.total)}
          </span>
        </div>
        <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[13px] text-ink-2">
          {Object.entries(plan.score.breakdown).map(([term, val]) => (
            <div key={term} className="flex justify-between">
              <dt className="capitalize">{term}</dt>
              <dd className="font-medium text-brown tabular-nums">{Math.round(val)}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="rounded-sm border border-line bg-ivory/60 p-3">
        <div className="flex justify-between text-[13px] font-semibold">
          <span>Warm seats: {plan.scarcity.warmSeats}</span>
          <span>Warm demand: {plan.scarcity.warmDemand}</span>
        </div>
        <div className="mt-2 space-y-1 text-[13px] text-ink-2">
          {TIER_ROWS.map((row) => {
            const stat = plan.scarcity.byTier[row.key];
            return (
              <div key={row.key} className="flex justify-between tabular-nums">
                <span>{row.label}</span>
                <span className="font-medium text-brown">
                  {stat.warm} / {stat.guests} warm
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {plan.violations.length > 0 && (
        <section className="space-y-1.5">
          <h3 className="font-semibold text-danger">Warnings ({plan.violations.length})</h3>
          {plan.violations.map((v, idx) => (
            <button
              key={`${v.code}-${idx}`}
              type="button"
              onClick={() => {
                const tid =
                  v.tableId ??
                  plan.assignments.find((a) => v.guestIds.includes(a.guestId))?.tableId;
                if (tid) onFocusTable(tid);
              }}
              className="block w-full rounded-sm border border-danger/30 bg-danger-bg px-3 py-2 text-left text-[13px] font-medium text-danger hover:bg-ivory"
            >
              {v.message}
            </button>
          ))}
        </section>
      )}

      <section className="space-y-2">
        <h3 className="font-semibold">Tables ({tables.length})</h3>
        {tables.map((t) => {
          const seats = (byTable.get(t.id) ?? []).slice().sort((a, b) => a.seatIndex - b.seatIndex);
          return (
            <div key={t.id} className="rounded-sm border border-line bg-white p-2.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onFocusTable(t.id)}
                  className="font-semibold text-maroon hover:underline tabular-nums"
                >
                  Table {t.id.slice(1)}
                </button>
                <div className="flex items-center gap-2">
                  <ZoneChip zone={t.zone} label={t.zone} />
                  <span className="text-[13px] text-ink-3 tabular-nums">
                    {seats.length} / {t.capacity}
                  </span>
                </div>
              </div>
              {seats.length > 0 && (
                <ul className="mt-1.5 flex flex-wrap gap-1">
                  {seats.map((s) => {
                    const g = guests[s.guestId];
                    const seatId = `${t.id}-S${String(s.seatIndex).padStart(2, '0')}`;
                    return (
                      <li key={seatId}>
                        <button
                          type="button"
                          onClick={() => onOpenSeat(seatId, g?.wheelchair ?? false)}
                          className="rounded-xs bg-ivory px-1.5 py-0.5 text-[12px] text-brown hover:bg-blush-wash tabular-nums"
                        >
                          S{s.seatIndex + 1} {g?.name ?? s.guestId}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
}
