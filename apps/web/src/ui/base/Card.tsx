import type { HTMLAttributes, ReactNode } from 'react';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  floating?: boolean;
  children: ReactNode;
}

export function Card({
  floating = false,
  className = '',
  children,
  ...rest
}: CardProps): JSX.Element {
  return (
    <div
      className={`rounded-md border border-line bg-surface p-5 ${
        floating ? 'shadow-2' : 'shadow-1'
      } ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}
