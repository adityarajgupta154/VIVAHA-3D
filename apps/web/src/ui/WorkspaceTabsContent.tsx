import { useMemo, useState } from 'react';
import type { Guest, Plan, TableDef } from '@vivaha/shared';
import type { SolveUiState } from '../state/store';
import { GuestsTab } from './GuestsTab';
import { PlanTab } from './PlanTab';
import { RulesTab } from './RulesTab';
import { Tabs, type TabItem } from './base/Tabs';

export type WorkspaceTabId = 'guests' | 'rules' | 'plan';

export interface WorkspaceTabsContentProps {
  guests: Record<string, Guest>;
  tables: TableDef[];
  closedTables: string[];
  plan: Plan | null;
  solve?: SolveUiState;
  elapsedMs?: number;
  movedGuestIds: string[];
  selectedSeatId: string | null;
  invalidImportRows: Array<{ row: number; reason: string }>;
  onSolve?: () => void;
  onCancelSolve?: () => void;
  onSwitchToTop?: () => void;
  onSelectGuestSeat: (guest: Guest) => void;
  onOpenSeat: (seatId: string, wheelchair: boolean) => void;
  onFocusTable: (tableId: string) => void;
  onAddGuest: (draft: Omit<Guest, 'id'>) => void;
  onEditGuest: (id: string, draft: Omit<Guest, 'id'>) => void;
  onDeleteGuest: (id: string) => void;
  onImportCsvText: (csvText: string) => void;
  onLoadDemo: () => void;
  onAddCannot: (idA: string, idB: string) => void;
  onRemoveCannot: (idA: string, idB: string) => void;
  onAddMust: (idA: string, idB: string) => void;
  onRemoveMust: (idA: string, idB: string) => void;
  onPinGuest: (guestId: string, tableId: string, seatIndex?: number) => void;
  onUnpinGuest: (guestId: string) => void;
  onToggleClosedTable: (tableId: string) => void;
}

export function WorkspaceTabsContent(props: WorkspaceTabsContentProps): JSX.Element {
  const [activeTab, setActiveTab] = useState<WorkspaceTabId>('guests');
  const guestList = useMemo(() => Object.values(props.guests), [props.guests]);

  const confirmedCount = useMemo(
    () => guestList.filter((g) => g.rsvp === 'confirmed').length,
    [guestList],
  );
  const ruleCount = useMemo(
    () =>
      guestList.filter(
        (g) => g.cannotSitWith.length > 0 || g.mustSitWith.length > 0 || Boolean(g.pinned),
      ).length + props.closedTables.length,
    [guestList, props.closedTables.length],
  );

  const tabs: TabItem<WorkspaceTabId>[] = [
    { id: 'guests', label: 'Guests', count: guestList.length },
    { id: 'rules', label: 'Rules', count: ruleCount },
    { id: 'plan', label: 'Plan' },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Tabs
        items={tabs}
        activeId={activeTab}
        onSelect={setActiveTab}
        ariaLabel="Workspace sections"
      />

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {activeTab === 'guests' && (
          <GuestsTab
            guests={props.guests}
            plan={props.plan}
            movedGuestIds={props.movedGuestIds}
            selectedSeatId={props.selectedSeatId}
            invalidImportRows={props.invalidImportRows}
            onOpenGuest={props.onSelectGuestSeat}
            onAddGuest={props.onAddGuest}
            onEditGuest={props.onEditGuest}
            onDeleteGuest={props.onDeleteGuest}
            onImportCsvText={props.onImportCsvText}
            onLoadDemo={props.onLoadDemo}
          />
        )}

        {activeTab === 'rules' && (
          <RulesTab
            guests={props.guests}
            tables={props.tables}
            closedTables={props.closedTables}
            onAddCannot={props.onAddCannot}
            onRemoveCannot={props.onRemoveCannot}
            onAddMust={props.onAddMust}
            onRemoveMust={props.onRemoveMust}
            onPinGuest={props.onPinGuest}
            onUnpinGuest={props.onUnpinGuest}
            onToggleClosedTable={props.onToggleClosedTable}
          />
        )}

        {activeTab === 'plan' && (
          <PlanTab
            guests={props.guests}
            tables={props.tables}
            plan={props.plan}
            solve={props.solve}
            elapsedMs={props.elapsedMs}
            confirmedCount={confirmedCount}
            onSolve={props.onSolve}
            onCancelSolve={props.onCancelSolve}
            onSwitchToTop={props.onSwitchToTop}
            onFocusTable={props.onFocusTable}
            onOpenSeat={props.onOpenSeat}
          />
        )}
      </div>
    </div>
  );
}
