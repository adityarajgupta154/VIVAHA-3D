import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHallConfig, parseWeights, type Guest, type HallConfig, type Weights } from '@vivaha/shared';

declare const __BUNDLED_HALL_YAML__: string | undefined;
declare const __BUNDLED_WEIGHTS_YAML__: string | undefined;
declare const __BUNDLED_DEMO_JSON__: string | undefined;

function readRepoRelative(relPath: string): string | null {
  const envDir = process.env.VIVAHA_CONFIG_DIR;
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    ...(envDir ? [resolve(envDir, relPath)] : []),
    resolve(here, '../..', relPath),
    resolve(here, '../../..', relPath),
    resolve(process.cwd(), relPath),
    resolve(process.cwd(), '..', relPath),
  ];
  for (const p of candidates) {
    if (existsSync(p)) {
      return readFileSync(p, 'utf8');
    }
  }
  return null;
}

export function loadDefaultConfigs(): { hallConfig: HallConfig; weights: Weights; hallYaml: string } {
  const hallYaml =
    readRepoRelative('config/hall.config.yaml') ??
    (typeof __BUNDLED_HALL_YAML__ === 'string' ? __BUNDLED_HALL_YAML__ : null);
  const weightsYaml =
    readRepoRelative('config/weights.yaml') ??
    (typeof __BUNDLED_WEIGHTS_YAML__ === 'string' ? __BUNDLED_WEIGHTS_YAML__ : null);

  if (!hallYaml || !weightsYaml) {
    throw new Error('Could not locate config/hall.config.yaml or config/weights.yaml');
  }
  return {
    hallConfig: parseHallConfig(hallYaml),
    weights: parseWeights(weightsYaml),
    hallYaml,
  };
}

export function loadDemoGuests(): Guest[] {
  const raw =
    readRepoRelative('data/demo-event.json') ??
    (typeof __BUNDLED_DEMO_JSON__ === 'string' ? __BUNDLED_DEMO_JSON__ : null);
  if (!raw) {
    throw new Error('Could not locate data/demo-event.json');
  }
  const parsed = JSON.parse(raw) as { guests: Guest[] };
  return parsed.guests;
}
