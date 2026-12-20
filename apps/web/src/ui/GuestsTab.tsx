import { useMemo, useRef, useState } from 'react';
import type { Category, Guest, Plan, Rsvp } from '@vivaha/shared';
import { GuestFormDialog } from './GuestFormDialog';
import { Button } from './base/Button';
import { Badge, MovedChip, ZoneChip } from './base/ChipAndBadge';
import { DataTable, type DataColumn } from './base/DataTable';
import { EmptyState } from './base/Feedback';
import { SearchInput } from './base/Input';

export type NeedsFilter = 'all' | 'wheelchair' | 'medical' | 'pregnant' | 'wantsWarm';

export interface GuestsTabProps {
  guests: Record<string, Guest>;
  plan: Plan | null;
  movedGuestIds: string[];
  selectedSeatId: string | null;
  invalidImportRows: Array<{ row: number; reason: string }>;
  onOpenGuest: (guest: Guest) => void;
  onAddGuest: (draft: Omit<Guest, 'id'>) => void;
  onEditGuest: (id: string, draft: Omit<Guest, 'id'>) => void;
  onDeleteGuest: (id: string) => void;
  onImportCsvText: (csvText: string) => void;
  onLoadDemo: () => void;
}

export function GuestsTab({
  guests,
  plan,
  movedGuestIds,
  selectedSeatId,
  invalidImportRows,
  onOpenGuest,
  onAddGuest,
  onEditGuest,
  onDeleteGuest,
  onImportCsvText,
  onLoadDemo,
}: GuestsTabProps): JSX.Element {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | Category>('all');
  const [rsvpFilter, setRsvpFilter] = useState<'all' | Rsvp>('all');
  const [needsFilter, setNeedsFilter] = useState<NeedsFilter>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Guest | null>(null);

  const guestList = useMemo(
    () => Object.values(guests).sort((a, b) => a.id.localeCompare(b.id)),
    [guests],
  );
  const movedSet = useMemo(() => new Set(movedGuestIds), [movedGuestIds]);
  const conflictSet = useMemo(() => {
    const ids = new Set<string>();
    for (const v of plan?.violations ?? []) {
      for (const gid of v.guestIds) ids.add(gid);
    }
    return ids;
  }, [plan]);

  const seatOfGuest = useMemo(() => {
    const map = new Map<string, { seatId: string; label: string }>();
    for (const a of plan?.assignments ?? []) {
      map.set(a.guestId, {
        seatId: `${a.tableId}-S${String(a.seatIndex).padStart(2, '0')}`,
        label: `Table ${a.tableId.slice(1)}, seat ${a.seatIndex + 1}`,
      });
    }
    return map;
  }, [plan]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return guestList.filter((g) => {
      if (catFilter !== 'all' && g.category !== catFilter) return false;
      if (rsvpFilter !== 'all' && g.rsvp !== rsvpFilter) return false;
      if (needsFilter !== 'all' && !g[needsFilter]) return false;
      if (!q) return true;
      return (
        g.name.toLowerCase().includes(q) ||
        g.id.toLowerCase().includes(q) ||
        (g.groupId ?? '').toLowerCase().includes(q)
      );
    });
  }, [guestList, query, catFilter, rsvpFilter, needsFilter]);

  const columns: DataColumn<Guest>[] = [
    {
      key: 'guest',
      header: 'Guest',
      headerClassName: 'min-w-0',
      cellClassName: 'min-w-0 overflow-hidden',
      render: (g) => {
        const seatInfo = seatOfGuest.get(g.id);
        return (
          <div className="min-w-0 py-1">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="truncate font-medium text-brown">{g.name}</span>
              {movedSet.has(g.id) && <MovedChip />}
              {conflictSet.has(g.id) && <Badge tone="danger">Conflict</Badge>}
            </div>
            <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[13px] text-ink-3 tabular-nums">
              <span className="truncate">{seatInfo ? seatInfo.label : 'Not seated'}</span>
              <ZoneChip zone={g.category} label={g.category} />
            </div>
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      numeric: true,
      headerClassName: 'w-[116px] whitespace-nowrap',
      cellClassName: 'w-[116px] whitespace-nowrap',
      render: (g) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => {
              setEditing(g);
              setFormOpen(true);
            }}
            aria-label={`Edit ${g.name}`}
            className="min-h-[44px] min-w-[44px] rounded-xs px-2 py-1 text-[13px] font-medium text-maroon hover:bg-blush-wash md:min-h-0 md:min-w-0"
          >
            Edit
          </button>
          <button
            type="button"
            onClick={() => onDeleteGuest(g.id)}
            aria-label={`Remove ${g.name}`}
            className="min-h-[44px] min-w-[44px] rounded-xs px-2 py-1 text-[13px] font-medium text-danger hover:bg-danger-bg md:min-h-0 md:min-w-0"
          >
            Remove
          </button>
        </div>
      ),
    },
  ];

  const handleFileChange = (file: File | undefined): void => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onImportCsvText(reader.result);
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-3">
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,text/csv"
        aria-label="Choose CSV file"
        className="sr-only"
        onChange={(e) => {
          handleFileChange(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      <div className="flex flex-wrap gap-1.5">
        <Button variant="secondary" size="compact" onClick={() => fileInputRef.current?.click()}>
          Import CSV
        </Button>
        <Button variant="primary" size="compact" onClick={onLoadDemo}>
          Load demo wedding
        </Button>
        <Button
          variant="ghost"
          size="compact"
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
        >
          Add guest
        </Button>
      </div>

      {invalidImportRows.length > 0 && (
        <div role="alert" className="rounded-sm border border-danger/30 bg-danger-bg p-3 text-[13px] text-brown">
          <p className="font-semibold text-danger">
            Skipped {invalidImportRows.length} invalid CSV row(s)
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {invalidImportRows.slice(0, 5).map((item) => (
              <li key={`${item.row}-${item.reason}`}>
                Row {item.row}: {item.reason}
              </li>
            ))}
          </ul>
        </div>
      )}

      <SearchInput
        label="Search guests"
        hideLabel
        placeholder="Search guests by name or ID"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      <div className="grid grid-cols-2 gap-1.5">
        <select
          aria-label="Filter by group"
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value as 'all' | Category)}
          className="h-9 w-full min-w-0 truncate rounded-sm border border-line-strong bg-white px-2 text-[13px] text-brown"
        >
          <option value="all">All groups</option>
          <option value="family">Family</option>
          <option value="friends">Friends</option>
          <option value="relatives">Relatives</option>
          <option value="vip">VIP</option>
        </select>

        <select
          aria-label="Filter by RSVP"
          value={rsvpFilter}
          onChange={(e) => setRsvpFilter(e.target.value as 'all' | Rsvp)}
          className="h-9 w-full min-w-0 truncate rounded-sm border border-line-strong bg-white px-2 text-[13px] text-brown"
        >
          <option value="all">All RSVPs</option>
          <option value="confirmed">Confirmed</option>
          <option value="pending">Pending</option>
          <option value="cancelled">Cancelled</option>
        </select>

        <select
          aria-label="Filter by need"
          value={needsFilter}
          onChange={(e) => setNeedsFilter(e.target.value as NeedsFilter)}
          className="col-span-2 h-9 w-full min-w-0 truncate rounded-sm border border-line-strong bg-white px-2 text-[13px] text-brown"
        >
          <option value="all">All needs</option>
          <option value="wheelchair">Wheelchair</option>
          <option value="medical">Medical</option>
          <option value="pregnant">Pregnant</option>
          <option value="wantsWarm">Wants warm</option>
        </select>
      </div>

      {guestList.length === 0 ? (
        <EmptyState message="No guests yet. Import a CSV or load the demo wedding." />
      ) : filtered.length === 0 ? (
        <EmptyState message="No guests match the current filters." />
      ) : (
        <DataTable
          rows={filtered}
          columns={columns}
          getRowKey={(g) => seatOfGuest.get(g.id)?.seatId ?? g.id}
          selectedKey={selectedSeatId}
          onSelectRow={onOpenGuest}
          caption="Wedding guest list"
          tableFixed
        />
      )}

      <GuestFormDialog
        open={formOpen}
        editingGuest={editing}
        onClose={() => setFormOpen(false)}
        onSave={(draft) => {
          if (editing) onEditGuest(editing.id, draft);
          else onAddGuest(draft);
        }}
      />
    </div>
  );
}
