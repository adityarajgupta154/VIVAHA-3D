import { useEffect, useState } from 'react';
import type { Category, Guest, Rsvp } from '@vivaha/shared';
import { Button } from './base/Button';
import { Dialog } from './base/Feedback';
import { Input } from './base/Input';

export interface GuestFormDialogProps {
  open: boolean;
  editingGuest: Guest | null;
  onClose: () => void;
  onSave: (draft: Omit<Guest, 'id'>) => void;
}

const CATEGORIES: readonly { id: Category; label: string }[] = [
  { id: 'family', label: 'Family' },
  { id: 'relatives', label: 'Relatives' },
  { id: 'friends', label: 'Friends' },
  { id: 'vip', label: 'VIP' },
];

const RSVPS: readonly { id: Rsvp; label: string }[] = [
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'pending', label: 'Pending' },
  { id: 'cancelled', label: 'Cancelled' },
];

export function GuestFormDialog({
  open,
  editingGuest,
  onClose,
  onSave,
}: GuestFormDialogProps): JSX.Element {
  const [name, setName] = useState('');
  const [ageStr, setAgeStr] = useState('30');
  const [category, setCategory] = useState<Category>('family');
  const [groupId, setGroupId] = useState('');
  const [rsvp, setRsvp] = useState<Rsvp>('confirmed');
  const [wheelchair, setWheelchair] = useState(false);
  const [medical, setMedical] = useState(false);
  const [pregnant, setPregnant] = useState(false);
  const [wantsWarm, setWantsWarm] = useState(false);
  const [vip, setVip] = useState(false);
  const [hostFamily, setHostFamily] = useState(false);
  const [error, setError] = useState<string | undefined>();

  useEffect(() => {
    if (!open) return;
    setError(undefined);
    if (editingGuest) {
      setName(editingGuest.name);
      setAgeStr(String(editingGuest.age));
      setCategory(editingGuest.category);
      setGroupId(editingGuest.groupId ?? '');
      setRsvp(editingGuest.rsvp);
      setWheelchair(editingGuest.wheelchair);
      setMedical(editingGuest.medical);
      setPregnant(editingGuest.pregnant);
      setWantsWarm(editingGuest.wantsWarm);
      setVip(editingGuest.vip);
      setHostFamily(editingGuest.hostFamily);
    } else {
      setName('');
      setAgeStr('30');
      setCategory('family');
      setGroupId('');
      setRsvp('confirmed');
      setWheelchair(false);
      setMedical(false);
      setPregnant(false);
      setWantsWarm(false);
      setVip(false);
      setHostFamily(false);
    }
  }, [open, editingGuest]);

  const handleSubmit = (): void => {
    const cleanName = name.trim();
    const age = Number(ageStr);
    if (!cleanName) {
      setError('Enter the guest name');
      return;
    }
    if (!Number.isFinite(age) || age < 0 || age > 110) {
      setError('Age must be between 0 and 110');
      return;
    }
    onSave({
      name: cleanName,
      age: Math.round(age),
      category,
      groupId: groupId.trim() || null,
      rsvp,
      wheelchair,
      medical,
      pregnant,
      wantsWarm,
      vip,
      hostFamily,
      cannotSitWith: editingGuest?.cannotSitWith ?? [],
      mustSitWith: editingGuest?.mustSitWith ?? [],
      pinned: editingGuest?.pinned,
      shareToken: editingGuest?.shareToken,
    });
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={editingGuest ? 'Edit guest' : 'Add guest'}
      actions={
        <>
          <Button variant="ghost" size="compact" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" size="compact" onClick={handleSubmit}>
            Save guest
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Input
          label="Full name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Rajesh Sharma"
          error={error?.includes('name') ? error : undefined}
        />

        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Age"
            type="number"
            min={0}
            max={110}
            value={ageStr}
            onChange={(e) => setAgeStr(e.target.value)}
            error={error?.includes('Age') ? error : undefined}
          />
          <Input
            label="Party or family ID"
            value={groupId}
            onChange={(e) => setGroupId(e.target.value)}
            placeholder="F012"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-[14px] font-semibold text-brown">
            <span>Group</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as Category)}
              className="h-[44px] rounded-sm border border-line-strong bg-white px-3 text-[14px] font-normal text-brown"
            >
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[14px] font-semibold text-brown">
            <span>RSVP status</span>
            <select
              value={rsvp}
              onChange={(e) => setRsvp(e.target.value as Rsvp)}
              className="h-[44px] rounded-sm border border-line-strong bg-white px-3 text-[14px] font-normal text-brown"
            >
              {RSVPS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <fieldset className="grid grid-cols-2 gap-2 pt-1 text-[14px] text-brown">
          <legend className="mb-1 font-semibold">Needs and roles</legend>
          <FlagCheck label="Wheelchair access" checked={wheelchair} onChange={setWheelchair} />
          <FlagCheck label="Medical need" checked={medical} onChange={setMedical} />
          <FlagCheck label="Pregnant" checked={pregnant} onChange={setPregnant} />
          <FlagCheck label="Prefers warmth" checked={wantsWarm} onChange={setWantsWarm} />
          <FlagCheck label="VIP guest" checked={vip} onChange={setVip} />
          <FlagCheck label="Host family" checked={hostFamily} onChange={setHostFamily} />
        </fieldset>
      </div>
    </Dialog>
  );
}

function FlagCheck({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}): JSX.Element {
  return (
    <label className="flex min-h-[32px] items-center gap-2">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 accent-maroon"
      />
      <span>{label}</span>
    </label>
  );
}
