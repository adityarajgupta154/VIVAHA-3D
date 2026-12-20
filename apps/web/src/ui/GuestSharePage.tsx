import { useEffect, useMemo, useRef, useState } from 'react';
import { buildTables, type HallConfig, type TableDef, type Weights } from '@vivaha/shared';
import { createApiClient } from '../api/client';
import type { PublicSeatResponse } from '../api/types';
import type { AngleExplorerName, KeyLookInput } from '../camera/lookController';
import { HallEngine } from '../engine/HallEngine';
import type { SeatTelemetry } from '../engine/types';
import { Minimap } from './Minimap';
import { BrandMark, ChevronIcon, CompassIcon } from './icons';
import { SkeletonBlock } from './base/Feedback';

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth'] as const;
const ANGLE_BUTTONS: readonly { id: AngleExplorerName; label: string }[] = [
  { id: 'mandap', label: 'Mandap' },
  { id: 'left', label: 'Left' },
  { id: 'right', label: 'Right' },
  { id: 'up', label: 'Up' },
  { id: 'down', label: 'Down' },
  { id: 'table', label: 'Table' },
  { id: 'behind', label: 'Behind' },
];

export function describeTableLocation(
  tableId: string,
  tables: TableDef[],
  config: HallConfig,
): string {
  const tbl = tables.find((t) => t.id === tableId);
  if (!tbl) return 'Your table is inside the main hall.';
  const isLeft = tbl.x < 0;
  const cols = isLeft ? config.tables.columnsLeft : config.tables.columnsRight;
  const colIdx = Math.max(
    0,
    cols.findIndex((cx) => Math.abs(cx - tbl.x) < 0.5),
  );
  const ord = ORDINALS[colIdx] ?? `#${colIdx + 1}`;
  const sideText = isLeft ? 'on the left' : 'on the right';
  const nearCarpet = isLeft ? colIdx === cols.length - 1 : colIdx === 0;
  const landmark = nearCarpet ? 'next to the red carpet' : 'in the seating area';
  return `Your table is the ${ord} ${sideText}, ${landmark}.`;
}

export interface GuestSharePageProps {
  token: string;
  hallConfig: HallConfig;
  weights: Weights;
  initialSeat?: PublicSeatResponse | null;
}

