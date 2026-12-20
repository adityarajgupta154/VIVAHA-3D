import { useMemo, useState } from 'react';
import type { Assignment, Guest } from '@vivaha/shared';
import { Button } from './base/Button';
import { Dialog } from './base/Feedback';
import { encodeQrMatrix, qrToSvgPath } from './qrCode';

export interface ShareSeatDialogProps {
  open: boolean;
  guests: Record<string, Guest>;
  selectedSeatId: string | null;
  assignments: Assignment[];
  origin: string;
  onClose: () => void;
  onCopied: (msg: string) => void;
}

export function ShareSeatDialog({
  open,
  guests,
  selectedSeatId,
  assignments,
  origin,
  onClose,
  onCopied,
}: ShareSeatDialogProps): JSX.Element {
  const seatedList = useMemo(() => {
    const byId = new Map(assignments.map((a) => [a.guestId, a]));
    return Object.values(guests)
      .filter((g) => byId.has(g.id))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((g) => ({ guest: g, assign: byId.get(g.id)! }));
  }, [guests, assignments]);

  const initialGuestId = useMemo(() => {
    if (selectedSeatId) {
      const [tid, sPart] = selectedSeatId.split('-S');
      const idx = Number(sPart);
      const match = assignments.find((a) => a.tableId === tid && a.seatIndex === idx);
      if (match) return match.guestId;
    }
    return seatedList[0]?.guest.id ?? '';
  }, [selectedSeatId, assignments, seatedList]);

  const [pickedGuestId, setPickedGuestId] = useState('');
  const activeGuestId = pickedGuestId || initialGuestId;
  const activeEntry = seatedList.find((x) => x.guest.id === activeGuestId) ?? seatedList[0];

  const shareUrl = useMemo(() => {
    if (!activeEntry) return '';
    const token = activeEntry.guest.shareToken ?? activeEntry.guest.id;
    return `${origin.replace(/\/+$/, '')}/seat/${encodeURIComponent(token)}`;
  }, [activeEntry, origin]);

  const qrData = useMemo(() => {
    if (!shareUrl) return null;
    try {
      const matrix = encodeQrMatrix(shareUrl);
      return { size: matrix.length, path: qrToSvgPath(matrix) };
    } catch {
      return null;
    }
  }, [shareUrl]);

  const handleCopy = async (): Promise<void> => {
    if (!shareUrl) return;
    try {
      await globalThis.navigator?.clipboard?.writeText(shareUrl);
      onCopied('Share seat link copied');
    } catch {
      onCopied('Ready to copy seat link');
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Share seat link"
      actions={
        <>
          <Button variant="ghost" size="compact" onClick={onClose}>
            Close
          </Button>
          <Button variant="primary" size="compact" disabled={!shareUrl} onClick={() => void handleCopy()}>
            Share seat link
          </Button>
        </>
      }
    >
      {seatedList.length === 0 ? (
        <p>Solve seating first to create guest share links.</p>
      ) : (
        <div className="space-y-4">
          <label className="flex flex-col gap-1 text-[14px] font-semibold text-brown">
            <span>Guest</span>
            <select
              value={activeEntry?.guest.id ?? ''}
              onChange={(e) => setPickedGuestId(e.target.value)}
              className="h-[44px] rounded-sm border border-line-strong bg-white px-3 text-[14px] font-normal"
            >
              {seatedList.map(({ guest, assign }) => (
                <option key={guest.id} value={guest.id}>
                  {guest.name} (Table {assign.tableId.slice(1)}, seat {assign.seatIndex + 1})
                </option>
              ))}
            </select>
          </label>

          {qrData && (
            <div className="flex flex-col items-center gap-2 rounded-md border border-line bg-white p-4">
              <svg
                role="img"
                aria-label={`QR code for ${activeEntry?.guest.name ?? 'guest'} seat link`}
                viewBox={`-2 -2 ${qrData.size + 4} ${qrData.size + 4}`}
                className="h-40 w-40 fill-brown"
              >
                <path d={qrData.path} />
              </svg>
              <a
                href={shareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="max-w-full truncate text-[13px] font-medium text-maroon hover:underline"
              >
                {shareUrl}
              </a>
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}
