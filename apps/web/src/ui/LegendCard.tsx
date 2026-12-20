import type { HallConfig, Plan, TableDef } from '@vivaha/shared';
import { ArmchairIcon, TableDiscIcon, UsersIcon, WheelchairIcon } from './icons';
import { computeLegendStats, computeZoneRanges } from './legendData';

export interface LegendCardProps {
  tables: TableDef[];
  config: HallConfig;
  plan: Plan | null;
  guestCount?: number;
}

export function LegendCard({ tables, config, plan, guestCount = 0 }: LegendCardProps): JSX.Element {
  const zones = computeZoneRanges(tables);
  const stats = computeLegendStats(tables, config, plan, guestCount);

  return (
    <aside
      aria-label="Legend"
      className="w-[232px] rounded-md border border-line bg-surface/[0.92] p-4 shadow-2 backdrop-blur-[14px]"
    >
      <h2 className="font-ui text-[14px] font-semibold leading-[20px] text-brown">Legend</h2>

      <ul className="mt-2.5 space-y-2">
        {zones.map((row) => (
          <li key={row.zone} className="flex items-start gap-2.5">
            <span
              className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${row.dotClass}`}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-[14px] leading-[20px] text-brown">{row.label}</p>
              <p className="text-[13px] font-medium leading-[18px] text-ink-3 tabular-nums">
                {row.ranges}
              </p>
            </div>
          </li>
        ))}
        <li className="flex items-center gap-2.5 pt-0.5">
          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center text-maroon">
            <WheelchairIcon size={18} />
          </span>
          <span className="text-[14px] leading-[22px] text-brown">Wheelchair access</span>
        </li>
      </ul>

      <div className="my-3 border-t border-line" />

      <dl className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <dt className="flex items-center gap-2 text-[14px] leading-[22px] text-ink-2">
            <UsersIcon size={20} />
            <span>Total guests</span>
          </dt>
          <dd className="text-[14px] font-semibold leading-[20px] text-brown tabular-nums">
            {stats.totalGuests}
          </dd>
        </div>

        <div className="flex items-center justify-between gap-2">
          <dt className="flex items-center gap-2 text-[14px] leading-[22px] text-ink-2">
            <TableDiscIcon size={20} />
            <span>Total tables</span>
          </dt>
          <dd className="text-[14px] font-semibold leading-[20px] text-brown tabular-nums">
            {stats.totalTables}
          </dd>
        </div>

        <div className="flex items-center justify-between gap-2">
          <dt className="flex items-center gap-2 text-[14px] leading-[22px] text-ink-2">
            <ArmchairIcon size={20} />
            <span>Seats per table</span>
          </dt>
          <dd className="text-[14px] font-semibold leading-[20px] text-brown tabular-nums">
            {stats.seatsPerTable}
          </dd>
        </div>
      </dl>
    </aside>
  );
}
