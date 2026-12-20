import { compileSchema, type CompiledSchema, type Guest, type SolveRequest } from '@vivaha/shared';
import { HttpError } from './errors';

const categorySchema = { type: 'string', enum: ['family', 'relatives', 'friends', 'vip'] };
const rsvpSchema = { type: 'string', enum: ['confirmed', 'pending', 'cancelled'] };
const idArraySchema = { type: 'array', items: { type: 'string', minLength: 1 } };

const guestSchema = {
  type: 'object',
  required: [
    'id',
    'name',
    'age',
    'category',
    'groupId',
    'rsvp',
    'wheelchair',
    'medical',
    'pregnant',
    'wantsWarm',
    'vip',
    'hostFamily',
    'cannotSitWith',
    'mustSitWith',
  ],
  additionalProperties: false,
  properties: {
    id: { type: 'string', minLength: 1, maxLength: 64 },
    name: { type: 'string', minLength: 1, maxLength: 120 },
    age: { type: 'integer', minimum: 0, maximum: 110 },
    category: categorySchema,
    groupId: { anyOf: [{ type: 'string', minLength: 1 }, { type: 'null' }] },
    rsvp: rsvpSchema,
    rsvpAt: { type: 'string' },
    wheelchair: { type: 'boolean' },
    medical: { type: 'boolean' },
    pregnant: { type: 'boolean' },
    wantsWarm: { type: 'boolean' },
    vip: { type: 'boolean' },
    hostFamily: { type: 'boolean' },
    cannotSitWith: idArraySchema,
    mustSitWith: idArraySchema,
    shareToken: { type: 'string' },
    pinned: {
      type: 'object',
      required: ['tableId'],
      properties: {
        tableId: { type: 'string', minLength: 1 },
        seatIndex: { type: 'integer', minimum: 0, maximum: 9 },
      },
    },
  },
};

const newPartyGuestSchema = {
  type: 'object',
  required: ['name', 'age', 'category', 'groupId', 'wheelchair', 'medical', 'pregnant', 'wantsWarm', 'vip', 'hostFamily', 'cannotSitWith', 'mustSitWith'],
  additionalProperties: false,
  properties: {
    name: { type: 'string', minLength: 1 },
    age: { type: 'integer', minimum: 0, maximum: 110 },
    category: categorySchema,
    groupId: { anyOf: [{ type: 'string', minLength: 1 }, { type: 'null' }] },
    wheelchair: { type: 'boolean' },
    medical: { type: 'boolean' },
    pregnant: { type: 'boolean' },
    wantsWarm: { type: 'boolean' },
    vip: { type: 'boolean' },
    hostFamily: { type: 'boolean' },
    cannotSitWith: idArraySchema,
    mustSitWith: idArraySchema,
  },
};

export interface CreateEventBody {
  name: string;
  demo?: boolean;
  closedTables?: string[];
}

export interface PutGuestsBody {
  guests: unknown[];
}

export interface OverrideBody {
  guestId: string;
  tableId: string;
  seatIndex: number;
}

const checkCreateEvent: CompiledSchema<CreateEventBody> = compileSchema({
  type: 'object',
  required: ['name'],
  additionalProperties: false,
  properties: {
    name: { type: 'string', minLength: 1, maxLength: 120 },
    demo: { type: 'boolean' },
    closedTables: { type: 'array', items: { type: 'string', pattern: '^T\\d{2}$' }, maxItems: 40 },
  },
});

const checkPutGuestsEnvelope: CompiledSchema<PutGuestsBody> = compileSchema({
  type: 'object',
  required: ['guests'],
  additionalProperties: false,
  properties: {
    guests: { type: 'array', maxItems: 400 },
  },
});

const checkGuestRow: CompiledSchema<Guest> = compileSchema(guestSchema);

