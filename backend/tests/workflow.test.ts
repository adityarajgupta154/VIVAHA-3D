import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  parseHallConfig,
  parseWeights,
  type Delta,
  type Guest,
} from '@vivaha/shared';
import { MemoryTableAdapter, VivahaRepo } from '../src/repo';
import {
  handleCheckConstraints,
  handleComputeSeatScores,
  handlePersistPlan,
  handleRepair,
  handleSolve,
  handleValidateInput,
} from '../src/handlers';

const hallConfig = parseHallConfig(
  readFileSync(new URL('../../config/hall.config.yaml', import.meta.url), 'utf8'),
);
const weights = parseWeights(
  readFileSync(new URL('../../config/weights.yaml', import.meta.url), 'utf8'),
);
const demoEvent = JSON.parse(
  readFileSync(new URL('../../data/demo-event.json', import.meta.url), 'utf8'),
) as { guests: Guest[] };
const late01 = JSON.parse(
  readFileSync(new URL('../../data/deltas/late-01.json', import.meta.url), 'utf8'),
) as Delta;
const infeasible01 = JSON.parse(
  readFileSync(new URL('../../data/deltas/infeasible-01.json', import.meta.url), 'utf8'),
) as Delta;

// Minimal YAML parser supporting block sequences of mappings for ASL & SAM verification
interface YamlLine {
  indent: number;
  text: string;
}

function splitFlow(body: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  let sq = false;
  let dq = false;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === "'" && !dq) sq = !sq;
    else if (ch === '"' && !sq) dq = !dq;
    else if (!sq && !dq) {
      if (ch === '{' || ch === '[') depth++;
      else if (ch === '}' || ch === ']') depth--;
      else if (ch === ',' && depth === 0) {
        out.push(body.slice(start, i));
        start = i + 1;
      }
    }
  }
  const tail = body.slice(start).trim();
  if (tail) out.push(tail);
  return out;
}

function parseScalar(raw: string): unknown {
  const s = raw.trim();
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (s === 'null' || s === '~') return null;
  if ((s.startsWith("'") && s.endsWith("'")) || (s.startsWith('"') && s.endsWith('"'))) {
    return s.slice(1, -1);
  }
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  return s;
}

function parseVal(raw: string): unknown {
  const s = raw.trim();
  if (s.startsWith('{') && s.endsWith('}')) {
    const obj: Record<string, unknown> = {};
    for (const part of splitFlow(s.slice(1, -1))) {
      const colon = part.indexOf(':');
      const k = part.slice(0, colon).trim();
      obj[k] = parseVal(part.slice(colon + 1));
    }
    return obj;
  }
  if (s.startsWith('[') && s.endsWith(']')) {
    const inner = s.slice(1, -1).trim();
    return inner ? splitFlow(inner).map((item) => parseVal(item)) : [];
  }
  return parseScalar(s);
}

function stripYamlComment(line: string): string {
  let sq = false;
  let dq = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === "'" && !dq) sq = !sq;
    else if (ch === '"' && !sq) dq = !dq;
    else if (ch === '#' && !sq && !dq && (i === 0 || /\s/.test(line[i - 1]))) {
      return line.slice(0, i);
    }
  }
  return line;
}

function tokenizeYaml(src: string): YamlLine[] {
  const lines: YamlLine[] = [];
  for (const raw of src.split(/\r?\n/)) {
    const clean = stripYamlComment(raw).replace(/\s+$/, '');
    if (!clean.trim()) continue;
    lines.push({ indent: clean.length - clean.trimStart().length, text: clean.trimStart() });
  }
  return lines;
}

function parseYamlTree(lines: YamlLine[], idx: number, indent: number): [unknown, number] {
  if (idx >= lines.length) return [{}, idx];
  if (lines[idx].text.startsWith('- ')) {
    const arr: unknown[] = [];
    let i = idx;
    while (i < lines.length && lines[i].indent === indent && lines[i].text.startsWith('- ')) {
      const rest = lines[i].text.slice(2).trim();
      if (!rest) {
        const [child, next] = parseYamlTree(lines, i + 1, lines[i + 1].indent);
        arr.push(child);
        i = next;
      } else if (rest.includes(':') && !rest.startsWith('{') && !rest.startsWith('[')) {
        const synthetic: YamlLine[] = [{ indent: indent + 2, text: rest }];
        let j = i + 1;
        while (j < lines.length && lines[j].indent > indent) {
          synthetic.push(lines[j]);
          j++;
        }
        const [obj] = parseYamlTree(synthetic, 0, indent + 2);
        arr.push(obj);
        i = j;
      } else {
        arr.push(parseVal(rest));
        i++;
      }
    }
    return [arr, i];
  }

  const obj: Record<string, unknown> = {};
  let i = idx;
  while (i < lines.length && lines[i].indent === indent && !lines[i].text.startsWith('- ')) {
    const line = lines[i].text;
    const colon = line.indexOf(':');
    const key = line.slice(0, colon).trim();
    const rest = line.slice(colon + 1).trim();
    if (rest) {
      obj[key] = parseVal(rest);
      i++;
    } else if (i + 1 < lines.length && lines[i + 1].indent > indent) {
      const [child, next] = parseYamlTree(lines, i + 1, lines[i + 1].indent);
      obj[key] = child;
      i = next;
    } else {
      obj[key] = null;
      i++;
    }
  }
  return [obj, i];
}

