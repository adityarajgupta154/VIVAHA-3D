import { deg, pitchTo, yawTo, type Guest, type Plan, type Vec3, type ViewBand } from '@vivaha/shared';

export const BAND_BADGE_INFO: Record<ViewBand, { label: string; className: string }> = {
  Front: { label: 'Front', className: 'bg-success-bg text-success' },
  Side: { label: 'Side', className: 'bg-blush-wash text-maroon' },
  'Over-shoulder': { label: 'Over the shoulder', className: 'bg-warning-bg text-warning' },
  'Back-turned': { label: 'Back turned', className: 'bg-danger-bg text-danger' },
};

/** Format live bearing text from the current camera eye toward the mandap focal point (PRD 6.6, DESIGN 13). */
export function computeBearingLine(eye: Vec3, mandapFocal: Vec3): string {
  const dist = Math.hypot(mandapFocal.x - eye.x, mandapFocal.y - eye.y, mandapFocal.z - eye.z);
  const yawDeg = deg(yawTo(eye, mandapFocal));
  const pitchDeg = deg(pitchTo(eye, mandapFocal));

  const absYaw = Math.round(Number(Math.abs(yawDeg).toFixed(1)));
  const absPitch = Math.round(Number(Math.abs(pitchDeg).toFixed(1)));

  const horizText =
    absYaw === 0 ? 'ahead' : `${absYaw} degrees ${yawDeg > 0 ? 'right' : 'left'}`;
  const vertText =
    absPitch === 0 ? 'level' : `${absPitch} degrees ${pitchDeg > 0 ? 'up' : 'down'}`;

  return `Mandap ${dist.toFixed(1)} m, ${horizText}, ${vertText}`;
}

export type GuestSeatLookup =
  | { status: 'loading' }
  | { status: 'seated'; seatId: string; wheelchair: boolean }
  | { status: 'unseated' };

/** Resolve a guest ID against the active seating plan; distinguishes still-loading vs unseated (PRD 6.4, 6.9). */
export function resolveGuestSeatTarget(
  guestId: string,
  plan: Plan | null,
  guestsById: Record<string, Guest>,
): GuestSeatLookup {
  if (!plan) return { status: 'loading' };
  const assignment = plan.assignments.find((a) => a.guestId === guestId);
  if (!assignment) return { status: 'unseated' };
  const seatId = `${assignment.tableId}-S${String(assignment.seatIndex).padStart(2, '0')}`;
  return {
    status: 'seated',
    seatId,
    wheelchair: Boolean(guestsById[guestId]?.wheelchair),
  };
}

/** Extract a `#Gxxxx` share-link guest ID from `window.location.hash` (PRD 6.9). */
export function parseShareGuestHash(hash: string): string | null {
  const trimmed = hash.trim();
  const match = /^#(G[A-Za-z0-9_-]+)$/.exec(trimmed);
  return match ? match[1] : null;
}
