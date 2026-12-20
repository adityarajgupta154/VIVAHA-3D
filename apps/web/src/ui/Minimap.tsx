import { useEffect, useRef, useState } from 'react';
import { eyePos, type Category, type HallConfig, type TableDef } from '@vivaha/shared';
import { horizontalFovRad, parseSeatId, yawTo } from '../camera/math';
import { VIEW_LIMITS } from '../camera/presets';
import type { SeatTelemetry } from '../engine/types';
import { MapIcon } from './icons';

export interface MinimapProps {
  config: HallConfig;
  tables: TableDef[];
  seatId: string | null;
  telemetry: SeatTelemetry | null;
  wheelchair?: boolean;
  showCone: boolean;
}

const ZONE_TOKEN: Record<Category, { cssVar: string; fallback: string }> = {
  family: { cssVar: '--zone-family', fallback: 'rgb(47 91 216)' },
  friends: { cssVar: '--zone-friends', fallback: 'rgb(76 140 43)' },
  relatives: { cssVar: '--zone-relatives', fallback: 'rgb(155 47 179)' },
  vip: { cssVar: '--zone-vip', fallback: 'rgb(200 102 15)' },
};

function cssToken(name: string, fallback: string): string {
  if (typeof document === 'undefined') return fallback;
  const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return val || fallback;
}

export function Minimap({
  config,
  tables,
  seatId,
  telemetry,
  wheelchair = false,
  showCone,
}: MinimapProps): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 180;
    const h = 130;
    const pad = 8;
    const scale = Math.min((w - pad * 2) / config.hall.width, (h - pad * 2) / config.hall.depth);
    const toPx = (x: number): number => w / 2 + x * scale;
    const toPy = (z: number): number => h / 2 + z * scale;

    const surface = cssToken('--surface', 'rgb(251 244 232)');
    const line = cssToken('--line', 'rgb(230 213 188)');
    const gold = cssToken('--gold', 'rgb(201 162 75)');
    const maroon = cssToken('--maroon', 'rgb(123 20 38)');
    const white = cssToken('--white', 'rgb(255 255 255)');

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = surface;
    ctx.fillRect(0, 0, w, h);

    // Subtle hall perimeter and central red-carpet axis
    const hallW = config.hall.width * scale;
    const hallH = config.hall.depth * scale;
    ctx.strokeStyle = line;
    ctx.lineWidth = 1;
    ctx.strokeRect(toPx(-config.hall.width / 2), toPy(-config.hall.depth / 2), hallW, hallH);
    ctx.fillStyle = 'rgba(163, 28, 46, 0.14)';
    ctx.fillRect(toPx(-1.2), toPy(-12), 2.4 * scale, 27 * scale);

    // Mandap marker at north end (PRD 6.6)
    ctx.fillStyle = gold;
    const mW = 14 * scale;
    const mH = 2.6 * scale;
    ctx.fillRect(toPx(config.mandapFocal.x) - mW / 2, toPy(config.mandapFocal.z) - mH / 2, mW, mH);

    // 40 tables by zone colour
    for (const tbl of tables) {
      const zToken = ZONE_TOKEN[tbl.zone];
      ctx.fillStyle = cssToken(zToken.cssVar, zToken.fallback);
      ctx.beginPath();
      ctx.arc(toPx(tbl.x), toPy(tbl.z), 3, 0, Math.PI * 2);
      ctx.fill();
    }

    const parsed = seatId ? parseSeatId(seatId) : null;
    const activeTable = parsed ? tables.find((t) => t.id === parsed.tableId) : undefined;
    if (activeTable && parsed) {
      const eye = eyePos(activeTable, parsed.seatIndex, config, wheelchair);
      const sx = toPx(eye.x);
      const sy = toPy(eye.z);

      if (showCone) {
        const yaw = telemetry ? telemetry.yaw : yawTo(eye, config.mandapFocal);
        const hFov = telemetry ? telemetry.hFovRad : horizontalFovRad(VIEW_LIMITS.seat.fov, 16 / 9);
        const radius = 58;
        // Forward vector on XZ plane is (sin(yaw), -cos(yaw))
        const leftDir = { x: Math.sin(yaw - hFov / 2), y: -Math.cos(yaw - hFov / 2) };
        const rightDir = { x: Math.sin(yaw + hFov / 2), y: -Math.cos(yaw + hFov / 2) };
        const startAng = Math.atan2(leftDir.y, leftDir.x);
        const endAng = Math.atan2(rightDir.y, rightDir.x);

        ctx.fillStyle = 'rgba(123, 20, 38, 0.20)';
        ctx.strokeStyle = maroon;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.arc(sx, sy, radius, startAng, endAng, false);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Bright seat marker with white ring
      ctx.fillStyle = maroon;
      ctx.strokeStyle = white;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sx, sy, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }, [config, tables, seatId, telemetry, wheelchair, showCone, mobileOpen]);

  return (
    <div className="pointer-events-auto relative">
      <button
        type="button"
        onClick={() => setMobileOpen((prev) => !prev)}
        aria-expanded={mobileOpen}
        aria-label={mobileOpen ? 'Close minimap' : 'Open minimap'}
        className="flex min-h-[44px] min-w-[44px] items-center gap-1.5 rounded-sm border border-line bg-surface px-3 text-[13px] font-semibold text-brown shadow-1 md:hidden"
      >
        <MapIcon size={16} />
        <span>Map</span>
      </button>

      <div
        className={`${
          mobileOpen ? 'block mb-2' : 'hidden'
        } overflow-hidden rounded-sm border border-line bg-surface shadow-1 md:block`}
      >
        <canvas
          ref={canvasRef}
          width={180}
          height={130}
          aria-label="Hall minimap and gaze cone"
          className="block h-[130px] w-[180px]"
        />
      </div>
    </div>
  );
}