function getPath(obj: Record<string, unknown>, path: string): unknown {
  const parts = path.replace(/^\$\./, '').split('.');
  let cur: unknown = obj;
  for (const p of parts) {
    if (!cur || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[p];
  }
  return cur;
}

function setPath(obj: Record<string, unknown>, path: string, val: unknown): void {
  const parts = path.replace(/^\$\./, '').split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const k = parts[i];
    if (!cur[k] || typeof cur[k] !== 'object') cur[k] = {};
    cur = cur[k] as Record<string, unknown>;
  }
  cur[parts[parts.length - 1]] = val;
}

function evalRule(state: Record<string, unknown>, rule: Record<string, unknown>): boolean {
  if (Array.isArray(rule.And)) {
    return (rule.And as Array<Record<string, unknown>>).every((sub) => evalRule(state, sub));
  }
  const val = getPath(state, String(rule.Variable));
  if ('BooleanEquals' in rule) return val === rule.BooleanEquals;
  if ('StringEquals' in rule) return val === rule.StringEquals;
  if ('NumericEquals' in rule) return val === rule.NumericEquals;
  if ('NumericGreaterThan' in rule) return typeof val === 'number' && val > Number(rule.NumericGreaterThan);
  if ('NumericLessThan' in rule) return typeof val === 'number' && val < Number(rule.NumericLessThan);
  return false;
}

function evalParams(state: Record<string, unknown>, params: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(params)) {
    if (k.endsWith('.$')) {
      const name = k.slice(0, -2);
      const expr = String(v);
      const addMatch = expr.match(/^States\.MathAdd\(([^,]+),\s*(-?\d+)\)$/);
      if (addMatch) {
        out[name] = Number(getPath(state, addMatch[1].trim())) + Number(addMatch[2]);
      } else {
        out[name] = getPath(state, expr);
      }
    } else {
      out[k] = v;
    }
  }
  return out;
}

type TaskRunner = (resource: string, input: Record<string, unknown>) => Promise<unknown>;

async function runAsl(
  asl: Record<string, unknown>,
  initial: Record<string, unknown>,
  runner: TaskRunner,
): Promise<{ visited: string[]; terminalState: Record<string, unknown> }> {
  const states = asl.States as Record<string, Record<string, unknown>>;
  let currentName = String(asl.StartAt);
  let state = structuredClone(initial);
  const visited: string[] = [];

  for (let steps = 0; steps < 40; steps++) {
    visited.push(currentName);
    const def = states[currentName];
    if (!def) throw new Error(`Missing ASL state ${currentName}`);

    if (def.Type === 'Choice') {
      const choices = def.Choices as Array<Record<string, unknown>>;
      const matched = choices.find((c) => evalRule(state, c));
      currentName = String(matched ? matched.Next : def.Default);
      continue;
    }

    if (def.Type === 'Pass') {
      state = evalParams(state, def.Parameters as Record<string, unknown>);
      currentName = String(def.Next);
      continue;
    }

    if (def.Type === 'Task') {
      const input = def.Parameters
        ? evalParams(state, def.Parameters as Record<string, unknown>)
        : state;
      try {
        const res = await runner(String(def.Resource), input);
        if (typeof def.ResultPath === 'string') {
          setPath(state, def.ResultPath, res);
        } else if (res && typeof res === 'object') {
          state = res as Record<string, unknown>;
        }
        if (def.End === true) return { visited, terminalState: state };
        currentName = String(def.Next);
      } catch (err) {
        const catches = (def.Catch as Array<Record<string, unknown>> | undefined) ?? [];
        const c = catches.find((entry) =>
          (entry.ErrorEquals as string[]).includes('States.ALL'),
        );
        if (!c) throw err;
        if (typeof c.ResultPath === 'string') {
          setPath(state, c.ResultPath, {
            Error: 'HandledError',
            Cause: err instanceof Error ? err.message : String(err),
          });
        }
        currentName = String(c.Next);
      }
      continue;
    }

    throw new Error(`Unsupported state type ${String(def.Type)}`);
  }
  throw new Error('Workflow exceeded max transitions');
}

