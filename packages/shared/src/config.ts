import Ajv, { type ValidateFunction } from 'ajv';
import type { HallConfig, Weights } from './types';
import { parseYaml } from './yaml';

const ajv = new Ajv({ allErrors: true });

const numProp = { type: 'number' };
const vec3Schema = {
  type: 'object',
  required: ['x', 'y', 'z'],
  additionalProperties: false,
  properties: { x: numProp, y: numProp, z: numProp },
};

const categoryEnum = { type: 'string', enum: ['family', 'relatives', 'friends', 'vip'] };

const hallSchema = {
  type: 'object',
  required: ['hall', 'stage', 'carpet', 'mandapFocal', 'eye', 'tables', 'doors', 'heaters', 'warmth', 'occluders'],
  additionalProperties: false,
  properties: {
    hall: {
      type: 'object',
      required: ['width', 'depth', 'height'],
      properties: { width: numProp, depth: numProp, height: numProp },
    },
    stage: {
      type: 'object',
      required: ['width', 'depth', 'height', 'frontZ', 'steps'],
      properties: { width: numProp, depth: numProp, height: numProp, frontZ: numProp, steps: numProp },
    },
    carpet: {
      type: 'object',
      required: ['width', 'fromZ', 'toZ'],
      properties: { width: numProp, fromZ: numProp, toZ: numProp },
    },
    mandapFocal: vec3Schema,
    eye: {
      type: 'object',
      required: ['chairRadius', 'eyeRadius', 'eyeHeight', 'wheelchairEyeHeight'],
      properties: {
        chairRadius: numProp,
        eyeRadius: numProp,
        eyeHeight: numProp,
        wheelchairEyeHeight: numProp,
      },
    },
    tables: {
      type: 'object',
      required: ['diameter', 'seatsPerTable', 'rows', 'columnsLeft', 'columnsRight', 'zones', 'accessible', 'wheelchairSeats'],
      properties: {
        diameter: numProp,
        seatsPerTable: numProp,
        rows: { type: 'array', items: numProp, minItems: 1 },
        columnsLeft: { type: 'array', items: numProp, minItems: 1 },
        columnsRight: { type: 'array', items: numProp, minItems: 1 },
        zones: {
          type: 'object',
          required: ['leftFront', 'rightFront', 'leftBack', 'rightBack'],
          properties: {
            leftFront: categoryEnum,
            rightFront: categoryEnum,
            leftBack: categoryEnum,
            rightBack: categoryEnum,
          },
        },
        accessible: { type: 'array', items: { type: 'string' } },
        wheelchairSeats: {
          type: 'object',
          required: ['left', 'right'],
          properties: {
            left: { type: 'array', items: numProp },
            right: { type: 'array', items: numProp },
          },
        },
      },
    },
    doors: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'x', 'z', 'width', 'strength', 'radius'],
        properties: { id: { type: 'string' }, x: numProp, z: numProp, width: numProp, strength: numProp, radius: numProp },
      },
    },
    heaters: {
      type: 'array',
      items: {
        type: 'object',
        required: ['x', 'z', 'power', 'radius'],
        properties: { x: numProp, z: numProp, power: numProp, radius: numProp },
      },
    },
    warmth: {
      type: 'object',
      required: ['base', 'warmThreshold', 'coldThreshold'],
      properties: { base: numProp, warmThreshold: numProp, coldThreshold: numProp },
    },
    occluders: {
      type: 'array',
      items: {
        type: 'object',
        required: ['x', 'z', 'r', 'h'],
        properties: { x: numProp, z: numProp, r: numProp, h: numProp },
      },
    },
    appearance: {
      type: 'object',
      additionalProperties: false,
      required: [
        'exposure', 'hemiIntensity', 'envIntensity', 'fogColor', 'fogDensity',
        'bloomStrength', 'bloomRadius', 'bloomThreshold', 'vignetteDarkness', 'vignetteOffset',
        'coveEmissive', 'sconceEmissive', 'fairyEmissive', 'lanternEmissive',
        'floorEnvMapIntensity', 'reflectorMix', 'carpetElevation', 'carpetRoughness', 'chair',
      ],
      properties: {
        exposure: numProp,
        hemiIntensity: numProp,
        envIntensity: numProp,
        fogColor: { type: 'string' },
        fogDensity: numProp,
        bloomStrength: numProp,
        bloomRadius: numProp,
        bloomThreshold: numProp,
        vignetteDarkness: numProp,
        vignetteOffset: numProp,
        coveEmissive: numProp,
        sconceEmissive: numProp,
        fairyEmissive: numProp,
        lanternEmissive: numProp,
        floorEnvMapIntensity: numProp,
        reflectorMix: numProp,
        carpetElevation: numProp,
        carpetRoughness: numProp,
        chair: {
          type: 'object',
          additionalProperties: false,
          required: ['seatHeight', 'seatWidth', 'seatDepth', 'backTop', 'backWidth', 'sashY'],
          properties: {
            seatHeight: numProp,
            seatWidth: numProp,
            seatDepth: numProp,
            backTop: numProp,
            backWidth: numProp,
            sashY: numProp,
          },
        },
      },
    },
  },
};

