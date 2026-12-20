export interface TabItem<K extends string> {
  id: K;
  label: string;
  count?: number;
}

export interface TabsProps<K extends string> {
  items: readonly TabItem<K>[];
  activeId: K;
  onSelect: (id: K) => void;
  ariaLabel: string;
}

export function Tabs<K extends string>({
  items,
  activeId,
  onSelect,
  ariaLabel,
}: TabsProps<K>): JSX.Element {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="flex items-center gap-6 border-b border-line px-4"
    >
      {items.map((item) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(item.id)}
            className={`relative flex h-11 items-center gap-1.5 font-ui text-[14px] font-semibold leading-[20px] transition-colors duration-150 ${
              active ? 'text-maroon' : 'text-ink-2 hover:text-brown'
            }`}
          >
            <span>{item.label}</span>
            {item.count !== undefined && (
              <span className="rounded-xs bg-blush-mat px-1.5 py-0.5 text-[13px] font-semibold leading-none text-brown tabular-nums">
                {item.count}
              </span>
            )}
            {active && (
              <span
                aria-hidden="true"
                className="absolute bottom-0 left-0 right-0 h-[2px] bg-maroon"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
