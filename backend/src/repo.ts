import { createHash, randomBytes } from 'node:crypto';
import type { Guest, HallConfig, Plan, TableDef, Weights } from '@vivaha/shared';
import { compactPlanAssign, expandPlanAssign, MEASURE_BYTES, type CompactAssignDoc } from './compactPlan';
import { loadDefaultConfigs, loadDemoGuests } from './configDefaults';
import { DynamoTableAdapter, MemoryTableAdapter, type TableAdapter, type TableItem } from './tableAdapter';
import type { RepairMetaSummary, StoredPlanReq } from './types';

export { DynamoTableAdapter, MemoryTableAdapter, type TableAdapter, type TableItem };

export interface EventMetaRecord {
  eventId: string;
  name: string;
  hallConfigHash: string;
  hallConfig: HallConfig;
  weights: Weights;
  closedTables: string[];
  createdAt: string;
}

export interface PlanMetaRecord {
  planId: string;
  eventId: string;
  status: Plan['status'];
  mode: Plan['mode'];
  seed: number;
  stage?: string;
  progress?: number;
  baselinePlanId?: string;
  executionArn?: string;
  score: Plan['score'];
  stats: Plan['stats'];
  timeLimited?: boolean;
  infeasibleReasons?: string[];
  repairSummary?: RepairMetaSummary;
  error?: string;
  createdAt: string;
}

export interface CachedScoresRecord {
  configHash: string;
  tables: TableDef[];
  seatScores: Record<string, number[]>;
  warmTables: number;
  createdAt: string;
}

export const pkEvent = (eventId: string): string => `EVENT#${eventId}`;
export const hashConfig = (hall: HallConfig): string =>
  createHash('sha256').update(JSON.stringify(hall)).digest('hex').slice(0, 16);
export const generateShareToken = (): string => randomBytes(16).toString('hex');

/** Single-table DynamoDB repository matching PRD 8.5 PK/SK and GSI1 layout. */
export class VivahaRepo {
  readonly adapter: TableAdapter;

  constructor(adapter: TableAdapter) {
    this.adapter = adapter;
  }

  async createEvent(meta: EventMetaRecord): Promise<void> {
    await this.adapter.put({
      PK: pkEvent(meta.eventId),
      SK: 'META',
      ...meta,
    });
  }

  async getEventMeta(eventId: string): Promise<EventMetaRecord | null> {
    const row = await this.adapter.get(pkEvent(eventId), 'META');
    if (!row) return null;
    return row as unknown as EventMetaRecord;
  }

  async upsertGuests(eventId: string, guests: Guest[]): Promise<Guest[]> {
    const pk = pkEvent(eventId);
    const existingList = await this.listGuests(eventId);
    const existingTokens = new Map(existingList.map((g) => [g.id, g.shareToken]));

    const normalized = guests.map((g) => ({
      ...g,
      shareToken: g.shareToken ?? existingTokens.get(g.id) ?? generateShareToken(),
    }));

    await this.adapter.batchPut(
      normalized.map((g) => ({
        PK: pk,
        SK: `GUEST#${g.id}`,
        GSI1PK: `TOKEN#${g.shareToken}`,
        eventId,
        guest: g,
      })),
    );
    return normalized;
  }

  async getGuest(eventId: string, guestId: string): Promise<Guest | null> {
    const row = await this.adapter.get(pkEvent(eventId), `GUEST#${guestId}`);
    return row ? (row.guest as Guest) : null;
  }

  async listGuests(eventId: string): Promise<Guest[]> {
    const rows = await this.adapter.queryPrefix(pkEvent(eventId), 'GUEST#');
    return rows
      .map((r) => r.guest as Guest)
      .sort((a, b) => a.id.localeCompare(b.id));
  }

