import type { Guest, TableDef } from '@vivaha/shared';

export interface HeroDadiInfo {
  seatId: string;
  guestName: string;
  tableId: string;
  seatNumber: number;
  wheelchair: boolean;
  band: { label: string; className: string };
  score: number;
}

export interface HeroOverlayCardsProps {
  table05: { table: TableDef; guests: Array<{ id: string; guest: Guest }> };
  dadiInfo: HeroDadiInfo | null;
  cardsVisible: boolean;
  secondCardVisible: boolean;
  onSelectDadi: (info: HeroDadiInfo) => void;
}

const PIP_POSTER_IMAGE = '/posters/phone-seat.webp';

/** Floating hero Table 05 card (bottom-right) and Dadi PiP seat card (bottom-left, 24px overlap). */
export function HeroOverlayCards({
  table05,
  dadiInfo,
  cardsVisible,
  secondCardVisible,
  onSelectDadi,
}: HeroOverlayCardsProps): JSX.Element {
  return (
    <>
      <aside
        aria-label="Table 05 summary"
        className={`absolute bottom-10 right-4 z-20 hidden w-[244px] rounded-md border border-line bg-surface/95 p-4 shadow-2 transition-opacity duration-200 sm:block lg:right-6 ${
          cardsVisible ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-ui text-[18px] font-semibold text-brown">
            Table {table05.table.id.slice(1)}
          </h2>
          <span className="rounded-xs bg-success-bg px-2 py-0.5 text-[12px] font-semibold text-success tabular-nums">
            Warm {table05.table.warmth.toFixed(2)}
          </span>
        </div>
        <ul className="mt-2 space-y-1 text-[13px] text-ink-2">
          {table05.guests.slice(0, 4).map(({ id, guest }) => (
            <li key={id} className="truncate">
              {guest.name}
            </li>
          ))}
          {table05.guests.length > 4 && (
            <li className="text-ink-3 tabular-nums">
              + {table05.guests.length - 4} more
            </li>
          )}
        </ul>
      </aside>

      {dadiInfo && (
        <button
          type="button"
          tabIndex={secondCardVisible ? 0 : -1}
          aria-hidden={!secondCardVisible}
          onClick={() => onSelectDadi(dadiInfo)}
          className={`absolute -left-2 bottom-10 z-20 hidden w-[276px] overflow-hidden rounded-md border-2 border-surface bg-surface text-left shadow-2 transition-opacity duration-200 hover:bg-ivory sm:block lg:-left-6 ${
            secondCardVisible ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
        >
          <div className="relative h-[108px] w-full overflow-hidden bg-blush-mat">
            <img
              src={PIP_POSTER_IMAGE}
              width={640}
              height={800}
              loading="lazy"
              decoding="async"
              alt={`Mandap view from ${dadiInfo.guestName}'s seat`}
              className="h-full w-full object-cover object-center"
            />
            <span className={`absolute right-2 top-2 rounded-xs px-2 py-0.5 text-[12px] font-semibold tabular-nums ${dadiInfo.band.className}`}>
              {dadiInfo.band.label}, {dadiInfo.score}
            </span>
          </div>
          <div className="space-y-0.5 px-3 py-2.5">
            <div className="text-[12px] font-semibold text-maroon tabular-nums">
              Table {dadiInfo.tableId.slice(1)}, seat {dadiInfo.seatNumber}
            </div>
            <p className="text-[15px] font-semibold text-brown">{dadiInfo.guestName}</p>
            <span className="text-[12px] font-semibold text-maroon">View from this seat</span>
          </div>
        </button>
      )}
    </>
  );
}
