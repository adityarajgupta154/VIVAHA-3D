import type { HallConfig, Plan, TableDef } from '@vivaha/shared';
import { Button } from './base/Button';
import { HomeSection } from './HomeSection';
import { LATE_RSVP_COPY, type LateRsvpSummary } from './homeLowerData';
import { LetterGridHeading } from './motion/LetterGridHeading';

export interface HomeLateRsvpProps {
  hallConfig: HallConfig;
  tables: TableDef[];
  baselinePlan: Plan;
  summary: LateRsvpSummary;
  onRunRepairDemo: () => void;
}

/** S6 Late RSVP (ivory): 3 steps in a row + WebP before/after posters + real movedGuests sentence. */
export function HomeLateRsvp({
  summary,
  onRunRepairDemo,
}: HomeLateRsvpProps): JSX.Element {
  return (
    <HomeSection id="late-rsvp" surface="ivory">
      <div className="space-y-10 border-t border-line pt-12">
        <LetterGridHeading as="h2" text={LATE_RSVP_COPY.headline} className="type-display-2 text-left" />

        <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
          {LATE_RSVP_COPY.steps.map((step) => (
            <div key={step.num} className="space-y-3">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blush-mat text-[14px] font-semibold text-maroon tabular-nums">
                  {step.num}
                </span>
                <h3 className="font-ui text-[20px] font-semibold leading-[26px] text-brown">{step.title}</h3>
              </div>
              <p className="type-body text-ink-2">{step.detail}</p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <figure className="space-y-2">
            <figcaption className="type-caption text-ink-2">Before</figcaption>
            <div className="aspect-[42/30] overflow-hidden rounded-md border border-line bg-canvas-bg shadow-1">
              <img
                src="/posters/late-before.webp"
                width={840}
                height={600}
                loading="lazy"
                decoding="async"
                alt="Top view of the seating plan before the late RSVP repair"
                className="h-full w-full object-cover"
              />
            </div>
          </figure>
          <figure className="space-y-2">
            <figcaption className="type-caption text-ink-2">After, moved seats glow</figcaption>
            <div className="aspect-[42/30] overflow-hidden rounded-md border border-line bg-canvas-bg shadow-1">
              <img
                src="/posters/late-after.webp"
                width={840}
                height={600}
                loading="lazy"
                decoding="async"
                alt="Top view of the seating plan after the late RSVP repair with moved seats glowing in gold"
                className="h-full w-full object-cover"
              />
            </div>
          </figure>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6">
          <p className="type-title text-brown tabular-nums">{summary.resultSentence}</p>
          <Button variant="secondary" onClick={onRunRepairDemo}>
            {LATE_RSVP_COPY.cta}
          </Button>
        </div>
      </div>
    </HomeSection>
  );
}
