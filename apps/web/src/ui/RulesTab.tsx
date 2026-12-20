import { useMemo, useState } from 'react';
import type { Guest, TableDef } from '@vivaha/shared';
import { Button } from './base/Button';
import { EmptyState } from './base/Feedback';

export interface RulesTabProps {
  guests: Record<string, Guest>;
  tables: TableDef[];
  closedTables: string[];
  onAddCannot: (idA: string, idB: string) => void;
  onRemoveCannot: (idA: string, idB: string) => void;
  onAddMust: (idA: string, idB: string) => void;
  onRemoveMust: (idA: string, idB: string) => void;
  onPinGuest: (guestId: string, tableId: string, seatIndex?: number) => void;
  onUnpinGuest: (guestId: string) => void;
  onToggleClosedTable: (tableId: string) => void;
}

function uniquePairs(guests: Record<string, Guest>, key: 'cannotSitWith' | 'mustSitWith'): Array<[Guest, Guest]> {
  const seen = new Set<string>();
  const pairs: Array<[Guest, Guest]> = [];
  for (const g of Object.values(guests)) {
    for (const otherId of g[key]) {
      const other = guests[otherId];
      if (!other || other.id === g.id) continue;
      const pairKey = g.id < other.id ? `${g.id}|${other.id}` : `${other.id}|${g.id}`;
      if (seen.has(pairKey)) continue;
      seen.add(pairKey);
      pairs.push(g.id < other.id ? [g, other] : [other, g]);
    }
  }
  return pairs.sort((a, b) => a[0].id.localeCompare(b[0].id));
}

