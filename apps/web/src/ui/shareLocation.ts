import type { HallConfig, TableDef } from '@vivaha/shared';

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth'] as const;

export function describeTableLocation(
  tableId: string,
  tables: TableDef[],
  config: HallConfig,
): string {
  const tbl = tables.find((t) => t.id === tableId);
  if (!tbl) return 'Your table is inside the main hall.';
  const isLeft = tbl.x < 0;
  const cols = isLeft ? config.tables.columnsLeft : config.tables.columnsRight;
  const colIdx = Math.max(
    0,
    cols.findIndex((cx) => Math.abs(cx - tbl.x) < 0.5),
  );
  const ord = ORDINALS[colIdx] ?? `#${colIdx + 1}`;
  const sideText = isLeft ? 'on the left' : 'on the right';
  const nearCarpet = isLeft ? colIdx === cols.length - 1 : colIdx === 0;
  const landmark = nearCarpet ? 'next to the red carpet' : 'in the seating area';
  return `Your table is the ${ord} ${sideText}, ${landmark}.`;
}