/** Guest-only read-only seat view page (DESIGN 9.3, PRD FR-13). */
export function GuestSharePage({
  token,
  hallConfig,
  weights,
  initialSeat = null,
}: GuestSharePageProps): JSX.Element {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HallEngine | null>(null);
  const [seat, setSeat] = useState<PublicSeatResponse | null>(initialSeat);
  const [error, setError] = useState<string | null>(null);
  const [telemetry, setTelemetry] = useState<SeatTelemetry | null>(null);

  const tables = useMemo(() => buildTables(hallConfig), [hallConfig]);

  useEffect(() => {
    if (initialSeat) return;
    let active = true;
    const api = createApiClient(hallConfig, weights);
    api
      .getPublicSeat(token)
      .then((res) => {
        if (active) setSeat(res);
      })
      .catch(() => {
        if (active) setError('Could not find this guest seat link.');
      });
    return () => {
      active = false;
    };
  }, [token, hallConfig, weights, initialSeat]);

  const seatId = seat ? `${seat.tableId}-S${String(seat.seatIndex).padStart(2, '0')}` : null;

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !seatId || !seat) return;
    const engine = new HallEngine(el, {
      quality: 'medium',
      hallConfig,
      onSeatTelemetry: setTelemetry,
    });
    engine.loadShareSeat(seatId, seat.wheelchair);
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [hallConfig, seatId, seat]);

  const holdDpad = (dir: KeyLookInput | null): void => {
    engineRef.current?.setDpadHold(dir);
  };

  return (
    <main className="min-h-screen bg-ivory px-4 py-6 font-ui text-brown">
      <div className="mx-auto max-w-md space-y-5">
        <header className="space-y-1">
          <div className="flex items-center gap-2">
            <BrandMark size={24} />
            <span className="font-display text-[20px] text-maroon">Vivaha</span>
          </div>
          <h1 className="font-ui text-[28px] font-semibold leading-[36px] text-brown">Your seat</h1>
          {seat ? (
            <div className="space-y-0.5">
              <p className="text-[20px] font-medium leading-[28px] text-brown">{seat.guestName}</p>
              <p className="text-[16px] font-semibold text-maroon tabular-nums">
                Table {seat.tableId.slice(1)}, seat {seat.seatIndex + 1}
              </p>
            </div>
          ) : error ? (
            <p role="alert" className="rounded-sm bg-danger-bg px-3 py-2 text-[14px] text-danger">
              {error}
            </p>
          ) : (
            <div className="space-y-2 pt-1">
              <SkeletonBlock className="h-6 w-48" />
              <SkeletonBlock className="h-4 w-36" />
            </div>
          )}
        </header>

        <section
          aria-label="3D view from your seat"
          className="relative aspect-[4/5] w-full overflow-hidden rounded-lg border border-line bg-surface shadow-2"
        >
          <div ref={containerRef} className="h-full w-full" />
          <div className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-col items-center gap-2">
            <div className="pointer-events-auto flex flex-wrap justify-center gap-1 rounded-pill border border-line bg-surface/90 px-2 py-1 shadow-1">
              {ANGLE_BUTTONS.map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => engineRef.current?.triggerAnglePreset(btn.id)}
                  className="min-h-[44px] rounded-pill px-2.5 text-[12px] font-medium text-maroon hover:bg-blush-wash md:min-h-[34px]"
                >
                  {btn.label}
                </button>
              ))}
            </div>
            <div
              role="group"
              aria-label="Look direction pad"
              className="pointer-events-auto grid w-fit grid-cols-3 place-items-center gap-1 rounded-md border border-line bg-surface/90 p-1.5 shadow-1"
            >
              <span />
              <ShareDpadBtn label="Look up" onHold={(on) => holdDpad(on ? { up: true } : null)}>
                <ChevronIcon dir="up" size={18} />
              </ShareDpadBtn>
              <span />
              <ShareDpadBtn label="Turn left" onHold={(on) => holdDpad(on ? { left: true } : null)}>
                <ChevronIcon dir="left" size={18} />
              </ShareDpadBtn>
              <button
                type="button"
                aria-label="Face the mandap"
                onClick={() => engineRef.current?.recentreSeat()}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-line bg-ivory text-brown hover:bg-maroon hover:text-white md:h-[36px] md:w-[36px] md:min-h-0 md:min-w-0"
              >
                <CompassIcon size={16} />
              </button>
              <ShareDpadBtn label="Turn right" onHold={(on) => holdDpad(on ? { right: true } : null)}>
                <ChevronIcon dir="right" size={18} />
              </ShareDpadBtn>
              <span />
              <ShareDpadBtn label="Look down" onHold={(on) => holdDpad(on ? { down: true } : null)}>
                <ChevronIcon dir="down" size={18} />
              </ShareDpadBtn>
              <span />
            </div>
          </div>
        </section>

        {seat && (
          <section className="flex items-center gap-4 rounded-md border border-line bg-surface p-4 shadow-1">
            <Minimap
              config={hallConfig}
              tables={tables}
              seatId={seatId}
              telemetry={telemetry}
              wheelchair={seat.wheelchair}
              showCone={true}
            />
            <p className="text-[14px] leading-[22px] text-ink-2">
              {describeTableLocation(seat.tableId, tables, hallConfig)}
            </p>
          </section>
        )}

        <footer className="pt-2 text-center text-[13px] text-ink-3">
          Every guest matters. Every seat has a purpose.
        </footer>
      </div>
    </main>
  );
}

function ShareDpadBtn({
  label,
  onHold,
  children,
}: {
  label: string;
  onHold: (down: boolean) => void;
  children: JSX.Element;
}): JSX.Element {
  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={() => onHold(true)}
      onPointerUp={() => onHold(false)}
      onPointerCancel={() => onHold(false)}
      onPointerLeave={() => onHold(false)}
      className="flex h-[44px] w-[44px] touch-none select-none items-center justify-center rounded-full border border-line bg-white text-maroon hover:bg-blush-wash"
    >
      {children}
    </button>
  );
}
