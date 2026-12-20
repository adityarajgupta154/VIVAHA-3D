import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { buildTables, parseHallConfig, type Guest, type Plan } from '@vivaha/shared';
import { parseGuestCsv } from '../src/state/csvImport';
import { vivahaActions } from '../src/state/actions';
import { useVivahaStore } from '../src/state/store';
import { GuestsTab } from '../src/ui/GuestsTab';
import { RulesTab } from '../src/ui/RulesTab';
import { PlanTab } from '../src/ui/PlanTab';

const demoCsv = readFileSync(new URL('../../../data/demo-guests.csv', import.meta.url), 'utf8');
const hallYaml = readFileSync(new URL('../../../config/hall.config.yaml', import.meta.url), 'utf8');
const hallConfig = parseHallConfig(hallYaml);
const tables = buildTables(hallConfig);

describe('CSV import and validation (PRD 10.4, FR-02, US-01)', () => {
  it('imports all 400 valid guests from data/demo-guests.csv with zero invalid rows', () => {
    const res = parseGuestCsv(demoCsv);
    expect(res.headerError).toBeUndefined();
    expect(res.invalidRows).toHaveLength(0);
    expect(res.validGuests).toHaveLength(400);
    expect(res.validGuests[0].id).toBe('G0001');
    expect(res.validGuests[0].name).toBe('Rajesh Sharma');
  });

  it('imports valid rows while reporting bad rows with exact row numbers and reasons', () => {
    const sample = [
      'id,name,age,category,groupId,rsvp,wheelchair,medical,pregnant,wantsWarm,vip,hostFamily,cannotSitWith,mustSitWith',
      'G0001,Rajesh Sharma,68,family,F001,confirmed,false,false,false,true,false,true,,',
      'G0001,Duplicate Id,40,family,F001,confirmed,false,false,false,false,false,false,,',
      'G0002,Bad Category,35,cousins,F002,confirmed,false,false,false,false,false,false,,',
      'G0003,Bad Age,145,friends,F003,confirmed,false,false,false,false,false,false,,',
      'G0004,Missing Ref,50,vip,F004,confirmed,false,false,false,false,true,false,G9999,',
      'G0005,"Sunita, Devi",62,family,F001,pending,false,false,false,true,false,true,,G0001',
    ].join('\n');

    const res = parseGuestCsv(sample);
    expect(res.headerError).toBeUndefined();
    expect(res.validGuests).toHaveLength(2);
    expect(res.validGuests.map((g) => g.id)).toEqual(['G0001', 'G0005']);
    expect(res.validGuests[1].name).toBe('Sunita, Devi');

    expect(res.invalidRows).toEqual([
      { row: 3, id: 'G0001', reason: 'Duplicate guest id G0001' },
      { row: 4, id: 'G0002', reason: 'Unknown category cousins' },
      { row: 5, id: 'G0003', reason: 'Age must be between 0 and 110' },
      { row: 6, id: 'G0004', reason: 'Unknown guest id G9999 in cannotSitWith' },
    ]);
  });
});

