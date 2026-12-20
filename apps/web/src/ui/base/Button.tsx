import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'md' | 'compact';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  leadingIcon?: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'bg-maroon text-white hover:bg-crimson active:bg-maroon-pressed',
  secondary: 'border border-line-strong bg-surface text-maroon hover:bg-ivory',
  ghost: 'bg-transparent text-maroon hover:bg-blush-wash',
  danger: 'bg-danger-bg text-danger hover:bg-danger/15',
};

const DISABLED_CLASSES = 'disabled:cursor-not-allowed disabled:border-transparent disabled:bg-line disabled:text-ink-3';

export function Button({
  variant = 'primary',
  size = 'md',
  leadingIcon,
  className = '',
  children,
  type = 'button',
  ...rest
}: ButtonProps): JSX.Element {
  const sizeCls = size === 'compact' ? 'min-h-[44px] px-4 md:min-h-0 md:h-[36px]' : 'h-[44px] px-[20px]';
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-sm font-ui text-[14px] font-semibold leading-[20px] transition-colors duration-150 ${sizeCls} ${VARIANT_CLASSES[variant]} ${DISABLED_CLASSES} ${className}`}
      {...rest}
    >
      {leadingIcon && <span className="inline-flex shrink-0 items-center">{leadingIcon}</span>}
      <span>{children}</span>
    </button>
  );
}
