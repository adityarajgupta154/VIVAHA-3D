import type { AssetLoadProgress } from '../engine/assetPreloader';
import { BrandMark } from './icons';

export interface LoadingSplashProps {
  visible: boolean;
  progress: AssetLoadProgress;
}

function formatKb(bytes: number): string {
  return `${Math.max(0, Math.round(bytes / 1024))} KB`;
}

/** Branded load splash showing byte-counted progress before fading into Side Angle (PRD 9.9). */
export function LoadingSplash({ visible, progress }: LoadingSplashProps): JSX.Element {
  const pct = Math.min(100, Math.max(0, progress.percent));
  return (
    <div
      role="status"
      aria-label="Loading banquet hall"
      aria-hidden={!visible}
      className={`fixed inset-0 z-40 flex flex-col items-center justify-center bg-ivory px-6 transition-opacity duration-300 ${
        visible ? 'opacity-100' : 'pointer-events-none opacity-0'
      }`}
    >
      <div className="w-full max-w-xs space-y-5 text-center">
        <div className="flex items-center justify-center gap-3">
          <BrandMark size={36} />
          <span className="font-display text-[32px] leading-none text-maroon">Vivaha</span>
        </div>

        <div className="space-y-2">
          <p className="type-ui-label text-brown">Preparing banquet hall</p>
          <div
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2.5 w-full overflow-hidden rounded-full bg-line"
          >
            <div
              className="h-full rounded-full bg-maroon transition-[width] duration-150"
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="type-caption text-ink-3 tabular-nums">
            {progress.totalBytes > 0
              ? `${formatKb(progress.loadedBytes)} of ${formatKb(progress.totalBytes)}`
              : `${pct}%`}
          </p>
        </div>
      </div>
    </div>
  );
}
