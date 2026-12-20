import { buildTables, type Guest, type HallConfig, type Plan } from '@vivaha/shared';
import { preprocess, validateAssignment } from '@vivaha/solver/browser';
import type { HallEngine } from '../engine/HallEngine';
import type { QualityPresetName } from '../engine/quality';
import type { EngineOverlays, EngineView } from '../engine/types';
import { parseGuestCsv, type InvalidCsvRow } from './csvImport';
import { useVivahaStore } from './store';

let boundEngine: HallEngine | null = null;
let movedTimer: ReturnType<typeof setTimeout> | null = null;

function syncEnginePlan(plan: Plan | null): void {
  const guests = Object.values(useVivahaStore.getState().guests);
  const wcIds = new Set(guests.filter((g) => g.wheelchair).map((g) => g.id));
  boundEngine?.setPlan(plan, wcIds.size > 0 ? wcIds : undefined);
}

function nextGuestId(guests: Record<string, Guest>): string {
  let maxNum = 0;
  for (const id of Object.keys(guests)) {
    const n = Number(id.replace(/^G/, ''));
    if (Number.isFinite(n) && n > maxNum) maxNum = n;
  }
  return `G${String(maxNum + 1).padStart(4, '0')}`;
}

function addSymmetric(list: string[], id: string): string[] {
  return list.includes(id) ? list : [...list, id];
}

function removeSymmetric(list: string[], id: string): string[] {
  return list.filter((x) => x !== id);
}

export interface CsvLoadSummary {
  imported: number;
  invalidRows: InvalidCsvRow[];
  headerError?: string;
}

