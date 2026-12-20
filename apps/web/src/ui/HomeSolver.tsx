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
import { LetterGridHeading } from './motion/LetterGridHeading';

export interface HomeSolverProps {
  plan: Plan;
}

const SOLVER_COLUMNS: readonly DataColumn<SolverRuleRow>[] = [
  { key: 'neverBroken', header: 'Never broken', render: (row) => row.neverBroken },
  { key: 'balanced', header: 'Balanced', render: (row) => row.balanced },
];

/** S5 The solver (ivory): ledger table + stacked priority bars directly on ivory, no cards. */
export function HomeSolver({ plan }: HomeSolverProps): JSX.Element {
  const priorityBars = useMemo(() => buildPriorityWarmthBars(plan), [plan]);

  return (
    <HomeSection id="solver" surface="ivory">
      <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="space-y-4 lg:col-span-5">
          <LetterGridHeading as="h2" text={SOLVER_COPY.headline} className="type-display-2 text-left" />
          <p className="type-body text-ink-2">{SOLVER_COPY.note}</p>
        </div>

        <div className="min-w-0 border-y border-line lg:col-span-7">
          <DataTable
            rows={SOLVER_RULE_ROWS}
            columns={SOLVER_COLUMNS}
            getRowKey={(row) => row.id}
            caption="Hard constraints never broken and soft goals balanced by the solver"
          />
        </div>
      </div>

      {/* Stacked horizontal bar per priority group directly on ivory (no card box) */}
      <div className="mt-14 space-y-5 border-t border-line pt-8">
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

        <div className="divide-y divide-line">
          {priorityBars.map((row) => (
            <div
              key={row.tier}
              className="grid grid-cols-1 items-center gap-2 py-3 sm:grid-cols-[160px_1fr_92px] sm:gap-4"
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
    </HomeSection>
  );
}
