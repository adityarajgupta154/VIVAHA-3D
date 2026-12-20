import { readFileSync } from 'node:fs';
import { buildTables, parseHallConfig, parseWeights, type Guest } from '@vivaha/shared';
import { solve } from './solve';

const hall = parseHallConfig(
  readFileSync(new URL('../../../config/hall.config.yaml', import.meta.url), 'utf8'),
);
const weights = parseWeights(
  readFileSync(new URL('../../../config/weights.yaml', import.meta.url), 'utf8'),
);
const tables = buildTables(hall);
const demoEvent = JSON.parse(
  readFileSync(new URL('../../../data/demo-event.json', import.meta.url), 'utf8'),
) as { guests: Guest[] };

const timesMs: number[] = [];
for (let seed = 1; seed <= 10; seed++) {
  const t0 = performance.now();
  const res = solve({
    guests: demoEvent.guests,
    tables,
    hall,
    weights,
    seed,
    eventId: 'demo',
  });
  const dt = performance.now() - t0;
  timesMs.push(dt);
  console.log(
    `seed=${String(seed).padStart(2)} status=${res.plan.status} score=${res.plan.score.total.toFixed(2)} hash=${res.hash} time=${dt.toFixed(1)}ms`,
  );
  if (res.plan.status !== 'SUCCEEDED' || res.plan.violations.length > 0) {
    throw new Error(`Benchmark failed on seed ${seed}: status=${res.plan.status}`);
  }
}

const sorted = [...timesMs].sort((a, b) => a - b);
const median = (sorted[4] + sorted[5]) / 2;
const p95 = sorted[Math.min(sorted.length - 1, Math.ceil(0.95 * sorted.length) - 1)];
console.log(
  `bench:solver runs=10 median=${median.toFixed(1)}ms (${(median / 1000).toFixed(3)}s) p95=${p95.toFixed(1)}ms (${(p95 / 1000).toFixed(3)}s)`,
);
if (p95 >= 8000) {
  throw new Error(`p95 ${p95.toFixed(1)}ms exceeded 8000ms target`);
}
