import { useMemo } from 'react';
import type { Guest, HallConfig, Plan, TableDef } from '@vivaha/shared';
import type { PublicSeatResponse } from '../api/types';
import { Button } from './base/Button';
import { HomeSection } from './HomeSection';
import { Minimap } from './Minimap';
import { BrandMark } from './icons';
import { SHARE_SECTION_COPY } from './homeLowerData';
import { LetterGridHeading } from './motion/LetterGridHeading';
import { useRevealOnce } from './motion/reveal';
import { encodeQrMatrix, qrToSvgPath } from './qrCode';
import { describeTableLocation } from './shareLocation';

export interface HomeShareSectionProps {
  hallConfig: HallConfig;
  tables: TableDef[];
  plan: Plan;
  guestsById: Record<string, Guest>;
  onOpenSampleGuest: (sample: PublicSeatResponse) => void;
}

/** S8 Guest share link (blush-mat): phone frame with phone-seat.webp poster, QR card, vertically centred copy. */
export function HomeShareSection({
  hallConfig,
  tables,
  plan,
  guestsById,
  onOpenSampleGuest,
}: HomeShareSectionProps): JSX.Element {
  const sample = useMemo<PublicSeatResponse>(() => {
    const a = plan.assignments.find((x) => x.guestId === 'G0201') ?? plan.assignments[0];
    const guest = a ? guestsById[a.guestId] : undefined;
    return {
      guestName: guest?.name ?? 'Kamla Devi',
      tableId: a?.tableId ?? 'T05',
      seatIndex: a?.seatIndex ?? 2,
      wheelchair: Boolean(guest?.wheelchair),
    };
  }, [plan, guestsById]);

  const seatId = `${sample.tableId}-S${String(sample.seatIndex).padStart(2, '0')}`;
  const locationSentence = useMemo(
    () => describeTableLocation(sample.tableId, tables, hallConfig),
    [sample.tableId, tables, hallConfig],
  );

  const qrData = useMemo(() => {
    const matrix = encodeQrMatrix(`https://vivaha3d.demo/seat/${seatId}`);
    return { size: matrix.length, path: qrToSvgPath(matrix) };
  }, [seatId]);
  const { ref: phoneRef, revealed: phoneRevealed } = useRevealOnce<HTMLDivElement>('0px 0px -8% 0px');

  return (
    <HomeSection id="share-preview" surface="blush-mat">
      <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="space-y-5 lg:col-span-5">
          <LetterGridHeading as="h2" text={SHARE_SECTION_COPY.headline} className="type-display-2 text-left" />
          <p className="type-body text-ink-2">{SHARE_SECTION_COPY.body}</p>
          <div className="space-y-2 pt-1">
            <Button variant="primary" onClick={() => onOpenSampleGuest(sample)}>
              {SHARE_SECTION_COPY.cta}
            </Button>
            <p className="type-small text-ink-3">
              No account needed. Guests see only their own table, seat, and view.
            </p>
          </div>
        </div>

        <div ref={phoneRef} className="flex flex-col items-center gap-6 lg:col-span-7 sm:flex-row sm:justify-center">
          <div
            className={`mask-wipe w-[272px] shrink-0 space-y-2.5 rounded-[28px] border-[10px] border-brown bg-ivory p-3.5 shadow-2 ${
              phoneRevealed ? 'mask-wipe-active' : ''
            }`}
          >
            <div className="flex items-center gap-2">
              <BrandMark size={20} />
              <span className="font-display text-[17px] leading-none text-maroon">Vivaha</span>
            </div>
            <div>
              <div className="font-ui text-[18px] font-semibold leading-[24px] text-brown">Your seat</div>
              <div className="text-[14px] font-medium text-brown">{sample.guestName}</div>
              <div className="text-[13px] font-semibold text-maroon tabular-nums">
                Table {sample.tableId.slice(1)}, seat {sample.seatIndex + 1}
              </div>
            </div>

            <div className="aspect-[4/5] w-full overflow-hidden rounded-md border border-line bg-surface">
              <img
                src="/posters/phone-seat.webp"
                width={640}
                height={800}
                loading="lazy"
                decoding="async"
                alt={`Mandap view from ${sample.guestName}'s seat`}
                className="h-full w-full object-cover object-top"
              />
            </div>

            <div className="flex flex-col items-center gap-2 rounded-sm border border-line bg-surface p-2.5">
              <Minimap
                config={hallConfig}
                tables={tables}
                seatId={seatId}
                telemetry={null}
                wheelchair={sample.wheelchair}
                showCone
              />
              <p className="text-center text-[12px] leading-[1.4] text-ink-2">{locationSentence}</p>
            </div>
          </div>

          <div className="flex flex-col items-center gap-2.5 rounded-md border border-line bg-surface p-4 shadow-1">
            <div className="rounded-sm bg-white p-2.5">
              <svg
                width={136}
                height={136}
                viewBox={`-2 -2 ${qrData.size + 4} ${qrData.size + 4}`}
                role="img"
                aria-label={`QR code for ${sample.guestName}'s seat link`}
                className="text-brown"
              >
                <path d={qrData.path} fill="currentColor" />
              </svg>
            </div>
            <span className="type-caption text-ink-2">
              Table {sample.tableId.slice(1)}, seat {sample.seatIndex + 1}
            </span>
          </div>
        </div>
      </div>
    </HomeSection>
  );
}
