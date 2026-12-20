import type { ReactNode } from 'react';
import type { Category } from '@vivaha/shared';

const ZONE_DOT: Record<Category, string> = {
  family: 'bg-zone-family',
  friends: 'bg-zone-friends',
  relatives: 'bg-zone-relatives',
  vip: 'bg-zone-vip',
};

export function ZoneChip({ zone, label }: { zone: Category; label: string }): JSX.Element {
  return (
    <span className="inline-flex h-[24px] items-center gap-1.5 rounded-xs bg-ivory px-2 text-[13px] font-semibold text-brown">
      <span className={`h-2 w-2 rounded-full ${ZONE_DOT[zone]}`} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function MovedChip({ label = 'Moved' }: { label?: string }): JSX.Element {
  return (
    <span className="inline-flex h-[24px] items-center gap-1.5 rounded-xs bg-warning-bg px-2 text-[13px] font-semibold text-brown">
      <span
        className="h-2 w-2 rounded-full"
        style={{ backgroundColor: 'var(--moved-glow)' }}
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  );
}

export type BadgeTone = 'success' | 'warning' | 'danger' | 'neutral' | 'blush';

const BADGE_TONES: Record<BadgeTone, string> = {
  success: 'bg-success-bg text-success',
  warning: 'bg-warning-bg text-warning',
  danger: 'bg-danger-bg text-danger',
  neutral: 'bg-ivory text-brown',
  blush: 'bg-blush-wash text-maroon',
};

export function Badge({
  tone = 'neutral',
  className = '',
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  children: ReactNode;
}): JSX.Element {
  return (
    <span
      className={`inline-flex h-[24px] items-center gap-1 rounded-xs px-2 text-[13px] font-semibold tabular-nums ${BADGE_TONES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function Tooltip({
  label,
  className = '',
}: {
  label: string;
  className?: string;
}): JSX.Element {
  return (
    <div
      role="tooltip"
      className={`rounded-xs bg-brown p-2 text-[13px] font-medium leading-[20px] text-white shadow-1 ${className}`}
    >
      {label}
    </div>
  );
}