const weightsSchema = {
  type: 'object',
  required: ['warmth', 'draught', 'view', 'cohesion', 'zone', 'apart', 'stability', 'annealing'],
  additionalProperties: false,
  properties: {
    warmth: { type: 'object', required: ['P0', 'P1', 'P2', 'P3'], properties: { P0: numProp, P1: numProp, P2: numProp, P3: numProp } },
    draught: { type: 'object', required: ['P0', 'P1'], properties: { P0: numProp, P1: numProp } },
    view: { type: 'object', required: ['P0', 'P1', 'vip', 'other'], properties: { P0: numProp, P1: numProp, vip: numProp, other: numProp } },
    cohesion: { type: 'object', required: ['split', 'far'], properties: { split: numProp, far: numProp } },
    zone: numProp,
    apart: numProp,
    stability: {
      type: 'object',
      required: ['perMove', 'p0Multiplier', 'p1Multiplier', 'fullResolve'],
      properties: { perMove: numProp, p0Multiplier: numProp, p1Multiplier: numProp, fullResolve: numProp },
    },
    annealing: {
      type: 'object',
      required: ['t0', 't1', 'iterations', 'timeLimitMs', 'restarts'],
      properties: { t0: numProp, t1: numProp, iterations: numProp, timeLimitMs: numProp, restarts: numProp },
    },
    seat: {
      type: 'object',
      required: ['backTurnedPenalty', 'aisleBonus', 'adjacentBonus'],
      properties: { backTurnedPenalty: numProp, aisleBonus: numProp, adjacentBonus: numProp },
    },
  },
};

const validateHall: ValidateFunction = ajv.compile(hallSchema);
const validateWeights: ValidateFunction = ajv.compile(weightsSchema);

function assertValid<T>(validator: ValidateFunction, data: unknown, label: string): T {
  if (!validator(data)) {
    throw new Error(`Invalid ${label}: ${ajv.errorsText(validator.errors)}`);
  }
  return data as T;
}

export function parseHallConfig(yamlSource: string): HallConfig {
  return assertValid<HallConfig>(validateHall, parseYaml(yamlSource), 'hall.config.yaml');
}

export function parseWeights(yamlSource: string): Weights {
  return assertValid<Weights>(validateWeights, parseYaml(yamlSource), 'weights.yaml');
}

export function mergeWeights(base: Weights, override?: Partial<Weights>): Weights {
  if (!override) return base;
  return {
    warmth: { ...base.warmth, ...override.warmth },
    draught: { ...base.draught, ...override.draught },
    view: { ...base.view, ...override.view },
    cohesion: { ...base.cohesion, ...override.cohesion },
    zone: override.zone ?? base.zone,
    apart: override.apart ?? base.apart,
    stability: { ...base.stability, ...override.stability },
    annealing: { ...base.annealing, ...override.annealing },
    ...(base.seat || override.seat ? { seat: { ...(base.seat ?? {}), ...(override.seat ?? {}) } as Weights['seat'] } : {}),
  };
}

export interface SchemaError {
  instancePath: string;
  message?: string;
}

export interface CompiledSchema<T> {
  validate: (data: unknown) => data is T;
  getErrors: () => SchemaError[] | null;
}

export function compileSchema<T>(schema: Record<string, unknown>): CompiledSchema<T> {
  const fn = ajv.compile<T>(schema);
  return {
    validate: (data: unknown): data is T => fn(data),
    getErrors: () => (fn.errors ?? null) as SchemaError[] | null,
  };
}
