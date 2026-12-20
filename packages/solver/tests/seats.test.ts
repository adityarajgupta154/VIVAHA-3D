import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildTables, parseHallConfig, parseWeights, type Guest } from '@vivaha/shared';
import {
  anneal,
  assignSeats,
  construct,
  hungarian,
  mulberry32,
  preprocess,
} from '../src/index';

const hall = parseHallConfig(
  readFileSync(new URL('../../../config/hall.config.yaml', import.meta.url), 'utf8'),
);
const weights = parseWeights(
  readFileSync(new URL('../../../config/weights.yaml', import.meta.url), 'utf8'),
);
const baseTables = buildTables(hall);
const demoEvent = JSON.parse(
  readFileSync(new URL('../../../data/demo-event.json', import.meta.url), 'utf8'),
) as { guests: Guest[] };

describe('hungarian() (PRD 7.5 Phase D)', () => {
  it('solves classic assignment matrices to exact minimum cost', () => {
    const cost = [
      [4, 1, 3],
      [2, 0, 5],
      [3, 2, 2],
    ];
    const cols = hungarian(cost);
    expect(cols).toEqual([1, 0, 2]);
    const total = cols.reduce((sum, c, r) => sum + cost[r][c], 0);
    expect(total).toBe(5);
  });

  it('respects Infinity entries when feasible cells exist', () => {
    const cost = [
      [Infinity, 10, Infinity],
      [5, 1, 20],
      [Infinity, Infinity, 3],
    ];
    const cols = hungarian(cost);
    expect(cols).toEqual([1, 0, 2]);
  });
});

describe('assignSeats() (PRD 7.5 Phase D, T-06)', () => {
  it('seats all demo guests with wheelchair on wc indices and no P0 back-turned while better seat free', () => {
    const pre = preprocess(demoEvent.guests, baseTables, hall);
    const initial = construct(pre, weights, mulberry32(1));
    const { tableOfGuest } = anneal(pre, initial, weights, mulberry32(1));
    const assignments = assignSeats(pre, tableOfGuest, weights);

    expect(assignments).toHaveLength(pre.guests.length);

    const seenSeats = new Set<string>();
    const occupiedByTable = new Map<string, Set<number>>();
    for (const a of assignments) {
      expect(a.seatIndex).toBeGreaterThanOrEqual(0);
      expect(a.seatIndex).toBeLessThan(hall.tables.seatsPerTable);
      const key = `${a.tableId}-S${a.seatIndex}`;
      expect(seenSeats.has(key)).toBe(false);
      seenSeats.add(key);
      const set = occupiedByTable.get(a.tableId) ?? new Set<number>();
      set.add(a.seatIndex);
      occupiedByTable.set(a.tableId, set);
    }

    for (const a of assignments) {
      const g = pre.guestById.get(a.guestId)!;
      const tbl = pre.tableFeatures.get(a.tableId)!.table;

      // H2: wheelchair users only on wheelchair seat indices
      if (g.wheelchair) {
        expect(tbl.accessible).toBe(true);
        expect(tbl.wheelchairSeats).toContain(a.seatIndex);
      }

      // H6: pinned seatIndex preserved
      if (g.pinned?.seatIndex !== undefined) {
        expect(a.seatIndex).toBe(g.pinned.seatIndex);
      }

      // P0 guests never on back-turned seat while a non-back-turned seat is free at their table
      if (pre.guestTier.get(g.id) === 'P0') {
        const views = pre.seatViews.get(a.tableId)!;
        if (views[a.seatIndex].band === 'Back-turned') {
          const occ = occupiedByTable.get(a.tableId)!;
          const freeBetter = views.some(
            (v, idx) =>
              !occ.has(idx) &&
              v.band !== 'Back-turned' &&
              (!g.wheelchair || tbl.wheelchairSeats.includes(idx)),
          );
          expect(freeBetter).toBe(false);
        }
      }
    }
  }, 15000);

  it('places couples and parent-child pairs on adjacent seat indices when free', () => {
    const couple: Guest[] = [
      {
        id: 'C1', name: 'Rajesh Rao', age: 40, category: 'family', groupId: 'G_C', rsvp: 'confirmed',
        wheelchair: false, medical: false, pregnant: false, wantsWarm: false, vip: false, hostFamily: false,
        cannotSitWith: [], mustSitWith: [],
      },
      {
        id: 'C2', name: 'Meera Rao', age: 38, category: 'family', groupId: 'G_C', rsvp: 'confirmed',
        wheelchair: false, medical: false, pregnant: false, wantsWarm: false, vip: false, hostFamily: false,
        cannotSitWith: [], mustSitWith: [],
      },
      {
        id: 'C3', name: 'Kid Rao', age: 7, category: 'family', groupId: 'G_C', rsvp: 'confirmed',
        wheelchair: false, medical: false, pregnant: false, wantsWarm: false, vip: false, hostFamily: false,
        cannotSitWith: [], mustSitWith: [],
      },
    ];
    const pre = preprocess(couple, baseTables, hall);
    const map = new Map(couple.map((g) => [g.id, 'T05']));
    const assigned = assignSeats(pre, map, weights);
    const seats = assigned.map((a) => a.seatIndex).sort((a, b) => a - b);
    const dist = (i: number, j: number) => Math.min(Math.abs(i - j), 10 - Math.abs(i - j));
    // Kid sits next to at least one parent
    const sKid = assigned.find((a) => a.guestId === 'C3')!.seatIndex;
    const sP1 = assigned.find((a) => a.guestId === 'C1')!.seatIndex;
    const sP2 = assigned.find((a) => a.guestId === 'C2')!.seatIndex;
    expect(Math.min(dist(sKid, sP1), dist(sKid, sP2))).toBe(1);
    expect(seats).toHaveLength(3);
  });
});