async function setupSeededEvent(delta?: Delta, mode: 'full' | 'incremental' = 'full') {
  const repo = new VivahaRepo(new MemoryTableAdapter());
  const eventId = 'evt-wf';
  await repo.createEvent({
    eventId,
    name: 'Sharma wedding',
    hallConfigHash: 'h1',
    hallConfig,
    weights,
    closedTables: [],
    createdAt: new Date().toISOString(),
  });
  await repo.upsertGuests(eventId, demoEvent.guests);

  let baselinePlanId: string | undefined;
  if (mode === 'incremental') {
    baselinePlanId = 'plan-base';
    await repo.putPlanReq(eventId, baselinePlanId, { mode: 'full', seed: 1 });
    await repo.putPlanMeta({
      planId: baselinePlanId,
      eventId,
      status: 'RUNNING',
      mode: 'full',
      seed: 1,
      score: { total: 0, breakdown: {} },
      stats: { guests: 400, tables: 40, seatsPerTable: 10, assigned: 0, emptySeats: 0 },
      createdAt: new Date().toISOString(),
    });
    await handleSolve({ eventId, planId: baselinePlanId, mode: 'full', seed: 1, attempt: 0 }, { repo, log: () => {} });
    await handlePersistPlan({ eventId, planId: baselinePlanId, outcome: 'SUCCEEDED' }, { repo, log: () => {} });
  }

  const planId = `plan-${mode}`;
  await repo.putPlanReq(eventId, planId, {
    mode,
    seed: 1,
    baselinePlanId,
    delta,
    maxMoves: 10,
  });
  await repo.putPlanMeta({
    planId,
    eventId,
    status: 'RUNNING',
    mode,
    seed: 1,
    stage: 'Validate',
    progress: 5,
    baselinePlanId,
    score: { total: 0, breakdown: {} },
    stats: { guests: 0, tables: 40, seatsPerTable: 10, assigned: 0, emptySeats: 0 },
    createdAt: new Date().toISOString(),
  });
  return { repo, eventId, planId };
}

