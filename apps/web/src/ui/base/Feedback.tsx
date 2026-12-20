import { useEffect, type ReactNode } from 'react';
import { CloseIcon } from '../icons';
import { Button } from './Button';

export type ToastTone = 'info' | 'success' | 'warning' | 'danger';

const TOAST_BAR: Record<ToastTone, string> = {
  info: 'border-l-maroon',
  success: 'border-l-foliage',
  warning: 'border-l-gold',
  danger: 'border-l-danger',
};

export interface ToastProps {
  title: string;
  body?: string;
  tone?: ToastTone;
  actionLabel?: string;
  onAction?: () => void;
  onClose?: () => void;
}

export function Toast({
  title,
  body,
  tone = 'info',
  actionLabel,
  onAction,
  onClose,
}: ToastProps): JSX.Element {
  useEffect(() => {
    if (tone === 'danger' || !onClose) return;
    const id = window.setTimeout(onClose, 6000);
    return () => window.clearTimeout(id);
  }, [tone, onClose]);

  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={`flex max-w-md items-center gap-3 rounded-md border border-line border-l-4 bg-surface px-4 py-3 shadow-2 ${TOAST_BAR[tone]}`}
    >
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-semibold leading-[20px] text-brown">{title}</p>
        {body && <p className="text-[14px] leading-[22px] text-ink-2">{body}</p>}
      </div>
      {actionLabel && onAction && (
        <Button variant="ghost" size="compact" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
      {onClose && (
        <button
          type="button"
          aria-label="Dismiss notification"
          onClick={onClose}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm text-ink-2 hover:bg-ivory hover:text-brown"
        >
          <CloseIcon size={16} />
        </button>
      )}
    </div>
  );
}

export interface DialogProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  actions?: ReactNode;
}

export function Dialog({
  open,
  title,
  onClose,
  children,
  actions,
}: DialogProps): JSX.Element | null {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-brown/45 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="vivaha-dialog-title"
        className="w-full max-w-[520px] rounded-md border border-line bg-surface p-6 shadow-3"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id="vivaha-dialog-title" className="font-ui text-[24px] font-semibold leading-[32px] text-brown">
            {title}
          </h2>
          <button
            type="button"
            aria-label="Close dialog"
            onClick={onClose}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-sm text-ink-2 hover:bg-ivory hover:text-brown"
          >
            <CloseIcon size={18} />
          </button>
        </div>

        <div className="mt-3 text-[14px] leading-[22px] text-ink-2">{children}</div>

        {actions && <div className="mt-5 flex justify-end gap-2">{actions}</div>}
      </div>
    </div>
  );
}

/** Static line-coloured skeleton without shimmer (DESIGN 8.16). */
export function SkeletonBlock({ className = 'h-4 w-full' }: { className?: string }): JSX.Element {
  return <div aria-hidden="true" className={`rounded-xs bg-line ${className}`} />;
}

export function EmptyState({
  message,
  actions,
}: {
  message: string;
  actions?: ReactNode;
}): JSX.Element {
  return (
    <div className="rounded-md border border-line bg-ivory/60 p-4 text-[14px] leading-[22px] text-ink-2">
      <p>{message}</p>
      {actions && <div className="mt-3 flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function InfeasibleBanner({ reasons }: { reasons: readonly string[] }): JSX.Element {
  return (
    <div role="alert" className="rounded-md border border-danger/30 bg-danger-bg p-4 text-[14px] leading-[22px]">
      <p className="font-semibold text-danger">This wedding does not fit as entered</p>
      <ul className="mt-2 list-disc space-y-1 pl-4 text-brown">
        {reasons.map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>
    </div>
  );
}

export function ErrorNotice({ onRetry }: { onRetry?: () => void }): JSX.Element {
  return (
    <div role="alert" className="rounded-md border border-danger/30 bg-danger-bg p-4 text-[14px] leading-[22px] text-brown">
      <p>Could not reach the server. Your plan is saved on this device. Try again.</p>
      {onRetry && (
        <div className="mt-3">
          <Button variant="secondary" size="compact" onClick={onRetry}>
            Try again
          </Button>
        </div>
      )}
    </div>
  );
}
