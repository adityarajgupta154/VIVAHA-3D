import { Button } from './base/Button';
import { Dialog } from './base/Feedback';

export interface HelpDialogProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS: readonly { key: string; action: string }[] = [
  { key: 'Drag or touch', action: 'Look around or orbit' },
  { key: 'Arrows or WASD', action: 'Turn or tilt in Seat view (hold Shift for fast turn)' },
  { key: 'Scroll or + / -', action: 'Zoom camera field of view or Top zoom' },
  { key: 'R', action: 'Face the mandap in Seat view' },
  { key: 'T', action: 'Toggle gaze between mandap and your table' },
  { key: ', and . (or Q / E)', action: 'Previous or next seat at this table' },
  { key: '[ and ]', action: 'Previous or next table in Seat view' },
  { key: '[', action: 'Collapse or open the left panel' },
  { key: 'W', action: 'Toggle the Winter warmth overlay' },
  { key: 'V', action: 'Show or hide the minimap gaze cone' },
  { key: 'Enter', action: 'Open selected table or fly to selected seat' },
  { key: 'Esc', action: 'Leave Seat view or return to the previous view' },
  { key: '?', action: 'Open or close this shortcuts dialog' },
];

export function HelpDialog({ open, onClose }: HelpDialogProps): JSX.Element {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Keyboard shortcuts"
      actions={
        <Button variant="primary" size="compact" onClick={onClose}>
          Close
        </Button>
      }
    >
      <dl className="divide-y divide-line">
        {SHORTCUTS.map((item) => (
          <div key={`${item.key}-${item.action}`} className="flex items-center justify-between gap-4 py-2">
            <dt className="font-semibold text-brown">{item.key}</dt>
            <dd className="text-right text-ink-2">{item.action}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}
