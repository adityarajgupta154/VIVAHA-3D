import type { ReactNode } from 'react';

export type HomeSurface = 'ivory' | 'blush-mat' | 'maroon';

export interface HomeSectionProps {
  id?: string;
  surface?: HomeSurface;
  /** Apply content-visibility: auto with contain-intrinsic-size for below-hero sections (H2 Step 1.2). */
  deferPaint?: boolean;
  ariaLabel?: string;
  children: ReactNode;
}

const SURFACE_CLASS: Record<HomeSurface, string> = {
  ivory: 'bg-ivory text-brown',
  'blush-mat': 'bg-blush-mat text-brown',
  maroon: 'bg-maroon text-ivory',
};

/** Consistent single-source spacing wrapper using strictly the three H2 surfaces (ivory, blush-mat, maroon). */
export function HomeSection({
  id,
  surface = 'ivory',
  deferPaint = true,
  ariaLabel,
  children,
}: HomeSectionProps): JSX.Element {
  return (
    <section
      id={id}
      aria-label={ariaLabel}
      className={`w-full ${SURFACE_CLASS[surface]} ${deferPaint ? 'cv-section' : ''}`}
    >
      <div className="mx-auto max-w-[1240px] px-6 py-16 md:px-10 md:py-24 lg:py-32">{children}</div>
    </section>
  );
}
