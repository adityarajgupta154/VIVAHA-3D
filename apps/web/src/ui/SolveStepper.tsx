import type { SolveUiState } from '../state/store';

export const SOLVE_STAGES = ['Validate', 'Score seats', 'Solve', 'Check', 'Save'] as const;

export interface SolveStepperProps {
  status: SolveUiState['status'];
  stage?: string;
  progress?: number;
}

export function SolveStepper({ status, stage }: SolveStepperProps): JSX.Element {
  const rawIdx = stage ? SOLVE_STAGES.indexOf(stage as (typeof SOLVE_STAGES)[number]) : -1;
  const activeIdx = rawIdx >= 0 ? rawIdx : status === 'running' ? 0 : -1;

  return (
    <ol aria-label="Solve progress" className="flex w-full items-start justify-between gap-1">
      {SOLVE_STAGES.map((label, idx) => {
        const isSucceeded = status === 'succeeded';
        const isFailed = (status === 'failed' || status === 'infeasible') && idx === activeIdx;
        const isDone = isSucceeded || (status === 'running' && idx < activeIdx) || ((status === 'failed' || status === 'infeasible') && idx < activeIdx);
        const isRunning = status === 'running' && idx === activeIdx;

        let dotClass = 'bg-line';
        if (isDone) dotClass = 'bg-maroon';
        else if (isRunning) dotClass = 'bg-maroon ring-2 ring-crimson motion-safe:animate-pulse';
        else if (isFailed) dotClass = 'bg-danger';

        return (
          <li key={label} className="flex min-w-0 flex-1 flex-col items-center">
            <div className="flex w-full items-center">
              <div
                className={`h-[2px] flex-1 ${
                  idx === 0 ? 'invisible' : idx <= activeIdx || isSucceeded ? 'bg-maroon' : 'bg-line'
                }`}
              />
              <span
                className={`flex h-2.5 w-2.5 shrink-0 items-center justify-center rounded-full ${dotClass}`}
                aria-current={isRunning ? 'step' : undefined}
              >
                {isDone && (
                  <svg width="7" height="7" viewBox="0 0 12 12" fill="none" stroke="white" strokeWidth="2.5" aria-hidden="true">
                    <path d="M2 6l3 3 5-5" />
                  </svg>
                )}
              </span>
              <div
                className={`h-[2px] flex-1 ${
                  idx === SOLVE_STAGES.length - 1
                    ? 'invisible'
                    : isDone
                      ? 'bg-maroon'
                      : 'bg-line'
                }`}
              />
            </div>
            <span
              className={`mt-1 truncate text-center text-[12px] font-medium ${
                isDone || isRunning ? 'text-brown' : isFailed ? 'text-danger' : 'text-ink-3'
              }`}
            >
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