  async getGuestByToken(token: string): Promise<{ eventId: string; guest: Guest } | null> {
    const rows = await this.adapter.queryGsi1(`TOKEN#${token}`);
    if (rows.length === 0) return null;
    const r = rows[0];
    return {
      eventId: String(r.eventId ?? String(r.PK).replace(/^EVENT#/, '')),
      guest: r.guest as Guest,
    };
  }

  async putPlanReq(eventId: string, planId: string, req: StoredPlanReq): Promise<void> {
    await this.adapter.put({
      PK: pkEvent(eventId),
      SK: `PLAN#${planId}#REQ`,
      ...req,
    });
  }

  async getPlanReq(eventId: string, planId: string): Promise<StoredPlanReq | null> {
    const row = await this.adapter.get(pkEvent(eventId), `PLAN#${planId}#REQ`);
    return row ? (row as unknown as StoredPlanReq) : null;
  }

  async putPlanMeta(meta: PlanMetaRecord): Promise<void> {
    await this.adapter.put({
      PK: pkEvent(meta.eventId),
      SK: `PLAN#${meta.planId}`,
      ...meta,
    });
  }

  async updatePlanFields(
    eventId: string,
    planId: string,
    patch: Partial<PlanMetaRecord>,
  ): Promise<void> {
    await this.adapter.update(pkEvent(eventId), `PLAN#${planId}`, patch as Record<string, unknown>);
  }

  async getPlanMeta(eventId: string, planId: string): Promise<PlanMetaRecord | null> {
    const row = await this.adapter.get(pkEvent(eventId), `PLAN#${planId}`);
    return row ? (row as unknown as PlanMetaRecord) : null;
  }

  async putPlanAssign(eventId: string, planId: string, plan: Plan): Promise<number> {
    const doc = compactPlanAssign(plan);
    await this.adapter.put({
      PK: pkEvent(eventId),
      SK: `PLAN#${planId}#ASSIGN`,
      ...doc,
    });
    return MEASURE_BYTES(doc);
  }

  async getFullPlan(eventId: string, planId: string): Promise<Plan | null> {
    const meta = await this.getPlanMeta(eventId, planId);
    if (!meta) return null;
    const rawAssign = await this.adapter.get(pkEvent(eventId), `PLAN#${planId}#ASSIGN`);
    if (!rawAssign) {
      return {
        planId: meta.planId,
        eventId: meta.eventId,
        status: meta.status,
        mode: meta.mode,
        seed: meta.seed,
        createdAt: meta.createdAt,
        stage: meta.stage,
        progress: meta.progress,
        assignments: [],
        violations: [],
        score: meta.score,
        scarcity: {
          warmSeats: 0,
          warmDemand: 0,
          byTier: { P0: { guests: 0, warm: 0 }, P1: { guests: 0, warm: 0 }, P2: { guests: 0, warm: 0 }, P3: { guests: 0, warm: 0 } },
        },
        explanations: [],
        stats: meta.stats,
        timeLimited: meta.timeLimited,
        infeasibleReasons: meta.infeasibleReasons,
      };
    }
    const expanded = expandPlanAssign(rawAssign as unknown as CompactAssignDoc);
    return {
      planId: meta.planId,
      eventId: meta.eventId,
      status: meta.status,
      mode: meta.mode,
      seed: meta.seed,
      createdAt: meta.createdAt,
      stage: meta.stage,
      progress: meta.progress,
      ...expanded,
      score: meta.score,
      stats: meta.stats,
      timeLimited: meta.timeLimited,
      infeasibleReasons: meta.infeasibleReasons,
    };
  }

  async getCachedScores(eventId: string, configHash: string): Promise<CachedScoresRecord | null> {
    const row = await this.adapter.get(pkEvent(eventId), `SCORES#${configHash}`);
    return row ? (row as unknown as CachedScoresRecord) : null;
  }

  async putCachedScores(eventId: string, scores: CachedScoresRecord): Promise<void> {
    await this.adapter.put({
      PK: pkEvent(eventId),
      SK: `SCORES#${scores.configHash}`,
      ...scores,
    });
  }
}

let localSingleton: VivahaRepo | null = null;

/** Resolve DynamoDB repository (AWS SDK in Lambda runtime, local seeded memory store under SAM local). */
export async function getDefaultRepo(seedEventId?: string): Promise<VivahaRepo> {
  const tableName = process.env.TABLE_NAME;
  const isSamLocal = process.env.AWS_SAM_LOCAL === 'true';

  if (tableName && !isSamLocal) {
    return new VivahaRepo(new DynamoTableAdapter(tableName));
  }

  if (!localSingleton) {
    localSingleton = new VivahaRepo(new MemoryTableAdapter());
  }

  if (seedEventId && !(await localSingleton.getEventMeta(seedEventId))) {
    const { hallConfig, weights } = loadDefaultConfigs();
    const demoGuests = loadDemoGuests();
    await localSingleton.createEvent({
      eventId: seedEventId,
      name: 'Sharma wedding, 18 Dec',
      hallConfigHash: hashConfig(hallConfig),
      hallConfig,
      weights,
      closedTables: [],
      createdAt: new Date().toISOString(),
    });
    await localSingleton.upsertGuests(seedEventId, demoGuests);
  }
  return localSingleton;
}
