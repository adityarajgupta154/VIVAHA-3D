import { useRef, useState } from 'react';
import { Button } from './base/Button';
import { WorkspaceTabsContent, type WorkspaceTabsContentProps } from './WorkspaceTabsContent';

export type SheetSnap = '96px' | '50vh' | '90vh';

export interface MobileSheetProps extends WorkspaceTabsContentProps {
  onAddLateRsvp?: () => void;
  onShare?: () => void;
}

const SNAP_ORDER: readonly SheetSnap[] = ['96px', '50vh', '90vh'];

const SNAP_HEIGHT_CLASS: Record<SheetSnap, string> = {
  '96px': 'h-[96px]',
  '50vh': 'h-[50vh]',
  '90vh': 'h-[90vh]',
};

export function MobileSheet({ onAddLateRsvp, onShare, ...props }: MobileSheetProps): JSX.Element {
  const [snap, setSnap] = useState<SheetSnap>('96px');
  const dragStartY = useRef<number | null>(null);
  const didDrag = useRef(false);

  const cycleSnap = (): void => {
    if (didDrag.current) {
      didDrag.current = false;
      return;
    }
    const idx = SNAP_ORDER.indexOf(snap);
    setSnap(SNAP_ORDER[(idx + 1) % SNAP_ORDER.length]);
  };

  return (
    <section
      aria-label="Workspace drawer"
      data-sheet-snap={snap}
      className={`fixed inset-x-0 bottom-0 z-30 flex flex-col rounded-t-md border-t border-line bg-surface shadow-2 transition-[height] duration-150 md:hidden ${SNAP_HEIGHT_CLASS[snap]}`}
    >
      <button
        type="button"
        onClick={cycleSnap}
        onPointerDown={(e) => {
          dragStartY.current = e.clientY;
          didDrag.current = false;
          e.currentTarget.setPointerCapture?.(e.pointerId);
        }}
        onPointerCancel={() => {
          dragStartY.current = null;
          didDrag.current = false;
        }}
        onPointerUp={(e) => {
          if (dragStartY.current === null) return;
          const dy = e.clientY - dragStartY.current;
          dragStartY.current = null;
          if (Math.abs(dy) > 8) {
            didDrag.current = true;
          }
          const idx = SNAP_ORDER.indexOf(snap);
          if (dy < -24 && idx < SNAP_ORDER.length - 1) setSnap(SNAP_ORDER[idx + 1]);
          else if (dy > 24 && idx > 0) setSnap(SNAP_ORDER[idx - 1]);
        }}
        aria-label={`Resize workspace sheet, currently ${snap}`}
        className="flex min-h-[44px] w-full shrink-0 touch-none flex-col items-center justify-center gap-1 px-4"
      >
        <span aria-hidden="true" className="h-1 w-10 rounded-full bg-line-strong" />
        <span className="text-[13px] font-medium text-ink-3">
          {snap === '96px' ? 'Drag handle for guests, rules, and plan' : 'Guests, rules, and plan'}
        </span>
      </button>

      {snap !== '96px' && (onAddLateRsvp || onShare) && (
        <div className="flex shrink-0 items-center gap-2 border-b border-line px-4 py-2">
          {onAddLateRsvp && (
            <Button variant="secondary" size="compact" onClick={onAddLateRsvp}>
              Add late RSVP
            </Button>
          )}
          {onShare && (
            <Button variant="ghost" size="compact" onClick={onShare}>
              Share
            </Button>
          )}
        </div>
      )}

      {snap !== '96px' && <WorkspaceTabsContent {...props} />}
    </section>
  );
}