const checkGuestPatch: CompiledSchema<Partial<Guest>> = compileSchema({
  type: 'object',
  additionalProperties: false,
  properties: {
    name: { type: 'string', minLength: 1, maxLength: 120 },
    age: { type: 'integer', minimum: 0, maximum: 110 },
    category: categorySchema,
    groupId: { anyOf: [{ type: 'string', minLength: 1 }, { type: 'null' }] },
    rsvp: rsvpSchema,
    wheelchair: { type: 'boolean' },
    medical: { type: 'boolean' },
    pregnant: { type: 'boolean' },
    wantsWarm: { type: 'boolean' },
    vip: { type: 'boolean' },
    hostFamily: { type: 'boolean' },
    cannotSitWith: idArraySchema,
    mustSitWith: idArraySchema,
    pinned: {
      anyOf: [
        {
          type: 'object',
          required: ['tableId'],
          properties: {
            tableId: { type: 'string', minLength: 1 },
            seatIndex: { type: 'integer', minimum: 0, maximum: 9 },
          },
        },
        { type: 'null' },
      ],
    },
  },
});

const checkStartSolve: CompiledSchema<SolveRequest> = compileSchema({
  type: 'object',
  required: ['mode'],
  additionalProperties: false,
  properties: {
    mode: { type: 'string', enum: ['full', 'incremental'] },
    seed: { type: 'integer' },
    baselinePlanId: { type: 'string', minLength: 1 },
    lockedGuestIds: idArraySchema,
    maxMoves: { type: 'integer', minimum: 1, maximum: 400 },
    weights: {
      type: 'object',
      additionalProperties: false,
      properties: {
        warmth: { type: 'object', additionalProperties: false, properties: { P0: { type: 'number', minimum: 0, maximum: 1000 }, P1: { type: 'number', minimum: 0, maximum: 1000 }, P2: { type: 'number', minimum: 0, maximum: 1000 }, P3: { type: 'number', minimum: 0, maximum: 1000 } } },
        draught: { type: 'object', additionalProperties: false, properties: { P0: { type: 'number', minimum: 0, maximum: 1000 }, P1: { type: 'number', minimum: 0, maximum: 1000 } } },
        view: { type: 'object', additionalProperties: false, properties: { P0: { type: 'number', minimum: 0, maximum: 1000 }, P1: { type: 'number', minimum: 0, maximum: 1000 }, vip: { type: 'number', minimum: 0, maximum: 1000 }, other: { type: 'number', minimum: 0, maximum: 1000 } } },
        cohesion: { type: 'object', additionalProperties: false, properties: { split: { type: 'number', minimum: 0, maximum: 2000 }, far: { type: 'number', minimum: 0, maximum: 2000 } } },
        zone: { type: 'number', minimum: 0, maximum: 1000 },
        apart: { type: 'number', minimum: 0, maximum: 1000 },
        stability: { type: 'object', additionalProperties: false, properties: { perMove: { type: 'number', minimum: 0, maximum: 1000 }, p0Multiplier: { type: 'number', minimum: 0, maximum: 50 }, p1Multiplier: { type: 'number', minimum: 0, maximum: 50 }, fullResolve: { type: 'number', minimum: 0, maximum: 1000 } } },
        annealing: {
          type: 'object',
          additionalProperties: false,
          properties: {
            t0: { type: 'number', minimum: 0.1, maximum: 1000 },
            t1: { type: 'number', minimum: 0.001, maximum: 100 },
            iterations: { type: 'integer', minimum: 1, maximum: 300000 },
            timeLimitMs: { type: 'integer', minimum: 50, maximum: 10000 },
            restarts: { type: 'integer', minimum: 1, maximum: 5 },
          },
        },
        seat: { type: 'object', additionalProperties: false, properties: { backTurnedPenalty: { type: 'number', minimum: 0, maximum: 1000 }, aisleBonus: { type: 'number', minimum: 0, maximum: 1000 }, adjacentBonus: { type: 'number', minimum: 0, maximum: 1000 } } },
      },
    },
    delta: {
      type: 'object',
      required: ['addParties', 'removeGuestIds', 'resize'],
      additionalProperties: false,
      properties: {
        addParties: {
          type: 'array',
          items: {
            type: 'object',
            required: ['groupId', 'guests'],
            properties: {
              groupId: { type: 'string', minLength: 1 },
              guests: { type: 'array', items: newPartyGuestSchema },
            },
          },
        },
        removeGuestIds: idArraySchema,
        resize: {
          type: 'array',
          items: {
            type: 'object',
            required: ['groupId', 'newSize'],
            properties: {
              groupId: { type: 'string', minLength: 1 },
              newSize: { type: 'integer', minimum: 0, maximum: 40 },
            },
          },
        },
      },
    },
  },
});

