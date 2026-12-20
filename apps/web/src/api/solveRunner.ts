import type { Delta, Guest, HallConfig, SolveRequest, Weights } from '@vivaha/shared';
import { vivahaActions } from '../state/actions';
import { useVivahaStore } from '../state/store';
import {
  createApiClient,
  HttpApiClient,
  mapApiError,
  POLL_INTERVAL_MS,
  pollPlanStatus,
  SERVER_UNREACHABLE_MESSAGE,
} from './client';
import type { RepairSummary, VivahaApiClient } from './types';

export interface ToastNotice {
  message: string;
  tone?: 'info' | 'success' | 'warning' | 'danger';
  actionLabel?: string;
  onAction?: () => void;
}

export interface SolveCallbacks {
  onToast: (notice: string | ToastNotice) => void;
  onElapsed: (ms: number) => void;
  onRepairSummary: (summary: RepairSummary | null) => void;
}

/** Orchestrates full solve and incremental repair against VivahaApiClient with 700 ms HTTP polling. */
export class SolveRunner {
  private readonly hallConfig: HallConfig;
  private readonly weights: Weights;
  private api: VivahaApiClient;
  private readonly callbacks: SolveCallbacks;
  private eventId: string | null = null;
  private abortController: AbortController | null = null;
  private activeRunId = 0;
  private lastFailedAction: (() => Promise<unknown>) | null = null;

  constructor(
    hallConfig: HallConfig,
    weights: Weights,
    callbacks: SolveCallbacks,
    forceMock?: boolean,
  ) {
    this.hallConfig = hallConfig;
    this.weights = weights;
    this.api = createApiClient(hallConfig, weights, undefined, forceMock);
    this.callbacks = callbacks;
  }

  setMockMode(forceMock: boolean): void {
    this.cancel();
    this.eventId = null;
    this.api = createApiClient(this.hallConfig, this.weights, undefined, forceMock);
  }

  cancel(): void {
    this.activeRunId++;
    this.abortController?.abort();
    this.abortController = null;
    useVivahaStore.getState().setSolve({ status: 'idle' });
  }

  async retryLast(): Promise<void> {
    if (this.lastFailedAction) {
      await this.lastFailedAction();
    } else {
      await this.runFullSolve();
    }
  }

  async runFullSolve(): Promise<void> {
    const st = useVivahaStore.getState();
    const guestList = Object.values(st.guests);
    const confirmedCount = guestList.filter((g) => g.rsvp === 'confirmed').length;
    if (confirmedCount === 0) {
      this.callbacks.onToast('No confirmed guests to place');
      return;
    }
    this.lastFailedAction = () => this.runFullSolve();
    this.callbacks.onRepairSummary(null);
    await this.executePlanRequest(
      { mode: 'full', seed: 1 },
      guestList,
      st.event?.closedTables ?? [],
      `Solving seating for ${confirmedCount} guests`,
    );
  }

  async runRepair(delta: Delta): Promise<RepairSummary | null> {
    const st = useVivahaStore.getState();
    if (!st.plan || st.plan.status === 'INFEASIBLE') {
      this.callbacks.onToast('Solve seating first before adding a late RSVP');
      return null;
    }
    this.lastFailedAction = () => this.runRepair(delta);
    const guestList = Object.values(st.guests);
    const lockedIds = guestList
      .filter((g) => g.age >= 75 || g.medical || Boolean(g.pinned))
      .map((g) => g.id);

    const req: SolveRequest = {
      mode: 'incremental',
      baselinePlanId: st.plan.planId,
      delta,
      lockedGuestIds: lockedIds,
      maxMoves: 10,
      seed: st.plan.seed,
    };
    return this.executePlanRequest(
      req,
      guestList,
      st.event?.closedTables ?? [],
      'Running late RSVP repair',
      delta,
    );
  }

  private async ensureSyncedEvent(guests: Guest[], closedTables: string[]): Promise<string> {
    const name = useVivahaStore.getState().event?.name ?? 'Sharma wedding, 18 Dec';
    if (!this.eventId) {
      const created = await this.api.createEvent({ name, closedTables });
      this.eventId = created.eventId;
    }
    this.api.setClosedTables?.(this.eventId, closedTables);
    await this.api.upsertGuests(this.eventId, guests);
    return this.eventId;
  }

