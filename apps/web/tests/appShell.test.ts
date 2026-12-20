import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { OrganizerWorkspace } from '../src/ui/OrganizerWorkspace';
import { Button } from '../src/ui/base/Button';
import { Card } from '../src/ui/base/Card';
import { Badge, MovedChip, Tooltip, ZoneChip } from '../src/ui/base/ChipAndBadge';
import { DataTable } from '../src/ui/base/DataTable';
import {
  Dialog,
  EmptyState,
  ErrorNotice,
  InfeasibleBanner,
  SkeletonBlock,
  Toast,
} from '../src/ui/base/Feedback';
import { Input, SearchInput } from '../src/ui/base/Input';
import { Tabs } from '../src/ui/base/Tabs';
import { HelpDialog } from '../src/ui/HelpDialog';
import { LeftPanel } from '../src/ui/LeftPanel';
import { MobileSheet } from '../src/ui/MobileSheet';
import { OverlayBar } from '../src/ui/OverlayBar';
import { TopBar } from '../src/ui/TopBar';

describe('App shell & DESIGN 8/9 base components (PRD 9.4, 9.8, 9.9, T-20 part 1)', () => {
  it('renders TopBar (56px/52px), LeftPanel (320px/collapsible), MobileSheet (96px/50vh/90vh), OverlayBar, HelpDialog', () => {
    const topHtml = renderToStaticMarkup(
      createElement(TopBar, {
        eventTitle: 'Sharma wedding, 18 Dec',
        panelCollapsed: false,
        onTogglePanel: () => {},
        onAddLateRsvp: () => {},
        onShare: () => {},
        onSolve: () => {},
        onOpenHelp: () => {},
      }),
    );
    expect(topHtml).toContain('h-[52px]');
    expect(topHtml).toContain('md:h-[56px]');
    expect(topHtml).toContain('Vivaha');
    expect(topHtml).toContain('Add late RSVP');
    expect(topHtml).toContain('Share');
    expect(topHtml).toContain('Solve seating');

    const commonTabProps = {
      guests: {},
      tables: [],
      closedTables: [],
      plan: null,
      movedGuestIds: [],
      selectedSeatId: null,
      invalidImportRows: [],
      onSelectGuestSeat: () => {},
      onOpenSeat: () => {},
      onFocusTable: () => {},
      onAddGuest: () => {},
      onEditGuest: () => {},
      onDeleteGuest: () => {},
      onImportCsvText: () => {},
      onLoadDemo: () => {},
      onAddCannot: () => {},
      onRemoveCannot: () => {},
      onAddMust: () => {},
      onRemoveMust: () => {},
      onPinGuest: () => {},
      onUnpinGuest: () => {},
      onToggleClosedTable: () => {},
    };

    const panelOpen = renderToStaticMarkup(
      createElement(LeftPanel, { collapsed: false, ...commonTabProps }),
    );
    expect(panelOpen).toContain('w-[320px]');
    expect(panelOpen).toContain('Guests');
    expect(panelOpen).toContain('Rules');
    expect(panelOpen).toContain('Plan');
    expect(panelOpen).toContain('No guests yet. Import a CSV or load the demo wedding.');

    const panelClosed = renderToStaticMarkup(
      createElement(LeftPanel, { collapsed: true, ...commonTabProps }),
    );
    expect(panelClosed).toContain('w-0');

    const sheetHtml = renderToStaticMarkup(createElement(MobileSheet, commonTabProps));
    expect(sheetHtml).toContain('data-sheet-snap="96px"');
    expect(sheetHtml).toContain('h-[96px]');

    const overlayHtml = renderToStaticMarkup(
      createElement(OverlayBar, {
        view: 'top',
        overlays: { winter: true, zones: true, conflicts: true, moved: true, cone: true },
        onToggle: () => {},
      }),
    );
    expect(overlayHtml).toContain('Winter');
    expect(overlayHtml).toContain('Zones');
    expect(overlayHtml).toContain('Conflicts');

    const helpHtml = renderToStaticMarkup(
      createElement(HelpDialog, { open: true, onClose: () => {} }),
    );
    expect(helpHtml).toContain('role="dialog"');
    expect(helpHtml).toContain('Keyboard shortcuts');
    expect(helpHtml).toContain('Face the mandap in Seat view');
  });

  it('renders all DESIGN 8.1 and 8.9 to 8.16 base components cleanly', () => {
    const baseHtml = renderToStaticMarkup(
      createElement('div', null, [
        createElement(Button, { key: 'b1', variant: 'primary' }, 'Solve seating'),
        createElement(Button, { key: 'b2', variant: 'secondary', size: 'compact' }, 'Add late RSVP'),
        createElement(Button, { key: 'b3', variant: 'ghost' }, 'Share'),
        createElement(Button, { key: 'b4', variant: 'danger' }, 'Remove guest'),
        createElement(Card, { key: 'c', floating: true, children: 'Floating card' }),
        createElement(Input, { key: 'i1', label: 'Guest name', error: 'Enter a name' }),
        createElement(SearchInput, { key: 'i2', label: 'Search guests', hideLabel: true }),
        createElement(ZoneChip, { key: 'z', zone: 'family', label: 'Family' }),
        createElement(MovedChip, { key: 'm' }),
        createElement(Badge, { key: 'bd', tone: 'success', children: 'Front, 90' }),
        createElement(Tooltip, { key: 'tt', label: 'Pick a seat first' }),
        createElement(Tabs, {
          key: 'tb',
          ariaLabel: 'Tabs',
          activeId: 'guests',
          onSelect: () => {},
          items: [
            { id: 'guests', label: 'Guests', count: 400 },
            { id: 'rules', label: 'Rules', count: 6 },
            { id: 'plan', label: 'Plan' },
          ],
        }),
        createElement(DataTable<{ id: string; seat: number }>, {
          key: 'dt',
          caption: 'Guests',
          rows: [{ id: 'Rajesh Sharma', seat: 1 }],
          getRowKey: (r) => r.id,
          selectedKey: 'Rajesh Sharma',
          columns: [
            { key: 'id', header: 'Name', render: (r) => r.id },
            { key: 'seat', header: 'Seat', numeric: true, render: (r) => r.seat },
          ],
        }),
        createElement(Toast, { key: 'ts', title: 'Seating solved', tone: 'success' }),
        createElement(Dialog, { key: 'dg', open: true, title: 'Confirm', onClose: () => {}, children: 'Body' }),
        createElement(SkeletonBlock, { key: 'sk' }),
        createElement(EmptyState, { key: 'em', message: 'Empty' }),
        createElement(InfeasibleBanner, { key: 'inf', reasons: ['Seats: 410 guests for 400 seats'] }),
        createElement(ErrorNotice, { key: 'err', onRetry: () => {} }),
      ]),
    );

    expect(baseHtml).toContain('h-[44px]');
    expect(baseHtml).toContain('h-[36px]');
    expect(baseHtml).toContain('shadow-2');
    expect(baseHtml).toContain('sticky top-0');
    expect(baseHtml).toContain('tabular-nums');
    expect(baseHtml).toContain('This wedding does not fit as entered');
    expect(baseHtml).toContain('Could not reach the server. Your plan is saved on this device. Try again.');
  });

  it('renders App workspace shell with live region and focus ring rule present in tokens.css', () => {
    const appHtml = renderToStaticMarkup(createElement(OrganizerWorkspace));
    expect(appHtml).toContain('aria-live="polite"');
    expect(appHtml).toContain('Solve seating');
    expect(appHtml).toContain('320px');

    const tokensCss = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8');
    expect(tokensCss).toContain(':focus-visible { outline: 3px solid var(--crimson); outline-offset: 2px; }');
  });
});
