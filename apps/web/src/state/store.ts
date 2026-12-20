import type { Guest, Plan, Pose } from '@vivaha/shared';
import { create } from 'zustand';
import type { EngineOverlays, EngineView } from '../engine/types';
import type { QualityPresetName } from '../engine/quality';

export interface EventMeta {
  eventId: string;
  name: string;
  closedTables: string[];
}

export interface SolveUiState {
  status: 'idle' | 'running' | 'succeeded' | 'infeasible' | 'failed';
  stage?: string;
  progress?: number;
  error?: string;
}

/** Full zustand AppState matching PRD 9.3 contracts. */
export interface VivahaAppState {
  view: EngineView;
  selectedTableId: string | null;
  selectedSeatId: string | null;
  overlays: EngineOverlays;
  quality: QualityPresetName;
  event: EventMeta | null;
  guests: Record<string, Guest>;
  plan: Plan | null;
  solve: SolveUiState;
  movedGuestIds: string[];
  returnStack: Pose[];

  setView: (view: EngineView) => void;
  selectTable: (tableId: string | null) => void;
  selectSeat: (seatId: string | null) => void;
  openTable: (tableId: string) => void;
  focusTable: (tableId: string) => void;
  flyToSeat: (seatId: string) => void;
  setQuality: (quality: QualityPresetName) => void;
  setOverlay: (overlays: Partial<EngineOverlays>) => void;
  setEvent: (event: EventMeta | null) => void;
  setGuests: (guests: Record<string, Guest>) => void;
  upsertGuest: (guest: Guest) => void;
  removeGuest: (guestId: string) => void;
  setPlan: (plan: Plan | null) => void;
  setSolve: (solve: SolveUiState) => void;
  setMovedGuestIds: (guestIds: string[]) => void;
  clearMovedGuests: () => void;
  pushReturnPose: (pose: Pose) => void;
  popReturnPose: () => Pose | undefined;
  reset: () => void;
}

const DEFAULT_OVERLAYS: EngineOverlays = {
  winter: false,
  zones: true,
  conflicts: true,
  moved: true,
  cone: true,
};

const DEFAULT_EVENT: EventMeta = {
  eventId: 'demo-sharma-wedding',
  name: 'Sharma wedding, 18 Dec',
  closedTables: [],
};

function parseTableFromSeat(seatId: string | null): string | null {
  if (!seatId) return null;
  const idx = seatId.indexOf('-S');
  return idx > 0 ? seatId.slice(0, idx) : null;
}

export function defaultQualityForViewport(viewportWidth?: number): QualityPresetName {
  const width = viewportWidth ?? (typeof window !== 'undefined' ? window.innerWidth : 1280);
  return width < 768 ? 'low' : 'high';
}

const INITIAL_STATE = {
  view: 'side' as EngineView,
  selectedTableId: null as string | null,
  selectedSeatId: null as string | null,
  overlays: { ...DEFAULT_OVERLAYS },
  quality: defaultQualityForViewport(),
  event: { ...DEFAULT_EVENT, closedTables: [] },
  guests: {} as Record<string, Guest>,
  plan: null as Plan | null,
  solve: { status: 'idle' } as SolveUiState,
  movedGuestIds: [] as string[],
  returnStack: [] as Pose[],
};

export const useVivahaStore = create<VivahaAppState>((set, get) => ({
  ...INITIAL_STATE,

  setView: (view) => set({ view }),

  selectTable: (tableId) =>
    set({
      selectedTableId: tableId,
      selectedSeatId: tableId ? null : get().selectedSeatId,
    }),

  selectSeat: (seatId) =>
    set({
      selectedSeatId: seatId,
      selectedTableId: parseTableFromSeat(seatId) ?? get().selectedTableId,
    }),

  openTable: (tableId) =>
    set({ view: 'table', selectedTableId: tableId, selectedSeatId: null }),

  focusTable: (tableId) =>
    set({ view: 'table', selectedTableId: tableId, selectedSeatId: null }),

  flyToSeat: (seatId) =>
    set({
      view: 'seat',
      selectedSeatId: seatId,
      selectedTableId: parseTableFromSeat(seatId) ?? get().selectedTableId,
    }),

  setQuality: (quality) => set({ quality }),

  setOverlay: (overlays) => set({ overlays: { ...get().overlays, ...overlays } }),

  setEvent: (event) => set({ event }),

  setGuests: (guests) => set({ guests }),

  upsertGuest: (guest) =>
    set({ guests: { ...get().guests, [guest.id]: guest } }),

  removeGuest: (guestId) => {
    const next = { ...get().guests };
    delete next[guestId];
    set({ guests: next });
  },

  setPlan: (plan) =>
    set({
      plan,
      movedGuestIds: plan?.movedGuests?.map((m) => m.guestId) ?? [],
    }),

  setSolve: (solve) => set({ solve }),

  setMovedGuestIds: (movedGuestIds) => set({ movedGuestIds }),

  clearMovedGuests: () => set({ movedGuestIds: [] }),

  pushReturnPose: (pose) => set({ returnStack: [...get().returnStack, pose] }),

  popReturnPose: () => {
    const stack = get().returnStack;
    if (stack.length === 0) return undefined;
    const top = stack[stack.length - 1];
    set({ returnStack: stack.slice(0, -1) });
    return top;
  },

  reset: () =>
    set({
      ...INITIAL_STATE,
      quality: defaultQualityForViewport(),
      overlays: { ...DEFAULT_OVERLAYS },
      event: { ...DEFAULT_EVENT, closedTables: [] },
      guests: {},
      movedGuestIds: [],
      returnStack: [],
    }),
}));
