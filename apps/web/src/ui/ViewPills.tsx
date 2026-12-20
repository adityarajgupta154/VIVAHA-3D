import type { EngineView } from '../engine/types';
import {
  BoxIcon,
  Columns3Icon,
  LayoutGridIcon,
  UserRoundIcon,
  UtensilsCrossedIcon,
} from './icons';

export interface ViewPillsProps {
  view: EngineView;
  hasSeatSelection: boolean;
  onSelectView: (view: EngineView) => void;
}

const PILL_ITEMS: ReadonlyArray<{
  id: EngineView;
  label: string;
  renderIcon: () => JSX.Element;
}> = [
  { id: 'mandap', label: 'Mandap', renderIcon: () => <Columns3Icon size={18} /> },
  { id: 'seat', label: 'Guest', renderIcon: () => <UserRoundIcon size={18} /> },
  { id: 'side', label: 'Side angle', renderIcon: () => <BoxIcon size={18} /> },
  { id: 'top', label: 'Top', renderIcon: () => <LayoutGridIcon size={18} /> },
  { id: 'table', label: 'Table', renderIcon: () => <UtensilsCrossedIcon size={18} /> },
];

export function ViewPills({ view, hasSeatSelection, onSelectView }: ViewPillsProps): JSX.Element {
  return (
    <nav
      aria-label="Camera views"
      className="absolute left-4 top-4 z-10 flex max-w-[calc(100%-2rem)] items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {PILL_ITEMS.map((item) => {
        const active = item.id === view;
        const disabled = item.id === 'seat' && !hasSeatSelection;

        return (
          <button
            key={item.id}
            type="button"
            disabled={disabled}
            aria-pressed={active}
            title={disabled ? 'Pick a seat first' : undefined}
            onClick={() => onSelectView(item.id)}
            className={`relative inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full bg-brown px-4 font-ui text-[14px] font-semibold text-white transition-colors duration-150 md:min-h-0 md:h-10 ${
              disabled ? 'cursor-not-allowed opacity-50' : 'hover:bg-brown-hover'
            }`}
          >
            {item.renderIcon()}
            <span>{item.label}</span>
            {active && (
              <span
                aria-hidden="true"
                className="absolute bottom-0 left-[14px] right-[14px] h-[3px] rounded-full bg-gold"
              />
            )}
          </button>
        );
      })}
    </nav>
  );
}