describe('Task 26 Step Functions workflow (PRD 8.1, 8.3, 8.4, 8.8)', () => {
  it('defines exact PRD 8.4 states and wires SeatingWorkflow into template.yaml cleanly', () => {
    const aslSrc = readFileSync(new URL('../statemachine/seating.asl.yaml', import.meta.url), 'utf8');
    expect(aslSrc).toContain('validation and scores');
    const [asl] = parseYamlTree(tokenizeYaml(aslSrc), 0, 0) as [Record<string, unknown>, number];
    expect(asl.StartAt).toBe('ValidateInput');
    const states = Object.keys(asl.States as Record<string, unknown>);
    expect(states).toEqual([
      'ValidateInput',
      'IsInputValid',
      'ComputeSeatScores',
      'SelectMode',
      'FullSolve',
      'IncrementalRepair',
      'CheckConstraints',
      'IsFeasible',
      'Reseed',
      'PersistPlan',
      'MarkInfeasible',
      'MarkFailed',
    ]);

    const tplSrc = readFileSync(new URL('../template.yaml', import.meta.url), 'utf8');
    expect(tplSrc).toContain('SeatingWorkflow:');
    expect(tplSrc).toContain('DefinitionUri: statemachine/seating.asl.yaml');
    expect(tplSrc).toContain('ValidateInputArn: !GetAtt ValidateInputFn.Arn');
    expect(tplSrc).toContain('ComputeSeatScoresArn: !GetAtt ComputeSeatScoresFn.Arn');
    expect(tplSrc).toContain('SolveArn: !GetAtt SolveFn.Arn');
    expect(tplSrc).toContain('RepairArn: !GetAtt RepairFn.Arn');
    expect(tplSrc).toContain('CheckConstraintsArn: !GetAtt CheckConstraintsFn.Arn');
    expect(tplSrc).toContain('PersistPlanArn: !GetAtt PersistPlanFn.Arn');
    expect(tplSrc).toContain('StepFunctionsExecutionPolicy');
    expect(tplSrc).toContain('StateMachineArn:');
  });

  it('executes full, late-01 incremental, infeasible-01, Reseed (3 attempts), and MarkFailed branches accurately', async () => {
    const aslSrc = readFileSync(new URL('../statemachine/seating.asl.yaml', import.meta.url), 'utf8');
    const [asl] = parseYamlTree(tokenizeYaml(aslSrc), 0, 0) as [Record<string, unknown>, number];
    const nopLog = () => {};

    const makeRunner = (repo: VivahaRepo, overrideCheck?: () => Promise<{ hardViolations: number }>, throwOnSolve?: boolean): TaskRunner =>
      async (resource, input) => {
        const p = input as { eventId: string; planId: string; mode: 'full' | 'incremental'; seed: number; attempt: number; outcome?: 'SUCCEEDED' | 'INFEASIBLE' | 'FAILED'; error?: unknown };
        if (resource === '${ValidateInputArn}') return handleValidateInput(p, { repo, log: nopLog });
        if (resource === '${ComputeSeatScoresArn}') return handleComputeSeatScores(p, { repo, log: nopLog });
        if (resource === '${SolveArn}') {
          if (throwOnSolve) throw new Error('Simulated solver crash');
          return handleSolve(p, { repo, log: nopLog });
        }
        if (resource === '${RepairArn}') return handleRepair(p, { repo, log: nopLog });
        if (resource === '${CheckConstraintsArn}') {
          return overrideCheck ? overrideCheck() : handleCheckConstraints(p, { repo, log: nopLog });
        }
        if (resource === '${PersistPlanArn}') {
          return handlePersistPlan(
            { eventId: p.eventId, planId: p.planId, outcome: p.outcome ?? 'SUCCEEDED', error: p.error },
            { repo, log: nopLog },
          );
        }
        throw new Error(`Unknown resource ${resource}`);
      };

    // 1. late-01 takes IncrementalRepair -> CheckConstraints -> PersistPlan
    const lateCtx = await setupSeededEvent(late01, 'incremental');
    const lateRun = await runAsl(
      asl,
      { eventId: lateCtx.eventId, planId: lateCtx.planId, mode: 'incremental', seed: 1, attempt: 0 },
      makeRunner(lateCtx.repo),
    );
    expect(lateRun.visited).toEqual([
      'ValidateInput',
      'IsInputValid',
      'ComputeSeatScores',
      'SelectMode',
      'IncrementalRepair',
      'CheckConstraints',
      'IsFeasible',
      'PersistPlan',
    ]);
    const lateMeta = await lateCtx.repo.getPlanMeta(lateCtx.eventId, lateCtx.planId);
    expect(lateMeta?.status).toBe('SUCCEEDED');
    expect(lateMeta?.stage).toBe('Save');
    expect(lateMeta?.progress).toBe(100);
    expect((await lateCtx.repo.listGuests(lateCtx.eventId)).length).toBe(406);

    // 2. infeasible-01 branches IsInputValid -> MarkInfeasible
    const infCtx = await setupSeededEvent(infeasible01, 'incremental');
    const infRun = await runAsl(
      asl,
      { eventId: infCtx.eventId, planId: infCtx.planId, mode: 'incremental', seed: 1, attempt: 0 },
      makeRunner(infCtx.repo),
    );
    expect(infRun.visited).toEqual(['ValidateInput', 'IsInputValid', 'MarkInfeasible']);
    const infMeta = await infCtx.repo.getPlanMeta(infCtx.eventId, infCtx.planId);
    expect(infMeta?.status).toBe('INFEASIBLE');
    expect(infMeta?.progress).toBe(100);
    expect((await infCtx.repo.getFullPlan(infCtx.eventId, infCtx.planId))?.assignments).toEqual([]);

    // 3. Reseed loops attempt 0 -> 1 -> 2 -> 3 adding 7919 to seed and dropping validation/scores, then MarkInfeasible
    const resCtx = await setupSeededEvent(undefined, 'full');
    const seenSeeds: number[] = [];
    const baseRunner = makeRunner(resCtx.repo, async () => ({ hardViolations: 1 }));
    const resRun = await runAsl(
      asl,
      { eventId: resCtx.eventId, planId: resCtx.planId, mode: 'full', seed: 1, attempt: 0 },
      async (resource, input) => {
        if (resource === '${SolveArn}') {
          seenSeeds.push(Number(input.seed));
          if (seenSeeds.length > 1) {
            expect(input.validation).toBeUndefined();
            expect(input.scores).toBeUndefined();
          }
        }
        return baseRunner(resource, input);
      },
    );
    expect(seenSeeds).toEqual([1, 7920, 15839, 23758]);
    expect(resRun.visited.filter((s) => s === 'Reseed')).toHaveLength(3);
    expect(resRun.visited[resRun.visited.length - 1]).toBe('MarkInfeasible');

    // 4. Catch States.ALL routes to MarkFailed
    const errCtx = await setupSeededEvent(undefined, 'full');
    const errRun = await runAsl(
      asl,
      { eventId: errCtx.eventId, planId: errCtx.planId, mode: 'full', seed: 1, attempt: 0 },
      makeRunner(errCtx.repo, undefined, true),
    );
    expect(errRun.visited[errRun.visited.length - 1]).toBe('MarkFailed');
    const errMeta = await errCtx.repo.getPlanMeta(errCtx.eventId, errCtx.planId);
    expect(errMeta?.status).toBe('FAILED');
    expect(errMeta?.error).toContain('Simulated solver crash');
  }, 15000);
});
