import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { buildTables, parseHallConfig, parseWeights, type Delta, type Guest } from '@vivaha/shared';
import { solve } from '@vivaha/solver';
import hallYaml from '../../../config/hall.config.yaml?raw';
import weightsYaml from '../../../config/weights.yaml?raw';
import demoEvent from '../../../data/demo-event.json';
import late01Raw from '../../../data/deltas/late-01.json';
import { HomeAwsSection } from '../src/ui/HomeAwsSection';
import { HomeClosingAndFooter } from '../src/ui/HomeClosingAndFooter';
import { HomeLateRsvp } from '../src/ui/HomeLateRsvp';
import { HomeShareSection } from '../src/ui/HomeShareSection';
import {
  AWS_COPY,
  buildLateRsvpShowcase,
  CLOSING_COPY,
  FOOTER_COPY,
  LATE_RSVP_COPY,
  SHARE_SECTION_COPY,
} from '../src/ui/homeLowerData';

const hallConfig = parseHallConfig(hallYaml);
const weights = parseWeights(weightsYaml);
const tables = buildTables(hallConfig);
const guests = (demoEvent as { guests: Guest[] }).guests;
const guestsById = Object.fromEntries(guests.map((g) => [g.id, g]));
const solved = solve({ guests, tables, hall: hallConfig, weights, seed: 1, eventId: 'demo' });
const late01 = late01Raw as Delta;

describe('Task 33: Late RSVP, AWS, Guest Share Link, Closing band, and Footer (DESIGN 10.8–10.12)', () => {
  it('binds Late RSVP result sentence and moved gold seats directly to real repair(late-01)', () => {
    const summary = buildLateRsvpShowcase(solved.plan, guests, late01, tables, hallConfig, weights);
    expect(summary.addedCount).toBe(6);
    expect(summary.movedP0).toBe(0);
    expect(summary.movedCount).toBeLessThanOrEqual(8);
    expect(summary.resultSentence).toContain(`${summary.addedCount} seated. ${summary.movedCount} moved.`);

    const html = renderToStaticMarkup(
      createElement(HomeLateRsvp, {
        hallConfig,
        tables,
        baselinePlan: solved.plan,
        summary,
        onRunRepairDemo: () => {},
      }),
    );

    expect(html).toContain(LATE_RSVP_COPY.headline);
    expect(html).toContain(LATE_RSVP_COPY.cta);
    expect(html).toContain(summary.resultSentence);
    expect(html).toContain('bg-blush-mat');
  });

  it('renders Built on AWS horizontal architecture, Share phone frame + QR, Closing band, and Footer copy', () => {
    const awsHtml = renderToStaticMarkup(createElement(HomeAwsSection));
    expect(awsHtml).toContain(AWS_COPY.headline);
    expect(awsHtml).toContain(AWS_COPY.badge);
    for (const s of AWS_COPY.workflowStages) {
      expect(awsHtml).toContain(s);
    }

    const shareHtml = renderToStaticMarkup(
      createElement(HomeShareSection, {
        hallConfig,
        tables,
        plan: solved.plan,
        guestsById,
        onOpenSampleGuest: () => {},
      }),
    );
    expect(shareHtml).toContain(SHARE_SECTION_COPY.headline);
    expect(shareHtml).toContain(SHARE_SECTION_COPY.cta);
    expect(shareHtml).toContain('Your seat');
    expect(shareHtml).toContain('Kamla Devi');
    expect(shareHtml).toContain('<svg'); // real QR code SVG

    const footerHtml = renderToStaticMarkup(
      createElement(HomeClosingAndFooter, {
        hallConfig,
        tables,
        onOpenDemo: () => {},
      }),
    );
    expect(footerHtml).toContain(CLOSING_COPY.headline);
    expect(footerHtml).toContain(CLOSING_COPY.primaryCta);
    expect(footerHtml).toContain(CLOSING_COPY.secondaryCta);
    expect(footerHtml).toContain(FOOTER_COPY.eventLine);
    expect(footerHtml).toContain(FOOTER_COPY.tagline);
    expect(footerHtml).toContain(FOOTER_COPY.creditLine);
  });
});
