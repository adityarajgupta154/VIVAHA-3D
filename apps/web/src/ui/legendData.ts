import type { Category, HallConfig, Plan, TableDef } from '@vivaha/shared';

export interface ZoneLegendRow {
  zone: Category;
  label: string;
  dotClass: string;
  ranges: string;
}

export interface LegendStats {
  totalGuests: number;
  totalTables: number;
  seatsPerTable: number;
}

const ZONE_META: readonly { zone: Category; label: string; dotClass: string }[] = [
  { zone: 'family', label: 'Family', dotClass: 'bg-zone-family' },
  { zone: 'friends', label: 'Friends', dotClass: 'bg-zone-friends' },
  { zone: 'relatives', label: 'Relatives', dotClass: 'bg-zone-relatives' },
  { zone: 'vip', label: 'VIP / Guests', dotClass: 'bg-zone-vip' },
];

function formatTableRuns(tableIds: string[]): string {
  if (tableIds.length === 0) return 'None';
  const sorted = [...tableIds].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
  const runs: string[] = [];
  let start = sorted[0];
  let prev = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i];
    if (Number(cur.slice(1)) === Number(prev.slice(1)) + 1) {
      prev = cur;
    } else {
      runs.push(start === prev ? start : `${start}-${prev}`);
      start = cur;
      prev = cur;
    }
  }
  runs.push(start === prev ? start : `${start}-${prev}`);
  return runs.join(', ');
}

/** Generate zone legend rows and table ranges dynamically from hall.config.yaml tables (PRD 3.7, 9.5). */
export function computeZoneRanges(tables: TableDef[]): ZoneLegendRow[] {
  return ZONE_META.map((meta) => {
    const ids = tables.filter((t) => t.zone === meta.zone).map((t) => t.id);
    return {
      zone: meta.zone,
      label: meta.label,
      dotClass: meta.dotClass,
      ranges: formatTableRuns(ids),
    };
  });
}

/** Read Total guests, Total tables, Seats per table strictly from plan or hall config (DESIGN 8.4). */
export function computeLegendStats(
  tables: TableDef[],
  config: HallConfig,
  plan: Plan | null,
  guestCount = 0,
): LegendStats {
  if (plan) {
    return {
      totalGuests: plan.stats.guests,
      totalTables: plan.stats.tables,
      seatsPerTable: plan.stats.seatsPerTable,
    };
  }
  return {
    totalGuests: guestCount,
    totalTables: tables.length,
    seatsPerTable: config.tables.seatsPerTable,
  };
}
