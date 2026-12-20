import { mkdirSync, writeFileSync } from 'node:fs';
import { generateDemoDataset } from './demoData';

const dataset = generateDemoDataset(2026);

const dataDir = new URL('../../../data/', import.meta.url);
const deltasDir = new URL('../../../data/deltas/', import.meta.url);
mkdirSync(deltasDir, { recursive: true });

writeFileSync(new URL('demo-guests.csv', dataDir), dataset.csv, 'utf8');
writeFileSync(
  new URL('demo-event.json', dataDir),
  JSON.stringify(
    {
      guests: dataset.guests,
      plantedAssignments: dataset.plantedAssignments,
    },
    null,
    2,
  ) + '\n',
  'utf8',
);

for (const [name, delta] of Object.entries(dataset.deltas)) {
  writeFileSync(
    new URL(`${name}.json`, deltasDir),
    JSON.stringify(delta, null, 2) + '\n',
    'utf8',
  );
}

const confirmed = dataset.guests.filter((g) => g.rsvp === 'confirmed').length;
const pending = dataset.guests.filter((g) => g.rsvp === 'pending').length;
const parties = new Set(dataset.guests.map((g) => g.groupId ?? g.id)).size;
console.log(
  `Generated data/demo-guests.csv (${dataset.guests.length} rows: ${confirmed} confirmed, ${pending} pending, ${parties} parties), data/demo-event.json, and 5 delta files in data/deltas/.`,
);
