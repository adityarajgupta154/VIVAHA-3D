import { useMemo } from 'react';
import type { Plan } from '@vivaha/shared';
import { HomeSection } from './HomeSection';
import { DataTable, type DataColumn } from './base/DataTable';
import {
  buildPriorityWarmthBars,
  SOLVER_COPY,
  SOLVER_RULE_ROWS,
  type SolverRuleRow,
} from './homeSeatSolverData';

export interface HomeSolverProps {
  plan: Plan;
}

const SOLVER_COLUMNS: readonly DataColumn<SolverRuleRow>[] = [
  { key: 'neverBroken', header: 'Never broken', render: (row) => row.neverBroken },
  { key: 'balanced', header: 'Balanced', render: (row) => row.balanced },
];

export function HomeSolver({ plan }: HomeSolverProps): JSX.Element {
  const priorityBars = useMemo(() => buildPriorityWarmthBars(plan), [plan]);

  return (
    <HomeSection id="solver" surface="surface">
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
        <div className="space-y-4 lg:col-span-6">
          <h2 className="type-display-2 text-left">{SOLVER_COPY.headline}</h2>
        </div>

        <div className="min-w-0 overflow-hidden rounded-md border border-line bg-surface shadow-1 lg:col-span-6">
          <DataTable
            rows={SOLVER_RULE_ROWS}
            columns={SOLVER_COLUMNS}
            getRowKey={(row) => row.id}
            caption="Hard constraints never broken and soft goals balanced by the solver"
          />
        </div>
      </div>

      {/* Stacked horizontal bar per priority group bound to scarcity report (DESIGN 10.7) */}
      <div className="mt-10 space-y-4 rounded-md border border-line bg-ivory p-5 shadow-1 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="type-ui-label text-brown">Warm tables by guest priority</h3>
          <div className="flex items-center gap-4 text-[13px] text-ink-2">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-heat-warm" aria-hidden="true" />
              Warm table
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-line" aria-hidden="true" />
              Other tables
            </span>
          </div>
        </div>

        <div className="space-y-3">
          {priorityBars.map((row) => (
            <div
              key={row.tier}
              className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[150px_1fr_92px] sm:gap-4"
            >
              <span className="type-ui-label text-brown">{row.label}</span>
              <div
                role="img"
                aria-label={`${row.label}: ${row.warm} of ${row.guests} seated at warm tables`}
                className="flex h-3.5 w-full overflow-hidden rounded-full bg-surface"
              >
                <div className="h-full bg-heat-warm" style={{ width: `${row.warmPct}%` }} />
                <div className="h-full bg-line" style={{ width: `${100 - row.warmPct}%` }} />
              </div>
              <span className="type-small text-right text-ink-2 tabular-nums">
                {row.warm} / {row.guests}
              </span>
            </div>
          ))}
        </div>
      </div>

      <p className="type-small mt-5 max-w-[68ch] text-ink-3">{SOLVER_COPY.note}</p>
    </HomeSection>
  );
}
