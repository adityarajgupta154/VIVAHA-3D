import { useMemo, useState } from 'react';
import type { Category, Delta, Guest, NewParty } from '@vivaha/shared';
import late01Data from '../../../../data/deltas/late-01.json';
import type { RepairSummary } from '../api/types';
import { Button } from './base/Button';
import { Dialog } from './base/Feedback';
import { Input } from './base/Input';

export interface LateRsvpDialogProps {
  open: boolean;
  guests: Record<string, Guest>;
  running: boolean;
  repairResult: RepairSummary | null;
  onClose: () => void;
  onRunRepair: (delta: Delta) => void;
}

export function LateRsvpDialog({
  open,
  guests,
  running,
  repairResult,
  onClose,
  onRunRepair,
}: LateRsvpDialogProps): JSX.Element {
  const [groupId, setGroupId] = useState('F_LATE_1');
  const [memberName, setMemberName] = useState('');
  const [memberAge, setMemberAge] = useState('35');
  const [memberCat, setMemberCat] = useState<Category>('family');
  const [wantsWarm, setWantsWarm] = useState(false);
  const [wheelchair, setWheelchair] = useState(false);

  const [pendingMembers, setPendingMembers] = useState<NewParty['guests']>([]);
  const [removeIds, setRemoveIds] = useState<string[]>([]);
  const [selectedRemoveId, setSelectedRemoveId] = useState('');
  const [resizes, setResizes] = useState<Delta['resize']>([]);
  const [resizeGroup, setResizeGroup] = useState('');
  const [resizeCount, setResizeCount] = useState('4');

  const guestList = useMemo(
    () => Object.values(guests).filter((g) => g.rsvp === 'confirmed').sort((a, b) => a.name.localeCompare(b.name)),
    [guests],
  );
  const groupIds = useMemo(() => {
    const set = new Set<string>();
    for (const g of guestList) if (g.groupId) set.add(g.groupId);
    return [...set].sort();
  }, [guestList]);

  const effectiveRemoveId = selectedRemoveId || guestList[0]?.id || '';
  const effectiveResizeGroup = resizeGroup || groupIds[0] || '';

  const addMember = (): void => {
    const clean = memberName.trim();
    const age = Number(memberAge);
    if (!clean || !Number.isFinite(age) || age < 0 || age > 110) return;
    setPendingMembers((prev) => [
      ...prev,
      {
        name: clean,
        age: Math.round(age),
        category: memberCat,
        groupId: groupId.trim() || 'F_LATE_1',
        wheelchair,
        medical: false,
        pregnant: false,
        wantsWarm,
        vip: memberCat === 'vip',
        hostFamily: memberCat === 'family',
        cannotSitWith: [],
        mustSitWith: [],
      },
    ]);
    setMemberName('');
  };

  const loadMehtaSample = (): void => {
    const sample = (late01Data as Delta).addParties[0];
    if (!sample) return;
    setGroupId(sample.groupId);
    setPendingMembers(sample.guests);
  };

  const hasChanges = pendingMembers.length > 0 || removeIds.length > 0 || resizes.length > 0;

  const handleRun = (): void => {
    onRunRepair({
      addParties: pendingMembers.length > 0 ? [{ groupId: groupId.trim() || 'F_LATE_1', guests: pendingMembers }] : [],
      removeGuestIds: removeIds,
      resize: resizes,
    });
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Add late RSVP"
      actions={
        <>
          <Button variant="ghost" size="compact" onClick={onClose}>
            Close
          </Button>
          <Button variant="primary" size="compact" disabled={!hasChanges || running} onClick={handleRun}>
            {running ? 'Running repair...' : 'Run repair'}
          </Button>
        </>
      }
    >
      <div className="max-h-[65vh] space-y-4 overflow-y-auto pr-1">
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold text-brown">Add a late party</h3>
            <Button variant="secondary" size="compact" onClick={loadMehtaSample}>
              Load Mehta family (6)
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Input label="Party ID" value={groupId} onChange={(e) => setGroupId(e.target.value)} />
            <Input label="Guest name" value={memberName} onChange={(e) => setMemberName(e.target.value)} placeholder="Nani Mehta" />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Input label="Age" type="number" min={0} max={110} value={memberAge} onChange={(e) => setMemberAge(e.target.value)} />
            <label className="flex flex-col gap-1 text-[14px] font-semibold text-brown">
              <span>Group</span>
              <select value={memberCat} onChange={(e) => setMemberCat(e.target.value as Category)} className="h-[44px] rounded-sm border border-line-strong bg-white px-2 text-[14px] font-normal">
                <option value="family">Family</option>
                <option value="friends">Friends</option>
                <option value="relatives">Relatives</option>
                <option value="vip">VIP</option>
              </select>
            </label>
            <div className="flex flex-col justify-end gap-1 text-[13px]">
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={wantsWarm} onChange={(e) => setWantsWarm(e.target.checked)} className="accent-maroon" />
                <span>Warm seat</span>
              </label>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={wheelchair} onChange={(e) => setWheelchair(e.target.checked)} className="accent-maroon" />
                <span>Wheelchair</span>
              </label>
            </div>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[13px] text-ink-3 tabular-nums">Queued in party: {pendingMembers.length}</span>
            <Button variant="ghost" size="compact" onClick={addMember}>
              Add person to party
            </Button>
          </div>
        </section>

        <section className="grid grid-cols-2 gap-3 border-t border-line pt-3">
          <div className="space-y-1.5">
            <h3 className="font-semibold text-brown">Cancel a guest</h3>
            <select aria-label="Guest to cancel" value={effectiveRemoveId} onChange={(e) => setSelectedRemoveId(e.target.value)} className="h-9 w-full rounded-sm border border-line-strong bg-white px-2 text-[13px]">
              {guestList.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} ({g.id})
                </option>
              ))}
            </select>
            <Button
              variant="secondary"
              size="compact"
              disabled={!effectiveRemoveId}
              onClick={() =>
                setRemoveIds((prev) => (prev.includes(effectiveRemoveId) ? prev : [...prev, effectiveRemoveId]))
              }
            >
              Add cancellation ({removeIds.length})
            </Button>
          </div>

          <div className="space-y-1.5">
            <h3 className="font-semibold text-brown">Resize a party</h3>
            <div className="flex gap-1.5">
              <select aria-label="Party to resize" value={effectiveResizeGroup} onChange={(e) => setResizeGroup(e.target.value)} className="h-9 flex-1 rounded-sm border border-line-strong bg-white px-2 text-[13px]">
                {groupIds.map((gid) => (
                  <option key={gid} value={gid}>
                    {gid}
                  </option>
                ))}
              </select>
              <input aria-label="New party size" type="number" min={1} max={10} value={resizeCount} onChange={(e) => setResizeCount(e.target.value)} className="h-9 w-14 rounded-sm border border-line-strong bg-white px-2 text-[13px] tabular-nums" />
            </div>
            <Button
              variant="secondary"
              size="compact"
              disabled={!effectiveResizeGroup}
              onClick={() =>
                setResizes((prev) => [
                  ...prev.filter((r) => r.groupId !== effectiveResizeGroup),
                  { groupId: effectiveResizeGroup, newSize: Math.max(1, Math.min(10, Number(resizeCount) || 1)) },
                ])
              }
            >
              Add resize ({resizes.length})
            </Button>
          </div>
        </section>

        {repairResult && (
          <section className="space-y-2 border-t border-line pt-3">
            <h3 className="font-semibold text-brown">Repair result</h3>
            {repairResult.movedP0 > 0 && (
              <p role="alert" className="rounded-sm bg-danger-bg px-3 py-2 text-[13px] font-semibold text-danger tabular-nums">
                Priority-0 guest moved: {repairResult.movedP0} vulnerable guest(s) changed table
              </p>
            )}
            <div className="flex flex-wrap justify-between gap-2 rounded-sm bg-ivory px-3 py-2 text-[13px] tabular-nums">
              <span>Moved: {repairResult.movedGuests.length}</span>
              <span>Stability cost: {Math.round(repairResult.stabilityScore)}</span>
              <span>
                P0:{repairResult.movedByTier.P0} P1:{repairResult.movedByTier.P1} P2:{repairResult.movedByTier.P2}
              </span>
            </div>
            {repairResult.movedGuests.length > 0 && (
              <ul className="max-h-28 space-y-1 overflow-y-auto text-[13px] tabular-nums">
                {repairResult.movedGuests.map((m) => (
                  <li key={m.guestId} className="rounded-xs border border-line bg-white px-2 py-1">
                    {guests[m.guestId]?.name ?? m.guestId} ({m.tier}): {m.from.tableId} to {m.to.tableId} seat {m.to.index + 1}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </Dialog>
  );
}
