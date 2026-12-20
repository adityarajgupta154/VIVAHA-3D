import { VIEW_SCALE_BANDS, type SeatComparisonThumb } from './homeSeatSolverData';

export const SEAT_THUMB_POSTERS: Record<string, string> = {
  'T05-S00': '/posters/seat-t05-s01.webp',
  'T05-S05': '/posters/seat-t05-s06.webp',
};

export function SeatThumbButton({
  thumb,
  active,
  onSelect,
}: {
  thumb: SeatComparisonThumb;
  active: boolean;
  onSelect: () => void;
}): JSX.Element {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onSelect}
      className={`overflow-hidden rounded-md border text-left transition-colors duration-150 ${
        active
          ? 'border-maroon bg-ivory shadow-2'
          : 'border-line-strong/40 bg-surface shadow-1 hover:bg-ivory'
      }`}
    >
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-line">
        <img
          src={SEAT_THUMB_POSTERS[thumb.seatId] ?? '/posters/seat-t05-s01.webp'}
          width={960}
          height={600}
          loading="lazy"
          decoding="async"
          alt={thumb.title}
          className="h-full w-full object-cover"
        />
        <span
          className={`absolute right-2 top-2 rounded-full border border-line px-2.5 py-0.5 text-[12px] font-semibold shadow-1 tabular-nums ${thumb.bandClass}`}
        >
          {thumb.bandLabel}, {thumb.score}
        </span>
      </div>
      <div className="flex min-h-[44px] items-center justify-between gap-2 px-3 py-2">
        <span className="type-ui-label text-brown">{thumb.title}</span>
        {active && <span className="h-2 w-2 rounded-full bg-maroon" aria-hidden="true" />}
      </div>
    </button>
  );
}

/** Four-band turn-angle view scale with moving maroon marker (DESIGN 10.6, H2 Step 2 S3/S4). */
export function TurnAngleScale({
  absTurnDeg,
  markerLeftPct,
  bandLabel,
}: {
  absTurnDeg: number;
  markerLeftPct: number;
  bandLabel: string;
}): JSX.Element {
  return (
    <div role="group" aria-label="Turn angle scale from 0 to 180 degrees" className="space-y-2 border-y border-line-strong/30 py-3">
      <div className="flex items-center justify-between gap-2">
        <span className="type-ui-label text-brown">Turn angle to mandap</span>
        <span className="type-caption text-ink-2 tabular-nums">
          {Math.round(absTurnDeg)}° ({bandLabel})
        </span>
      </div>
      <div className="relative py-1">
        <div className="flex h-4 w-full overflow-hidden rounded-full border border-line-strong/30">
          {VIEW_SCALE_BANDS.map((band) => (
            <div
              key={band.band}
              style={{ width: `${band.widthPct}%` }}
              className={`h-full ${band.bgClass}`}
              title={`${band.label}: ${band.rangeLabel}`}
            />
          ))}
        </div>
        <span
          aria-hidden="true"
          style={{ left: `${markerLeftPct}%` }}
          className="pointer-events-none absolute top-1/2 h-[14px] w-[14px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-maroon ring-2 ring-white shadow-1"
        />
      </div>
      <div className="grid grid-cols-2 gap-x-2 gap-y-1">
        {VIEW_SCALE_BANDS.map((band) => (
          <div key={band.band} className="min-w-0">
            <span className={`text-[12px] font-semibold ${band.textClass}`}>{band.label}</span>{' '}
            <span className="text-[11px] text-ink-3 tabular-nums">{band.rangeLabel}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
