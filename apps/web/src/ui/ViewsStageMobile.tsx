import { SeatThumbButton } from './SeatStepControls';
import { SEAT_VIEW_COPY, type SeatComparisonThumb } from './homeSeatSolverData';
import { FIVE_VIEW_ENTRIES } from './homeSectionsData';
import { LetterGridHeading } from './motion/LetterGridHeading';

export interface ViewsStageMobileProps {
  thumbs: SeatComparisonThumb[];
  currentSeatId: string;
  onSelectSeat: (seatId: string) => void;
}

/** Mobile (< 768 px) swipeable row of 5 WebP hall posters + seat comparison (H2 Step 4). */
export function ViewsStageMobile({
  thumbs,
  currentSeatId,
  onSelectSeat,
}: ViewsStageMobileProps): JSX.Element {
  return (
    <div className="space-y-8">
      <LetterGridHeading as="h2" text="Five ways to read the hall." className="type-display-2 text-left" />
      <div
        role="region"
        aria-label="Five views of the banquet hall"
        className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {FIVE_VIEW_ENTRIES.map((entry) => (
          <article
            key={entry.id}
            className="w-[86%] shrink-0 snap-center overflow-hidden rounded-md border border-line bg-surface shadow-1"
          >
            <img
              src={entry.screenshotPath}
              width={960}
              height={600}
              loading="lazy"
              decoding="async"
              alt={entry.heading}
              className="aspect-[16/10] w-full object-cover"
            />
            <div className="space-y-1.5 p-4">
              <h3 className="text-[20px] font-semibold leading-[1.3] text-maroon">{entry.heading}</h3>
              <p className="type-body text-ink-2">{entry.description}</p>
            </div>
          </article>
        ))}
      </div>

      <div id="seat-preview" className="space-y-5 border-t border-line-strong/30 pt-6">
        <h3 className="type-display-2 text-left">{SEAT_VIEW_COPY.headline}</h3>
        <p className="type-body text-ink-2">{SEAT_VIEW_COPY.body}</p>
        <div className="grid grid-cols-1 gap-3">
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
  );
}
