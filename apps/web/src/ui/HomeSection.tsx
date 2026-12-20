import type { ReactNode } from 'react';

export interface HomeSectionProps {
  id?: string;
  surface?: 'ivory' | 'surface' | 'maroon';
  ariaLabel?: string;
  children: ReactNode;
}

const SURFACE_CLASS: Record<NonNullable<HomeSectionProps['surface']>, string> = {
  ivory: 'bg-ivory text-brown',
  surface: 'bg-surface text-brown',
  maroon: 'bg-maroon text-ivory',
};

/** Consistent single-source spacing wrapper across home sections (DESIGN 5.1, 14.4). */
export function HomeSection({
  id,
  surface = 'ivory',
  ariaLabel,
  children,
}: HomeSectionProps): JSX.Element {
  return (
    <section id={id} aria-label={ariaLabel} className={`w-full ${SURFACE_CLASS[surface]}`}>
      <div className="mx-auto max-w-[1240px] px-6 py-16 md:px-10 md:py-24 lg:py-32">{children}</div>
    </section>
  );
}
