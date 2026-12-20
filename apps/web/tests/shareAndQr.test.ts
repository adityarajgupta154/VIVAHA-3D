import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { buildTables, parseHallConfig, parseWeights, type Guest } from '@vivaha/shared';
import hallYaml from '../../../config/hall.config.yaml?raw';
import weightsYaml from '../../../config/weights.yaml?raw';
import { MockApiClient } from '../src/api/mock';
import { GuestSharePage, describeTableLocation } from '../src/ui/GuestSharePage';
import { encodeQrMatrix, qrToSvgPath } from '../src/ui/qrCode';
import { ShareSeatDialog } from '../src/ui/ShareSeatDialog';

const hallConfig = parseHallConfig(hallYaml);
const weights = parseWeights(weightsYaml);

describe('Task 29 Share link, 128-bit token, QR, and Guest Share Page (PRD FR-13, DESIGN 9.3, 13)', () => {
  it('encodes URLs into valid square QR matrices with 3 finder patterns and deterministic SVG paths', () => {
    const url = 'https://main.example.amplifyapp.com/seat/0123456789abcdef0123456789abcdef';
    const matrix = encodeQrMatrix(url);
    expect(matrix.length).toBeGreaterThanOrEqual(29);
    expect(matrix.length).toBe(matrix[0].length);
    // Top-left finder corner 7x7 outer ring is dark (true)
    for (let i = 0; i < 7; i++) {
      expect(matrix[0][i]).toBe(true);
      expect(matrix[i][0]).toBe(true);
      expect(matrix[6][i]).toBe(true);
    }
    const pathA = qrToSvgPath(matrix);
    const pathB = qrToSvgPath(encodeQrMatrix(url));
    expect(pathA).toBe(pathB);
    expect(pathA.length).toBeGreaterThan(100);
  });

  it('mints 128-bit shareTokens and returns only the single guest data from getPublicSeat', async () => {
    const api = new MockApiClient({ hallConfig, weights, tickDelayMs: 5 });
    const { eventId } = await api.createEvent({ name: 'Sharma wedding, 18 Dec' });
    const guestA: Guest = {
      id: 'G0001',
      name: 'Rajesh Sharma',
      age: 68,
      category: 'family',
      groupId: 'F001',
      rsvp: 'confirmed',
      wheelchair: false,
      medical: false,
      pregnant: false,
      wantsWarm: true,
      vip: false,
      hostFamily: true,
      cannotSitWith: [],
      mustSitWith: [],
    };
    const guestB: Guest = { ...guestA, id: 'G0002', name: 'Sunita Sharma', age: 64 };
    await api.upsertGuests(eventId, [guestA, guestB]);

    const details = await api.getEvent(eventId);
    const tokA = details.guests.find((g) => g.id === 'G0001')?.shareToken ?? '';
    expect(tokA).toMatch(/^[0-9a-f]{32}$/);

    const { planId } = await api.startSolve(eventId, { mode: 'full', seed: 1 });
    let st = await api.getPlanStatus(eventId, planId);
    while (st.status === 'RUNNING') {
      await new Promise((r) => setTimeout(r, 15));
      st = await api.getPlanStatus(eventId, planId);
    }
    expect(st.status).toBe('SUCCEEDED');

    const pub = await api.getPublicSeat(tokA);
    expect(pub.guestName).toBe('Rajesh Sharma');
    expect(JSON.stringify(pub)).not.toContain('Sunita');
  });

  it('describes T05 location cleanly and renders read-only GuestSharePage & ShareSeatDialog per DESIGN 9.3 and 13', () => {
    const tables = buildTables(hallConfig);
    expect(describeTableLocation('T05', tables, hallConfig)).toBe(
      'Your table is the fifth on the left, next to the red carpet.',
    );

    const sharePageHtml = renderToStaticMarkup(
      createElement(GuestSharePage, {
        token: '0123456789abcdef0123456789abcdef',
        hallConfig,
        weights,
        initialSeat: {
          guestName: 'Rajesh Sharma',
          tableId: 'T05',
          seatIndex: 0,
          wheelchair: false,
        },
      }),
    );
    expect(sharePageHtml).toContain('Your seat');
    expect(sharePageHtml).toContain('Rajesh Sharma');
    expect(sharePageHtml).toContain('Table 05, seat 1');
    expect(sharePageHtml).toContain('Your table is the fifth on the left, next to the red carpet.');
    expect(sharePageHtml).toContain('Mandap');
    expect(sharePageHtml).toContain('Behind');
    expect(sharePageHtml).not.toContain('Solve seating');
    expect(sharePageHtml).not.toContain('Add late RSVP');
    expect(sharePageHtml).not.toContain('Rules');

    const dialogHtml = renderToStaticMarkup(
      createElement(ShareSeatDialog, {
        open: true,
        guests: {
          G0001: {
            id: 'G0001',
            name: 'Rajesh Sharma',
            age: 68,
            category: 'family',
            groupId: 'F001',
            rsvp: 'confirmed',
            wheelchair: false,
            medical: false,
            pregnant: false,
            wantsWarm: true,
            vip: false,
            hostFamily: true,
            cannotSitWith: [],
            mustSitWith: [],
            shareToken: '0123456789abcdef0123456789abcdef',
          },
        },
        selectedSeatId: 'T05-S00',
        assignments: [{ guestId: 'G0001', tableId: 'T05', seatIndex: 0 }],
        origin: 'https://main.example.amplifyapp.com',
        onClose: () => {},
        onCopied: () => {},
      }),
    );
    expect(dialogHtml).toContain('Share seat link');
    expect(dialogHtml).toContain('<svg');
    expect(dialogHtml).toContain('0123456789abcdef0123456789abcdef');
  });
});