export const vivahaActions = {
  bindEngine(engine: HallEngine | null): void {
    boundEngine = engine;
  },

  loadGuestRecords(guestsList: Guest[]): void {
    const map: Record<string, Guest> = {};
    for (const g of guestsList) map[g.id] = g;
    useVivahaStore.getState().setGuests(map);
    useVivahaStore.getState().setPlan(null);
    syncEnginePlan(null);
  },

  importGuestCsvText(csvText: string): CsvLoadSummary {
    const parsed = parseGuestCsv(csvText);
    if (parsed.headerError) {
      return { imported: 0, invalidRows: parsed.invalidRows, headerError: parsed.headerError };
    }
    if (parsed.validGuests.length > 0) {
      this.loadGuestRecords(parsed.validGuests);
    }
    return {
      imported: parsed.validGuests.length,
      invalidRows: parsed.invalidRows,
    };
  },

  addGuest(draft: Omit<Guest, 'id'>): Guest {
    const st = useVivahaStore.getState();
    const guest: Guest = { ...draft, id: nextGuestId(st.guests) };
    st.upsertGuest(guest);
    return guest;
  },

  updateGuest(id: string, patch: Partial<Omit<Guest, 'id'>>): void {
    const st = useVivahaStore.getState();
    const cur = st.guests[id];
    if (!cur) return;
    st.upsertGuest({ ...cur, ...patch, id });
  },

  deleteGuest(id: string): void {
    const st = useVivahaStore.getState();
    const next: Record<string, Guest> = {};
    for (const [k, g] of Object.entries(st.guests)) {
      if (k === id) continue;
      next[k] = {
        ...g,
        cannotSitWith: removeSymmetric(g.cannotSitWith, id),
        mustSitWith: removeSymmetric(g.mustSitWith, id),
      };
    }
    st.setGuests(next);
  },

  addCannotSitWith(idA: string, idB: string): void {
    if (idA === idB) return;
    const st = useVivahaStore.getState();
    const a = st.guests[idA];
    const b = st.guests[idB];
    if (!a || !b) return;
    st.setGuests({
      ...st.guests,
      [idA]: { ...a, cannotSitWith: addSymmetric(a.cannotSitWith, idB) },
      [idB]: { ...b, cannotSitWith: addSymmetric(b.cannotSitWith, idA) },
    });
  },

  removeCannotSitWith(idA: string, idB: string): void {
    const st = useVivahaStore.getState();
    const a = st.guests[idA];
    const b = st.guests[idB];
    const next = { ...st.guests };
    if (a) next[idA] = { ...a, cannotSitWith: removeSymmetric(a.cannotSitWith, idB) };
    if (b) next[idB] = { ...b, cannotSitWith: removeSymmetric(b.cannotSitWith, idA) };
    st.setGuests(next);
  },

  addMustSitWith(idA: string, idB: string): void {
    if (idA === idB) return;
    const st = useVivahaStore.getState();
    const a = st.guests[idA];
    const b = st.guests[idB];
    if (!a || !b) return;
    st.setGuests({
      ...st.guests,
      [idA]: { ...a, mustSitWith: addSymmetric(a.mustSitWith, idB) },
      [idB]: { ...b, mustSitWith: addSymmetric(b.mustSitWith, idA) },
    });
  },

  removeMustSitWith(idA: string, idB: string): void {
    const st = useVivahaStore.getState();
    const a = st.guests[idA];
    const b = st.guests[idB];
    const next = { ...st.guests };
    if (a) next[idA] = { ...a, mustSitWith: removeSymmetric(a.mustSitWith, idB) };
    if (b) next[idB] = { ...b, mustSitWith: removeSymmetric(b.mustSitWith, idA) };
    st.setGuests(next);
  },

  pinGuest(guestId: string, tableId: string, seatIndex?: number): void {
    const st = useVivahaStore.getState();
    const g = st.guests[guestId];
    if (!g) return;
    st.upsertGuest({ ...g, pinned: seatIndex !== undefined ? { tableId, seatIndex } : { tableId } });
  },

  unpinGuest(guestId: string): void {
    const st = useVivahaStore.getState();
    const g = st.guests[guestId];
    if (!g) return;
    const copy: Guest = { ...g };
    delete copy.pinned;
    st.upsertGuest(copy);
  },

  toggleClosedTable(tableId: string): void {
    const st = useVivahaStore.getState();
    const ev = st.event ?? { eventId: 'demo-sharma-wedding', name: 'Sharma wedding, 18 Dec', closedTables: [] };
    const closed = ev.closedTables.includes(tableId)
      ? ev.closedTables.filter((id) => id !== tableId)
      : [...ev.closedTables, tableId].sort();
    st.setEvent({ ...ev, closedTables: closed });
  },

  setPlan(plan: Plan | null): void {
    useVivahaStore.getState().setPlan(plan);
    syncEnginePlan(plan && plan.status !== 'INFEASIBLE' ? plan : null);
    if (movedTimer) clearTimeout(movedTimer);
    if (plan?.movedGuests?.length) {
      movedTimer = setTimeout(() => {
        useVivahaStore.getState().clearMovedGuests();
      }, 8000);
    }
  },

  /** Live manual guest reassignment with instant constraint validation (PRD 7.7, US-09). */
  moveGuestManual(guestId: string, tableId: string, seatIndex: number, hall: HallConfig): void {
    const st = useVivahaStore.getState();
    const plan = st.plan;
    if (!plan) return;
    const guest = st.guests[guestId];
    if (!guest) return;

    const nextAssignments = plan.assignments.map((a) =>
      a.guestId === guestId ? { ...a, tableId, seatIndex, manual: true } : a,
    );
    const updatedGuest: Guest = { ...guest, pinned: { tableId, seatIndex } };
    const nextGuestsMap = { ...st.guests, [guestId]: updatedGuest };
    st.setGuests(nextGuestsMap);

    const closed = new Set(st.event?.closedTables ?? []);
    const tables = buildTables(hall).map((t) => ({ ...t, closed: closed.has(t.id) }));
    const pre = preprocess(Object.values(nextGuestsMap), tables, hall);
    const violations = validateAssignment(pre, nextAssignments);

    const nextPlan: Plan = {
      ...plan,
      assignments: nextAssignments,
      violations,
      status: violations.length === 0 ? 'SUCCEEDED' : 'FAILED',
    };
    this.setPlan(nextPlan);
  },

  selectView(view: EngineView): void {
    useVivahaStore.getState().setView(view);
    boundEngine?.setView(view);
  },

  focusTable(tableId: string): void {
    useVivahaStore.getState().focusTable(tableId);
    boundEngine?.focusTable(tableId);
  },

  openSeat(seatId: string, wheelchair = false): void {
    useVivahaStore.getState().flyToSeat(seatId);
    boundEngine?.flyToSeat(seatId, wheelchair);
  },

  selectTable(tableId: string | null): void {
    useVivahaStore.getState().selectTable(tableId);
    boundEngine?.selectTable(tableId);
  },

  selectSeat(seatId: string | null): void {
    useVivahaStore.getState().selectSeat(seatId);
  },

  setQuality(quality: QualityPresetName): void {
    useVivahaStore.getState().setQuality(quality);
    boundEngine?.setQuality(quality);
  },

  setOverlay(patch: Partial<EngineOverlays>): void {
    useVivahaStore.getState().setOverlay(patch);
    boundEngine?.setOverlay(patch);
  },
};
