/* global console */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(here, '../..');
const backendDir = resolve(here, '..');

const hallYaml = readFileSync(resolve(rootDir, 'config/hall.config.yaml'), 'utf8');
const weightsYaml = readFileSync(resolve(rootDir, 'config/weights.yaml'), 'utf8');
const demoJson = readFileSync(resolve(rootDir, 'data/demo-event.json'), 'utf8');

const functions = [
  'api',
  'startSolve',
  'validateInput',
  'computeSeatScores',
  'solve',
  'repair',
  'checkConstraints',
  'persistPlan',
];

const esmBanner =
  "import { createRequire as __vivahaCreateRequire } from 'node:module'; const require = __vivahaCreateRequire(import.meta.url);";

for (const fn of functions) {
  await build({
    entryPoints: [resolve(backendDir, `functions/${fn}/index.ts`)],
    outfile: resolve(backendDir, `dist/${fn}/index.mjs`),
    bundle: true,
    platform: 'node',
    target: 'node20',
    format: 'esm',
    minify: true,
    sourcemap: true,
    external: ['@aws-sdk/*'],
    banner: { js: esmBanner },
    define: {
      __BUNDLED_HALL_YAML__: JSON.stringify(hallYaml),
      __BUNDLED_WEIGHTS_YAML__: JSON.stringify(weightsYaml),
      __BUNDLED_DEMO_JSON__: JSON.stringify(demoJson),
    },
  });
}

console.log(`Bundled ${functions.length} Lambda functions into backend/dist/*/index.mjs`);
