import type { Delta, Guest } from '@vivaha/shared';

export function applyDeltaToGuests(guests: Guest[], delta: Delta): Guest[] {
  const removeSet = new Set(delta.removeGuestIds);
  const next = guests.map((g) =>
    removeSet.has(g.id) ? { ...g, rsvp: 'cancelled' as const } : { ...g },
  );

  const existingIds = new Set(next.map((g) => g.id));
  let maxDeltaSeq = 0;
  for (const id of existingIds) {
    const m = /^G_DELTA_(\d+)$/.exec(id);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxDeltaSeq) maxDeltaSeq = n;
    }
  }
  let deltaSeq = maxDeltaSeq + 1;
  const nextDeltaId = (): string => {
    let id = `G_DELTA_${String(deltaSeq++).padStart(4, '0')}`;
    while (existingIds.has(id)) {
      id = `G_DELTA_${String(deltaSeq++).padStart(4, '0')}`;
    }
    existingIds.add(id);
    return id;
  };

  for (const party of delta.addParties) {
    for (const member of party.guests) {
      next.push({
        ...member,
        id: nextDeltaId(),
        groupId: member.groupId ?? party.groupId,
        rsvp: 'confirmed',
      });
    }
  }

  for (const r of delta.resize) {
    const members = next.filter((g) => g.groupId === r.groupId && g.rsvp === 'confirmed');
    if (r.newSize < members.length) {
      for (const drop of members.slice(r.newSize)) {
        drop.rsvp = 'cancelled';
      }
    } else if (r.newSize > members.length && members.length > 0) {
      const template = members[0];
      for (let k = members.length; k < r.newSize; k++) {
        next.push({
          ...template,
          id: nextDeltaId(),
          name: `${template.name} +${k - members.length + 1}`,
          wheelchair: false,
          pinned: undefined,
          cannotSitWith: [],
          mustSitWith: [],
        });
      }
    }
  }

  return next;
}
