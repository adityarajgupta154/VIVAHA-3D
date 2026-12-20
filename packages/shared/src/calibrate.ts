import { readFileSync } from 'node:fs';
import { buildTables, parseHallConfig } from './index';

const yaml = readFileSync(new URL('../../../config/hall.config.yaml', import.meta.url), 'utf8');
const hall = parseHallConfig(yaml);
const tables = buildTables(hall);

let warmCount = 0;
let coldCount = 0;
for (const t of tables) {
  const tag =
    t.warmth >= hall.warmth.warmThreshold
      ? 'WARM'
      : t.warmth < hall.warmth.coldThreshold
        ? 'COLD'
        : 'MILD';
  if (tag === 'WARM') warmCount++;
  if (tag === 'COLD') coldCount++;
  console.log(
    `${t.id} (${t.x.toFixed(1).padStart(5)}, ${t.z.toFixed(1).padStart(4)}) [${t.zone.padEnd(9)}] warmth=${t.warmth.toFixed(3)} draught=${t.draught.toFixed(3)} ${tag}`,
  );
}
console.log(`Warm tables (>= ${hall.warmth.warmThreshold}): ${warmCount} (${warmCount * hall.tables.seatsPerTable} seats); Cold (< ${hall.warmth.coldThreshold}): ${coldCount}`);
