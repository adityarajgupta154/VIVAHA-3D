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

const t0 = performance.now();
const res = solve({
  guests: demoEvent.guests,
  tables,
  hall,
  weights,
  seed: 1,
  eventId: 'demo',
});
const elapsedMs = performance.now() - t0;

const { plan, hash } = res;
console.log(
  `solve:demo status=${plan.status} hash=${hash} elapsed=${elapsedMs.toFixed(1)}ms assigned=${plan.stats.assigned}/${plan.stats.guests} emptySeats=${plan.stats.emptySeats} violations=${plan.violations.length}`,
);
console.log(`score=${plan.score.total.toFixed(2)} breakdown=${JSON.stringify(plan.score.breakdown)}`);
console.log(
  `scarcity warmSeats=${plan.scarcity.warmSeats} warmDemand=${plan.scarcity.warmDemand} P0=${plan.scarcity.byTier.P0.warm}/${plan.scarcity.byTier.P0.guests} P1=${plan.scarcity.byTier.P1.warm}/${plan.scarcity.byTier.P1.guests}`,
);