const checkOverride: CompiledSchema<OverrideBody> = compileSchema({
  type: 'object',
  required: ['guestId', 'tableId', 'seatIndex'],
  additionalProperties: false,
  properties: {
    guestId: { type: 'string', minLength: 1 },
    tableId: { type: 'string', pattern: '^T\\d{2}$' },
    seatIndex: { type: 'integer', minimum: 0, maximum: 9 },
  },
});

function assertValid<T>(schema: CompiledSchema<T>, data: unknown, label: string): T {
  if (!schema.validate(data)) {
    throw new HttpError(400, 'VALIDATION_ERROR', `Invalid ${label}`, schema.getErrors());
  }
  return data;
}

export const assertCreateEventBody = (d: unknown): CreateEventBody =>
  assertValid(checkCreateEvent, d, 'event payload');

export const assertGuestPatchBody = (d: unknown): Partial<Guest> =>
  assertValid(checkGuestPatch, d, 'guest update');

export const assertStartSolveBody = (d: unknown): SolveRequest => {
  const parsed = assertValid(checkStartSolve, d, 'solve request');
  if (parsed.mode === 'incremental' && (!parsed.baselinePlanId || !parsed.delta)) {
    throw new HttpError(
      400,
      'VALIDATION_ERROR',
      'Incremental mode requires baselinePlanId and delta',
    );
  }
  return parsed;
};

export const assertOverrideBody = (d: unknown): OverrideBody =>
  assertValid(checkOverride, d, 'override request');

export interface RejectedGuestRow {
  row: number;
  id: string;
  reason: string;
}

export function validateGuestBatch(
  body: unknown,
  existingIds: Set<string>,
): { valid: Guest[]; rejected: RejectedGuestRow[] } {
  const env = assertValid(checkPutGuestsEnvelope, body, 'guests batch');
  const firstPass: Array<{ row: number; guest: Guest }> = [];
  const rejected: RejectedGuestRow[] = [];
  const batchIds = new Set<string>();

  env.guests.forEach((raw, idx) => {
    const row = idx + 1;
    const rawId =
      raw && typeof raw === 'object' && 'id' in raw && typeof (raw as { id?: unknown }).id === 'string'
        ? (raw as { id: string }).id
        : `row-${row}`;
    if (!checkGuestRow.validate(raw)) {
      const msg = (checkGuestRow.getErrors() ?? [])
        .map((e) => `${e.instancePath || 'guest'} ${e.message ?? ''}`.trim())
        .join('; ');
      rejected.push({ row, id: rawId, reason: msg || 'Schema validation failed' });
      return;
    }
    if (batchIds.has(raw.id)) {
      rejected.push({ row, id: raw.id, reason: `Duplicate id ${raw.id} in batch` });
      return;
    }
    batchIds.add(raw.id);
    firstPass.push({ row, guest: raw });
  });

  let candidates = firstPass;
  let changed = true;
  while (changed) {
    changed = false;
    const knownIds = new Set<string>([...existingIds, ...candidates.map((c) => c.guest.id)]);
    const nextCandidates: Array<{ row: number; guest: Guest }> = [];
    for (const entry of candidates) {
      const missingRef = [...entry.guest.cannotSitWith, ...entry.guest.mustSitWith].find(
        (ref) => !knownIds.has(ref),
      );
      if (missingRef) {
        rejected.push({
          row: entry.row,
          id: entry.guest.id,
          reason: `Referenced guest ${missingRef} does not exist`,
        });
        changed = true;
      } else {
        nextCandidates.push(entry);
      }
    }
    candidates = nextCandidates;
  }

  return { valid: candidates.map((c) => c.guest), rejected };
}