  private notifyRetryFailure(errorMsg?: string): void {
    useVivahaStore.getState().setSolve({ status: 'failed', error: errorMsg });
    this.callbacks.onToast({
      message: errorMsg && errorMsg !== SERVER_UNREACHABLE_MESSAGE ? errorMsg : SERVER_UNREACHABLE_MESSAGE,
      tone: 'danger',
      actionLabel: 'Try again',
      onAction: () => {
        void this.retryLast();
      },
    });
  }

  private async executePlanRequest(
    req: SolveRequest,
    guests: Guest[],
    closedTables: string[],
    startMsg: string,
    delta?: Delta,
  ): Promise<RepairSummary | null> {
    const runId = ++this.activeRunId;
    this.abortController?.abort();
    const ac = new AbortController();
    this.abortController = ac;

    const t0 = performance.now();
    this.callbacks.onElapsed(0);
    this.callbacks.onToast({ message: startMsg, tone: 'info' });
    useVivahaStore.getState().setSolve({ status: 'running', stage: 'Validate', progress: 15 });

    const ticker = setInterval(() => {
      if (!ac.signal.aborted && this.activeRunId === runId) {
        this.callbacks.onElapsed(performance.now() - t0);
      }
    }, 100);

    try {
      const eventId = await this.ensureSyncedEvent(guests, closedTables);
      const { planId } = await this.api.startSolve(eventId, req);
      const pollMs = this.api instanceof HttpApiClient ? POLL_INTERVAL_MS : 120;

      const status = await pollPlanStatus(
        this.api,
        eventId,
        planId,
        {
          onProgress: (s) => {
            if (ac.signal.aborted || this.activeRunId !== runId) return;
            this.callbacks.onElapsed(performance.now() - t0);
            if (s.status === 'RUNNING') {
              useVivahaStore.getState().setSolve({
                status: 'running',
                stage: s.stage,
                progress: s.progress,
              });
            }
          },
        },
        pollMs,
        ac.signal,
      );

      if (ac.signal.aborted || this.activeRunId !== runId) return null;

      if (status.status === 'FAILED') {
        this.notifyRetryFailure(status.error);
        return null;
      }

      const fullPlan = await this.api.getPlanAssignments(eventId, planId);
      if (ac.signal.aborted || this.activeRunId !== runId) return null;

      if (fullPlan.status === 'INFEASIBLE') {
        const msg = fullPlan.infeasibleReasons?.[0] ?? 'This wedding does not fit as entered';
        useVivahaStore.getState().setSolve({
          status: 'infeasible',
          error: msg,
        });
        vivahaActions.setPlan(fullPlan);
        this.callbacks.onToast({ message: msg, tone: 'danger' });
        return null;
      }

      const updated = await this.api.getEvent(eventId);
      const nextMap: Record<string, Guest> = {};
      for (const g of updated.guests) nextMap[g.id] = g;
      useVivahaStore.getState().setGuests(nextMap);

      vivahaActions.setPlan(fullPlan);
      useVivahaStore.getState().setSolve({ status: 'succeeded', stage: 'Save', progress: 100 });
      this.lastFailedAction = null;

      if (req.mode === 'incremental' && status.repairSummary) {
        this.callbacks.onRepairSummary(status.repairSummary);
        const addedCount = delta?.addParties.reduce((s, p) => s + p.guests.length, 0) ?? 0;
        const movedCount = status.repairSummary.movedGuests.length;
        this.callbacks.onToast({
          message: `Repair finished. ${addedCount} seated, ${movedCount} moved`,
          tone: 'success',
        });
        return status.repairSummary;
      }

      const conflictText =
        fullPlan.violations.length === 0 ? 'no conflicts' : `${fullPlan.violations.length} conflicts`;
      this.callbacks.onToast({
        message: `Seating solved. ${fullPlan.stats.assigned} guests seated, ${conflictText}`,
        tone: 'success',
      });
      return null;
    } catch (err) {
      if (ac.signal.aborted || this.activeRunId !== runId) return null;
      const mapped = mapApiError(err);
      this.notifyRetryFailure(mapped.userMessage);
      return null;
    } finally {
      clearInterval(ticker);
    }
  }
}
