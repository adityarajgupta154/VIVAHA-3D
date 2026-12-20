import { BrandMark, HelpCircleIcon, PanelLeftIcon } from './icons';
import { Button } from './base/Button';

export interface TopBarProps {
  eventTitle: string;
  panelCollapsed: boolean;
  onTogglePanel: () => void;
  onAddLateRsvp: () => void;
  onShare: () => void;
  onSolve: () => void;
  onOpenHelp: () => void;
}

export function TopBar({
  eventTitle,
  panelCollapsed,
  onTogglePanel,
  onAddLateRsvp,
  onShare,
  onSolve,
  onOpenHelp,
}: TopBarProps): JSX.Element {
  return (
    <header className="flex h-[52px] shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-3 md:h-[56px] md:px-4">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onTogglePanel}
          aria-pressed={!panelCollapsed}
          aria-label={panelCollapsed ? 'Open side panel' : 'Collapse side panel'}
          title="Toggle side panel ([)"
          className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-sm text-brown transition-colors duration-150 hover:bg-ivory md:inline-flex"
        >
          <PanelLeftIcon size={18} />
        </button>

        <div className="flex items-center gap-2">
          <BrandMark size={28} />
          <span className="font-display text-[24px] leading-none tracking-[-0.01em] text-maroon">
            Vivaha
          </span>
        </div>

        <span className="hidden truncate text-[14px] text-ink-2 sm:inline">{eventTitle}</span>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Button
          variant="secondary"
          size="compact"
          onClick={onAddLateRsvp}
          className="hidden md:inline-flex"
        >
          Add late RSVP
        </Button>

        <Button
          variant="ghost"
          size="compact"
          onClick={onShare}
          className="hidden md:inline-flex"
        >
          Share
        </Button>

        <button
          type="button"
          onClick={onOpenHelp}
          aria-label="Keyboard shortcuts"
          title="Keyboard shortcuts (?)"
          className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-sm text-brown transition-colors duration-150 hover:bg-ivory md:h-[36px] md:w-[36px]"
        >
          <HelpCircleIcon size={18} />
        </button>

        <Button variant="primary" size="compact" onClick={onSolve}>
          <span className="md:hidden">Solve</span>
          <span className="hidden md:inline">Solve seating</span>
        </Button>
      </div>
    </header>
  );
}