export function RulesTab({
  guests,
  tables,
  closedTables,
  onAddCannot,
  onRemoveCannot,
  onAddMust,
  onRemoveMust,
  onPinGuest,
  onUnpinGuest,
  onToggleClosedTable,
}: RulesTabProps): JSX.Element {
  const guestList = useMemo(
    () => Object.values(guests).sort((a, b) => a.name.localeCompare(b.name)),
    [guests],
  );
  const [guestA, setGuestA] = useState('');
  const [guestB, setGuestB] = useState('');
  const [pinGuestId, setPinGuestId] = useState('');
  const [pinTableId, setPinTableId] = useState(tables[0]?.id ?? 'T01');
  const [pinSeatStr, setPinSeatStr] = useState('');

  const cannotPairs = useMemo(() => uniquePairs(guests, 'cannotSitWith'), [guests]);
  const mustPairs = useMemo(() => uniquePairs(guests, 'mustSitWith'), [guests]);
  const pinnedGuests = useMemo(
    () => Object.values(guests).filter((g) => Boolean(g.pinned)).sort((a, b) => a.id.localeCompare(b.id)),
    [guests],
  );
  const closedSet = useMemo(() => new Set(closedTables), [closedTables]);

  const effectiveA = guestA || guestList[0]?.id || '';
  const effectiveB = guestB || guestList[1]?.id || '';
  const effectivePinGuest = pinGuestId || guestList[0]?.id || '';

  return (
    <div className="space-y-5 text-[14px] text-brown">
      {guestList.length < 2 ? (
        <EmptyState message="Load guests first to add cannot-sit-with, must-sit-with, or pinned rules." />
      ) : (
        <>
          <section className="space-y-2">
            <h3 className="font-semibold">Pair rules</h3>
            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="First guest for rule"
                value={effectiveA}
                onChange={(e) => setGuestA(e.target.value)}
                className="h-9 rounded-sm border border-line-strong bg-white px-2 text-[13px]"
              >
                {guestList.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.id})
                  </option>
                ))}
              </select>
              <select
                aria-label="Second guest for rule"
                value={effectiveB}
                onChange={(e) => setGuestB(e.target.value)}
                className="h-9 rounded-sm border border-line-strong bg-white px-2 text-[13px]"
              >
                {guestList.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.id})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="compact"
                disabled={!effectiveA || !effectiveB || effectiveA === effectiveB}
                onClick={() => onAddCannot(effectiveA, effectiveB)}
              >
                Cannot sit together
              </Button>
              <Button
                variant="ghost"
                size="compact"
                disabled={!effectiveA || !effectiveB || effectiveA === effectiveB}
                onClick={() => onAddMust(effectiveA, effectiveB)}
              >
                Must sit together
              </Button>
            </div>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-semibold">Cannot sit with ({cannotPairs.length})</h3>
            {cannotPairs.map(([a, b]) => (
              <div
                key={`${a.id}-${b.id}`}
                className="flex items-center justify-between gap-2 rounded-sm border border-line bg-ivory/60 px-2.5 py-1.5 text-[13px]"
              >
                <span className="truncate">
                  {a.name} and {b.name}
                </span>
                <button
                  type="button"
                  onClick={() => onRemoveCannot(a.id, b.id)}
                  className="text-danger hover:underline"
                >
                  Remove
                </button>
              </div>
            ))}
          </section>

          <section className="space-y-1.5">
            <h3 className="font-semibold">Must sit with ({mustPairs.length})</h3>
            {mustPairs.map(([a, b]) => (
              <div
                key={`${a.id}-${b.id}`}
                className="flex items-center justify-between gap-2 rounded-sm border border-line bg-ivory/60 px-2.5 py-1.5 text-[13px]"
              >
                <span className="truncate">
                  {a.name} and {b.name}
                </span>
                <button
                  type="button"
                  onClick={() => onRemoveMust(a.id, b.id)}
                  className="text-danger hover:underline"
                >
                  Remove
                </button>
              </div>
            ))}
          </section>

          <section className="space-y-2">
            <h3 className="font-semibold">Pinned seats ({pinnedGuests.length})</h3>
            <div className="grid grid-cols-3 gap-1.5">
              <select
                aria-label="Guest to pin"
                value={effectivePinGuest}
                onChange={(e) => setPinGuestId(e.target.value)}
                className="col-span-2 h-9 rounded-sm border border-line-strong bg-white px-2 text-[13px]"
              >
                {guestList.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Table to pin"
                value={pinTableId}
                onChange={(e) => setPinTableId(e.target.value)}
                className="h-9 rounded-sm border border-line-strong bg-white px-2 text-[13px]"
              >
                {tables.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.id}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <select
                aria-label="Seat index to pin"
                value={pinSeatStr}
                onChange={(e) => setPinSeatStr(e.target.value)}
                className="h-9 rounded-sm border border-line-strong bg-white px-2 text-[13px]"
              >
                <option value="">Any seat</option>
                {Array.from({ length: 10 }, (_, idx) => (
                  <option key={idx} value={String(idx)}>
                    Seat {idx + 1}
                  </option>
                ))}
              </select>
              <Button
                variant="secondary"
                size="compact"
                onClick={() =>
                  onPinGuest(
                    effectivePinGuest,
                    pinTableId,
                    pinSeatStr === '' ? undefined : Number(pinSeatStr),
                  )
                }
              >
                Pin guest
              </Button>
            </div>
            {pinnedGuests.map((g) => (
              <div
                key={g.id}
                className="flex items-center justify-between gap-2 rounded-sm border border-line bg-ivory/60 px-2.5 py-1.5 text-[13px]"
              >
                <span className="truncate tabular-nums">
                  {g.name} at {g.pinned!.tableId}
                  {g.pinned!.seatIndex !== undefined ? `, seat ${g.pinned!.seatIndex + 1}` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => onUnpinGuest(g.id)}
                  className="text-danger hover:underline"
                >
                  Unpin
                </button>
              </div>
            ))}
          </section>
        </>
      )}

      <section className="space-y-2">
        <h3 className="font-semibold">Closed tables ({closedTables.length})</h3>
        <div className="grid grid-cols-5 gap-1">
          {tables.map((t) => {
            const isClosed = closedSet.has(t.id);
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={isClosed}
                onClick={() => onToggleClosedTable(t.id)}
                className={`h-8 rounded-xs border text-[12px] font-semibold tabular-nums transition-colors duration-150 ${
                  isClosed
                    ? 'border-danger bg-danger-bg text-danger'
                    : 'border-line bg-white text-brown hover:bg-ivory'
                }`}
              >
                {t.id}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
