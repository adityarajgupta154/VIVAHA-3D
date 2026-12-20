import { eyePos, type Category, type HallConfig, type Plan, type TableDef } from '@vivaha/shared';
import { Button } from './base/Button';
import { HomeSection } from './HomeSection';
import { LATE_RSVP_COPY, type LateRsvpSummary } from './homeLowerData';

export interface HomeLateRsvpProps {
  hallConfig: HallConfig;
  tables: TableDef[];
  baselinePlan: Plan;
  summary: LateRsvpSummary;
  onRunRepairDemo: () => void;
}

const ZONE_FILL: Record<Category, string> = {
  family: 'fill-zone-family',
  friends: 'fill-zone-friends',
  relatives: 'fill-zone-relatives',
  vip: 'fill-zone-vip',
};

function TopPlanMiniSvg({
  label,
  hallConfig,
  tables,
  plan,
  highlightMoved,
  movedSeatKeys,
  addedSeatKeys,
}: {
  label: string;
  hallConfig: HallConfig;
  tables: TableDef[];
  plan: Plan;
  highlightMoved: boolean;
  movedSeatKeys: Set<string>;
  addedSeatKeys: Set<string>;
}): JSX.Element {
  const hw = hallConfig.hall.width;
  const hd = hallConfig.hall.depth;
  const toX = (x: number) => x + hw * 0.5;
  const toY = (z: number) => z + hd * 0.5;

  return (
    <div className="space-y-1.5">
      <div className="type-caption text-ink-2">{label}</div>
      <div className="aspect-[42/30] overflow-hidden rounded-md border border-line bg-canvas-bg shadow-1">
        <svg viewBox={`0 0 ${hw} ${hd}`} className="h-full w-full" role="img" aria-label={`${label} top seating view`}>
          {/* Red carpet */}
          <rect
            x={toX(-hallConfig.carpet.width * 0.5)}
            y={toY(hallConfig.carpet.fromZ)}
            width={hallConfig.carpet.width}
            height={hallConfig.carpet.toZ - hallConfig.carpet.fromZ}
            className="fill-crimson/70"
          />
          {/* Stage */}
          <rect
            x={toX(-hallConfig.stage.width * 0.5)}
            y={toY(hallConfig.stage.frontZ - hallConfig.stage.depth)}
            width={hallConfig.stage.width}
            height={hallConfig.stage.depth}
            rx={0.4}
            className="fill-surface stroke-gold"
            strokeWidth={0.25}
          />
          {/* Tables */}
          {tables.map((t) => (
            <circle
              key={t.id}
              cx={toX(t.x)}
              cy={toY(t.z)}
              r={0.85}
              className={`${ZONE_FILL[t.zone]} stroke-white`}
              strokeWidth={0.14}
            />
          ))}
          {/* Assigned seats + gold glow highlights on moved/new seats (DESIGN 10.8) */}
          {highlightMoved &&
            plan.assignments.map((a) => {
              const key = `${a.tableId}:${a.seatIndex}`;
              const isMoved = movedSeatKeys.has(key);
              const isAdded = addedSeatKeys.has(key);
              if (!isMoved && !isAdded) return null;
              const tbl = tables.find((t) => t.id === a.tableId);
              if (!tbl) return null;
              const pt = eyePos(tbl, a.seatIndex, hallConfig, false);
              return (
                <circle
                  key={key}
                  cx={toX(pt.x)}
                  cy={toY(pt.z)}
                  r={isMoved ? 0.55 : 0.48}
                  style={{ fill: isMoved ? 'var(--moved-glow)' : 'var(--gold)' }}
                  className={isMoved ? 'stroke-maroon' : 'stroke-white'}
                  strokeWidth={0.16}
                />
              );
            })}
        </svg>
      </div>
    </div>
  );
}

export function HomeLateRsvp({
  hallConfig,
  tables,
  baselinePlan,
  summary,
  onRunRepairDemo,
}: HomeLateRsvpProps): JSX.Element {
  return (
    <HomeSection id="late-rsvp" surface="ivory">
      <div className="space-y-8">
        <h2 className="type-display-2 text-left">{LATE_RSVP_COPY.headline}</h2>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
          {LATE_RSVP_COPY.steps.slice(0, 2).map((step) => (
            <div key={step.num} className="space-y-3 lg:col-span-3">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blush-mat text-[14px] font-semibold text-maroon tabular-nums">
                  {step.num}
                </span>
                <h3 className="type-title text-[20px] leading-[26px] text-brown">{step.title}</h3>
              </div>
              <p className="type-body text-ink-2">{step.detail}</p>
            </div>
          ))}

          <div className="space-y-3 lg:col-span-6">
            <div className="flex items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blush-mat text-[14px] font-semibold text-maroon tabular-nums">
                {LATE_RSVP_COPY.steps[2].num}
              </span>
              <h3 className="type-title text-[20px] leading-[26px] text-brown">
                {LATE_RSVP_COPY.steps[2].title}
              </h3>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <TopPlanMiniSvg
                label="Before"
                hallConfig={hallConfig}
                tables={tables}
                plan={baselinePlan}
                highlightMoved={false}
                movedSeatKeys={summary.movedSeatKeys}
                addedSeatKeys={summary.addedSeatKeys}
              />
              <TopPlanMiniSvg
                label="After, moved seats glow"
                hallConfig={hallConfig}
                tables={tables}
                plan={summary.repairedPlan}
                highlightMoved
                movedSeatKeys={summary.movedSeatKeys}
                addedSeatKeys={summary.addedSeatKeys}
              />
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <p className="type-title text-brown tabular-nums">{summary.resultSentence}</p>
          <Button variant="secondary" onClick={onRunRepairDemo}>
            {LATE_RSVP_COPY.cta}
          </Button>
        </div>
      </div>
    </HomeSection>
  );
}