describe('Full AppState store & workspace actions (PRD 9.2, 9.3, US-02, US-09)', () => {
  it('supports guest CRUD, symmetric cannotSitWith/mustSitWith, pins, closed tables, and manual move validation', () => {
    useVivahaStore.getState().reset();
    const res = vivahaActions.importGuestCsvText(demoCsv);
    expect(res.imported).toBe(400);
    expect(Object.keys(useVivahaStore.getState().guests)).toHaveLength(400);

    // Add + edit + delete guest
    const created = vivahaActions.addGuest({
      name: 'Kavita Mehta',
      age: 34,
      category: 'friends',
      groupId: 'F900',
      rsvp: 'confirmed',
      wheelchair: false,
      medical: false,
      pregnant: false,
      wantsWarm: false,
      vip: false,
      hostFamily: false,
      cannotSitWith: [],
      mustSitWith: [],
    });
    expect(useVivahaStore.getState().guests[created.id].name).toBe('Kavita Mehta');
    vivahaActions.updateGuest(created.id, { age: 35 });
    expect(useVivahaStore.getState().guests[created.id].age).toBe(35);
    vivahaActions.deleteGuest(created.id);
    expect(useVivahaStore.getState().guests[created.id]).toBeUndefined();

    // Rules: symmetric pairs, pin, closed table
    vivahaActions.addCannotSitWith('G0001', 'G0004');
    expect(useVivahaStore.getState().guests.G0001.cannotSitWith).toContain('G0004');
    expect(useVivahaStore.getState().guests.G0004.cannotSitWith).toContain('G0001');
    vivahaActions.removeCannotSitWith('G0001', 'G0004');
    expect(useVivahaStore.getState().guests.G0004.cannotSitWith).not.toContain('G0001');

    vivahaActions.pinGuest('G0001', 'T02', 0);
    expect(useVivahaStore.getState().guests.G0001.pinned).toEqual({ tableId: 'T02', seatIndex: 0 });
    vivahaActions.toggleClosedTable('T40');
    expect(useVivahaStore.getState().event?.closedTables).toContain('T40');

    // Manual override detects H3 violation immediately (US-09)
    const testPlan: Plan = {
      planId: 'p1',
      eventId: 'e1',
      status: 'SUCCEEDED',
      mode: 'full',
      seed: 1,
      createdAt: '2026-12-17T08:00:00.000Z',
      assignments: [
        { guestId: 'G0147', tableId: 'T21', seatIndex: 0 },
        { guestId: 'G0148', tableId: 'T25', seatIndex: 0 },
      ],
      violations: [],
      score: { total: 100, breakdown: { warmth: 50 } },
      scarcity: {
        warmSeats: 100,
        warmDemand: 10,
        byTier: {
          P0: { guests: 0, warm: 0 },
          P1: { guests: 0, warm: 0 },
          P2: { guests: 0, warm: 0 },
          P3: { guests: 0, warm: 0 },
        },
      },
      explanations: [],
      stats: { guests: 2, tables: 40, seatsPerTable: 10, assigned: 2, emptySeats: 398 },
    };
    vivahaActions.setPlan(testPlan);
    vivahaActions.moveGuestManual('G0148', 'T21', 1, hallConfig);
    const updatedPlan = useVivahaStore.getState().plan!;
    expect(updatedPlan.assignments.find((a) => a.guestId === 'G0148')?.manual).toBe(true);
    expect(updatedPlan.violations.some((v) => v.code === 'H3')).toBe(true);
  });

  it('renders GuestsTab, RulesTab, and PlanTab with moved/conflict badges, rules lists, and scarcity report', () => {
    const g1: Guest = {
      id: 'G0147',
      name: 'Ramesh Verma',
      age: 59,
      category: 'relatives',
      groupId: 'F031',
      rsvp: 'confirmed',
      wheelchair: false,
      medical: false,
      pregnant: false,
      wantsWarm: false,
      vip: false,
      hostFamily: false,
      cannotSitWith: ['G0148'],
      mustSitWith: [],
      pinned: { tableId: 'T21', seatIndex: 0 },
    };
    const g2: Guest = {
      ...g1,
      id: 'G0148',
      name: 'Suresh Verma',
      groupId: 'F032',
      cannotSitWith: ['G0147'],
      pinned: undefined,
    };
    const guests = { G0147: g1, G0148: g2 };
    const plan: Plan = {
      planId: 'p1',
      eventId: 'e1',
      status: 'FAILED',
      mode: 'full',
      seed: 1,
      createdAt: '2026-12-17T08:00:00.000Z',
      assignments: [
        { guestId: 'G0147', tableId: 'T21', seatIndex: 0 },
        { guestId: 'G0148', tableId: 'T21', seatIndex: 1 },
      ],
      violations: [{ code: 'H3', guestIds: ['G0147', 'G0148'], tableId: 'T21', message: 'Cannot sit together' }],
      score: { total: 420, breakdown: { warmth: 120, cohesion: 300 } },
      scarcity: {
        warmSeats: 100,
        warmDemand: 180,
        byTier: {
          P0: { guests: 14, warm: 14 },
          P1: { guests: 22, warm: 22 },
          P2: { guests: 40, warm: 30 },
          P3: { guests: 104, warm: 34 },
        },
      },
      explanations: [],
      stats: { guests: 2, tables: 40, seatsPerTable: 10, assigned: 2, emptySeats: 398 },
    };

    const gHtml = renderToStaticMarkup(
      createElement(GuestsTab, {
        guests,
        plan,
        movedGuestIds: ['G0148'],
        selectedSeatId: null,
        invalidImportRows: [{ row: 4, reason: 'Bad age' }],
        onOpenGuest: () => {},
        onAddGuest: () => {},
        onEditGuest: () => {},
        onDeleteGuest: () => {},
        onImportCsvText: () => {},
        onLoadDemo: () => {},
      }),
    );
    expect(gHtml).toContain('Ramesh Verma');
    expect(gHtml).toContain('Moved');
    expect(gHtml).toContain('Conflict');
    expect(gHtml).toContain('Row 4: Bad age');

    const rHtml = renderToStaticMarkup(
      createElement(RulesTab, {
        guests,
        tables,
        closedTables: ['T40'],
        onAddCannot: () => {},
        onRemoveCannot: () => {},
        onAddMust: () => {},
        onRemoveMust: () => {},
        onPinGuest: () => {},
        onUnpinGuest: () => {},
        onToggleClosedTable: () => {},
      }),
    );
    expect(rHtml).toContain('Cannot sit with');
    expect(rHtml).toContain('Must sit with');
    expect(rHtml).toContain('Pinned seats');
    expect(rHtml).toContain('Closed tables');
    expect(rHtml).toContain('Ramesh Verma');

    const pHtml = renderToStaticMarkup(
      createElement(PlanTab, {
        guests,
        tables,
        plan,
        confirmedCount: 2,
        onFocusTable: () => {},
        onOpenSeat: () => {},
      }),
    );
    expect(pHtml).toContain('Score breakdown');
    expect(pHtml).toContain('Warm seats');
    expect(pHtml).toContain('Cannot sit together');
    expect(pHtml).toContain('Table 21');
  });

  it('rejects empty or fractional CSV ages while importing valid integer rows', () => {
    const csv = [
      'id,name,age,category,groupId,rsvp,wheelchair,medical,pregnant,wantsWarm,vip,hostFamily,cannotSitWith,mustSitWith',
      'G901,Blank Age,,family,F90,confirmed,false,false,false,false,false,false,,',
      'G902,Float Age,32.5,family,F90,confirmed,false,false,false,false,false,false,,',
      'G903,Valid Guest,45,family,F90,confirmed,false,false,false,false,false,false,,',
    ].join('\n');
    const summary = vivahaActions.importGuestCsvText(csv);
    expect(summary.imported).toBe(1);
    expect(summary.invalidRows).toHaveLength(2);
    expect(summary.invalidRows[0].id).toBe('G901');
    expect(summary.invalidRows[1].id).toBe('G902');
  });
});
