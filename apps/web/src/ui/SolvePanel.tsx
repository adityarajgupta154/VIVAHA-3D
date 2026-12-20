import type { Plan } from '@vivaha/shared';
import type { SolveUiState } from '../state/store';
import { SolveStepper } from './SolveStepper';
import { Button } from './base/Button';
import { ErrorNotice, InfeasibleBanner } from './base/Feedback';

export interface SolvePanelProps {
  solve: SolveUiState;
  plan: Plan | null;
  confirmedCount: number;
  elapsedMs: number;
  onSolve: () => void;
  onCancel: () => void;
  onSwitchToTop?: () => void;
}

export function SolvePanel({
  solve,
  plan,
  confirmedCount,
  elapsedMs,
  onSolve,
  onCancel,
  onSwitchToTop,
}: SolvePanelProps): JSX.Element {
  const isRunning = solve.status === 'running';
  const elapsedSec = (elapsedMs / 1000).toFixed(1);

  return (
    <section
      aria-label="Seating solver"
      className="space-y-3 rounded-md border border-line bg-surface p-3.5 shadow-1"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="font-ui text-[14px] font-semibold text-brown">Seating plan</h3>
          <p className="text-[13px] text-ink-3 tabular-nums">
            {isRunning
              ? `Solving for ${confirmedCount} guests (${elapsedSec} s)`
              : elapsedMs > 0
                ? `Completed in ${elapsedSec} s`
                : `${confirmedCount} confirmed guests`}
          </p>
        </div>

        {isRunning ? (
          <Button variant="secondary" size="compact" onClick={onCancel}>
            Cancel
          </Button>
        ) : (
          <Button variant="primary" size="compact" onClick={onSolve} disabled={confirmedCount === 0}>
            Solve seating
          </Button>
        )}
      </div>

      <SolveStepper status={solve.status} stage={solve.stage} progress={solve.progress} />

      {solve.status === 'succeeded' && plan && (
        <div className="flex items-center justify-between gap-2 rounded-sm bg-success-bg px-3 py-2 text-[13px] font-medium text-success tabular-nums">
          <span>
            {plan.stats.assigned} seated, {plan.violations.length} conflicts
          </span>
          {onSwitchToTop && (
            <button
              type="button"
              onClick={onSwitchToTop}
              className="font-semibold text-maroon hover:underline"
            >
              Show Top view
            </button>
          )}
        </div>
      )}

      {solve.status === 'infeasible' && (
        <InfeasibleBanner
          reasons={plan?.infeasibleReasons ?? [solve.error ?? 'Seats cannot fit the current rules']}
        />
      )}

      {solve.status === 'failed' && <ErrorNotice onRetry={onSolve} />}
    </section>
  );
}
