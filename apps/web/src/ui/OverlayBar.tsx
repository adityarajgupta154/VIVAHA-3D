import type { EngineOverlays, EngineView } from '../engine/types';
import { WinterKey } from './WinterKey';
import { AlertTriangleIcon, LayersIcon, ThermometerIcon } from './icons';

export interface OverlayBarProps {
  view: EngineView;
  overlays: EngineOverlays;
  onToggle: (key: 'winter' | 'zones' | 'conflicts') => void;
}

export function OverlayBar({ overlays, onToggle }: OverlayBarProps): JSX.Element {
  return (
    <div
      className="absolute bottom-[108px] left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-2 md:bottom-4"
    >
      {overlays.winter && <WinterKey />}

      <div
        role="group"
        aria-label="Scene overlays"
        className="flex items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-surface/[0.92] p-1 shadow-1 backdrop-blur-[10px]"
      >
        <OverlayPill
          label="Winter"
          title="Toggle winter overlay (W)"
          active={overlays.winter}
          onClick={() => onToggle('winter')}
        >
          <ThermometerIcon size={18} />
        </OverlayPill>

        <OverlayPill
          label="Zones"
          title="Toggle table zone colours"
          active={overlays.zones}
          onClick={() => onToggle('zones')}
        >
          <LayersIcon size={18} />
        </OverlayPill>

        <OverlayPill
          label="Conflicts"
          title="Toggle conflict rings"
          active={overlays.conflicts}
          onClick={() => onToggle('conflicts')}
        >
          <AlertTriangleIcon size={18} />
        </OverlayPill>
      </div>
    </div>
  );
}

function OverlayPill({
  label,
  title,
  active,
  onClick,
  children,
}: {
  label: string;
  title: string;
  active: boolean;
  onClick: () => void;
  children: JSX.Element;
}): JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={title}
      className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold transition-colors duration-150 md:min-h-[36px] ${
        active ? 'bg-maroon text-white hover:bg-crimson' : 'text-brown hover:bg-ivory'
      }`}
    >
      {children}
      <span>{label}</span>
    </button>
  );
}
