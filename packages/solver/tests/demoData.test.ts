import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Delta, Guest, Tier } from '@vivaha/shared';
import { generateDemoDataset } from '../src/demoData';

const CSV_HEADER =
  'id,name,age,category,groupId,rsvp,wheelchair,medical,pregnant,wantsWarm,vip,hostFamily,cannotSitWith,mustSitWith';

function tierOf(g: Guest): Tier {
  if (g.age >= 75 || g.medical) return 'P0';
  if ((g.age >= 65 && g.age <= 74) || g.age < 3 || g.pregnant) return 'P1';
  if (g.hostFamily || g.vip) return 'P2';
  if (g.wantsWarm) return 'P3';
  return 'P4';
}

describe('demo data generator (PRD 10.4, 10.5)', () => {
  it('is deterministic for the same seed', () => {
    const a = generateDemoDataset(42);
    const b = generateDemoDataset(42);
    expect(a.csv).toBe(b.csv);
    expect(a.guests).toEqual(b.guests);
  });

  it('writes demo-guests.csv, demo-event.json, and all 5 delta files matching PRD 10.5 counts', () => {
    const csv = readFileSync(new URL('../../../data/demo-guests.csv', import.meta.url), 'utf8');
    const lines = csv.trimEnd().split(/\r?\n/);
    expect(lines[0]).toBe(CSV_HEADER);
    expect(lines).toHaveLength(401);

    const eventJson = JSON.parse(
      readFileSync(new URL('../../../data/demo-event.json', import.meta.url), 'utf8'),
    ) as { guests: Guest[] };
    const guests = eventJson.guests;
    expect(guests).toHaveLength(400);

    // Unique IDs G0001..G0400
    expect(new Set(guests.map((g) => g.id)).size).toBe(400);

    // RSVP counts
    expect(guests.filter((g) => g.rsvp === 'confirmed')).toHaveLength(376);
    expect(guests.filter((g) => g.rsvp === 'pending')).toHaveLength(24);

    // Category mix: 100 each
    expect(guests.filter((g) => g.category === 'family')).toHaveLength(100);
    expect(guests.filter((g) => g.category === 'relatives')).toHaveLength(100);
    expect(guests.filter((g) => g.category === 'friends')).toHaveLength(100);
    expect(guests.filter((g) => g.category === 'vip')).toHaveLength(100);

    // Party count (~150 parties)
    const partyCount = new Set(guests.map((g) => g.groupId ?? g.id)).size;
    expect(partyCount).toBeGreaterThanOrEqual(135);
    expect(partyCount).toBeLessThanOrEqual(165);

    // Priority tier counts
    expect(guests.filter((g) => tierOf(g) === 'P0')).toHaveLength(14);
    expect(guests.filter((g) => tierOf(g) === 'P1')).toHaveLength(22);
    expect(guests.filter((g) => g.age < 3)).toHaveLength(6);
    expect(guests.filter((g) => g.pregnant)).toHaveLength(4);
    expect(guests.filter((g) => tierOf(g) === 'P2')).toHaveLength(40);
    expect(guests.filter((g) => tierOf(g) === 'P3')).toHaveLength(104);
    expect(guests.filter((g) => tierOf(g) === 'P4')).toHaveLength(220);

    // Wheelchair users
    expect(guests.filter((g) => g.wheelchair)).toHaveLength(8);

    // Pairs: 6 cannotSitWith pairs (12 directed edges), 3 mustSitWith pairs (6 directed edges)
    const cannotPairs = new Set<string>();
    const mustPairs = new Set<string>();
    for (const g of guests) {
      for (const other of g.cannotSitWith) {
        cannotPairs.add([g.id, other].sort().join('-'));
      }
      for (const other of g.mustSitWith) {
        mustPairs.add([g.id, other].sort().join('-'));
      }
    }
    expect(cannotPairs.size).toBe(6);
    expect(mustPairs.size).toBe(3);

    // Named guests from PRD 10.4 & 10.5
    const byId = new Map(guests.map((g) => [g.id, g]));
    expect(byId.get('G0001')?.name).toBe('Rajesh Sharma');
    expect(byId.get('G0002')?.name).toBe('Sunita Sharma');
    expect(byId.get('G0147')?.name).toBe('Ramesh Verma');
    expect(byId.get('G0147')?.cannotSitWith).toContain('G0148');
    expect(byId.get('G0148')?.name).toBe('Suresh Verma');
    expect(byId.get('G0148')?.cannotSitWith).toContain('G0147');
    expect(byId.get('G0201')?.name).toBe('Kamla Devi');
    expect(byId.get('G0201')?.mustSitWith).toContain('G0202');
    expect(byId.get('G0202')?.name).toBe('Anita Joshi');

    // 4 pinned guests at T01..T04
    const pinned = guests.filter((g) => g.pinned !== undefined);
    expect(pinned).toHaveLength(4);
    expect(pinned.map((g) => g.pinned?.tableId).sort()).toEqual(['T01', 'T02', 'T03', 'T04']);

    // One surname per family (excluding caregiver pair F009 from PRD 10.4)
    const byGroup = new Map<string, Guest[]>();
    for (const g of guests) {
      if (!g.groupId || g.groupId === 'F009') continue;
      const list = byGroup.get(g.groupId) ?? [];
      list.push(g);
      byGroup.set(g.groupId, list);
    }
    for (const [, members] of byGroup) {
      const surnames = new Set(members.map((m) => m.name.split(' ').slice(-1)[0]));
      expect(surnames.size).toBe(1);
    }

    // Deltas
    const readDelta = (name: string): Delta =>
      JSON.parse(
        readFileSync(new URL(`../../../data/deltas/${name}`, import.meta.url), 'utf8'),
      ) as Delta;

    const late01 = readDelta('late-01.json');
    expect(late01.addParties).toHaveLength(1);
    expect(late01.addParties[0].guests).toHaveLength(6);
    expect(late01.addParties[0].guests.some((g) => g.age === 82)).toBe(true);
    expect(late01.addParties[0].guests.some((g) => g.age === 4)).toBe(true);

    const late02 = readDelta('late-02.json');
    expect(late02.removeGuestIds).toHaveLength(2);

    const late03 = readDelta('late-03.json');
    expect(late03.addParties[0].guests).toHaveLength(4);

    const late04 = readDelta('late-04.json');
    expect(late04.addParties.flatMap((p) => p.guests)).toHaveLength(24);

    const infeasible01 = readDelta('infeasible-01.json');
    expect(infeasible01.addParties.flatMap((p) => p.guests)).toHaveLength(30);
  });
});
