import { SeatThumbButton, TurnAngleScale } from './SeatStepControls';
import { SEAT_VIEW_COPY, type SeatComparisonThumb } from './homeSeatSolverData';
import { FIVE_VIEW_ENTRIES } from './homeSectionsData';
import { LetterGridHeading } from './motion/LetterGridHeading';

export const TOTAL_STAGE_STEPS = 6;

export interface ViewsStageDesktopStepsProps {
  activeStep: number;
  isSeatStep: boolean;
  stepRefs: React.MutableRefObject<Array<HTMLElement | null>>;
  absTurnDeg: number;
  markerLeftPct: number;
  bandLabel: string;
  thumbs: SeatComparisonThumb[];
  currentSeatId: string;
  onSelectStep: (idx: number) => void;
  onSelectSeat: (seatId: string) => void;
}

/** Desktop left column of S3+S4 pinned stage: 6-tick vertical progress rail + 5 view steps + seat step. */
export function ViewsStageDesktopSteps({
  activeStep,
  isSeatStep,
  stepRefs,
  absTurnDeg,
  markerLeftPct,
  bandLabel,
  thumbs,
  currentSeatId,
  onSelectStep,
  onSelectSeat,
}: ViewsStageDesktopStepsProps): JSX.Element {
  return (
    <div className="col-span-5 flex gap-5">
      <div aria-hidden="true" className="sticky top-[180px] flex h-[280px] flex-col items-center justify-between py-1">
        <div className="absolute bottom-1 top-1 w-[1.5px] bg-line-strong/40" />
        {Array.from({ length: TOTAL_STAGE_STEPS }).map((_, idx) => (
          <span
            key={idx}
            className={`relative z-10 h-2.5 w-2.5 rounded-full transition-colors duration-150 ${
              idx === activeStep ? 'bg-gold ring-2 ring-maroon' : idx < activeStep ? 'bg-maroon' : 'border border-line-strong/60 bg-ivory'
            }`}
          />
        ))}
      </div>

      <div className="min-w-0 flex-1 space-y-12 py-6">
        {FIVE_VIEW_ENTRIES.map((entry, idx) => {
          const isActive = idx === activeStep;
          return (
            <button
              key={entry.id}
              ref={(node) => { stepRefs.current[idx] = node; }}
              type="button"
              onClick={() => onSelectStep(idx)}
              className={`block min-h-[120px] w-full border-l-[3px] py-4 pl-5 text-left transition-colors duration-150 ${
                isActive ? 'border-gold' : 'border-transparent'
              }`}
            >
              <h3
                className={`text-[28px] font-semibold leading-[1.28] tracking-[-0.005em] ${
                  isActive ? 'text-maroon' : 'text-brown hover:text-maroon'
                }`}
              >
                {entry.heading}
              </h3>
              <p className="type-body mt-2 text-ink-2">{entry.description}</p>
            </button>
          );
        })}

        <div
          id="seat-preview"
          ref={(node) => { stepRefs.current[FIVE_VIEW_ENTRIES.length] = node; }}
          className={`space-y-5 border-l-[3px] py-4 pl-5 ${isSeatStep ? 'border-gold' : 'border-transparent'}`}
        >
          <LetterGridHeading as="h2" text={SEAT_VIEW_COPY.headline} className="type-display-2 text-left" />
          <p className="type-body text-ink-2">{SEAT_VIEW_COPY.body}</p>
          <TurnAngleScale
            absTurnDeg={absTurnDeg}
            markerLeftPct={markerLeftPct}
            bandLabel={bandLabel}
          />
          <div className="grid grid-cols-2 gap-3">
            {thumbs.map((thumb) => (
              <SeatThumbButton
                key={thumb.seatId}
                thumb={thumb}
                active={currentSeatId === thumb.seatId}
                onSelect={() => onSelectSeat(thumb.seatId)}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
