import type { Category, HallConfig, TableDef } from '@vivaha/shared';
import { CLOSING_COPY, FOOTER_COPY } from './homeLowerData';
import { LetterGridHeading } from './motion/LetterGridHeading';

export interface HomeClosingAndFooterProps {
  hallConfig: HallConfig;
  tables: TableDef[];
  onOpenDemo: () => void;
}

const ZONE_FILL: Record<Category, string> = {
  family: 'fill-ivory',
  friends: 'fill-ivory',
  relatives: 'fill-ivory',
  vip: 'fill-ivory',
};

export function HomeClosingAndFooter({
  hallConfig,
  tables,
  onOpenDemo,
}: HomeClosingAndFooterProps): JSX.Element {
  const hw = hallConfig.hall.width;
  const hd = hallConfig.hall.depth;
  const toX = (x: number) => x + hw * 0.5;
  const toY = (z: number) => z + hd * 0.5;

  return (
    <>
      {/* S9 Closing band on --maroon with subtle 12% floor plan backdrop and gold rule (DESIGN 10.11) */}
      <section className="cv-section relative w-full overflow-hidden bg-maroon text-ivory">
        <svg
          viewBox={`0 0 ${hw} ${hd}`}
          aria-hidden="true"
          preserveAspectRatio="xMidYMid slice"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.12]"
        >
          <rect
            x={toX(-hallConfig.carpet.width * 0.5)}
            y={toY(hallConfig.carpet.fromZ)}
            width={hallConfig.carpet.width}
            height={hallConfig.carpet.toZ - hallConfig.carpet.fromZ}
            className="fill-ivory"
          />
          {tables.map((t) => (
            <circle key={t.id} cx={toX(t.x)} cy={toY(t.z)} r={0.95} className={ZONE_FILL[t.zone]} />
          ))}
        </svg>

        <div className="relative mx-auto max-w-[1240px] px-6 py-16 md:px-10 md:py-24 lg:py-32">
          <div className="max-w-2xl space-y-6">
            <div aria-hidden="true" className="h-[2px] w-16 bg-gold" />
            <LetterGridHeading
              as="h2"
              text={CLOSING_COPY.headline}
              className="type-display-2 text-left !text-ivory"
            />
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onOpenDemo}
                className="inline-flex h-[44px] items-center justify-center rounded-sm bg-ivory px-5 text-[14px] font-semibold text-maroon transition-colors duration-150 hover:bg-surface focus-visible:outline-ivory"
              >
                {CLOSING_COPY.primaryCta}
              </button>
              <a
                href="#aws"
                className="inline-flex h-[44px] items-center justify-center rounded-sm border border-ivory/40 px-5 text-[14px] font-semibold text-ivory transition-colors duration-150 hover:bg-white/10 focus-visible:outline-ivory"
              >
                {CLOSING_COPY.secondaryCta}
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Footer on --surface with 3 columns (DESIGN 10.12) */}
      <footer className="cv-section w-full border-t border-line bg-surface py-16 text-brown">
        <div className="mx-auto max-w-[1240px] px-6 md:px-10">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
            <nav aria-label="Product sections" className="space-y-2.5">
              <div className="type-ui-label text-brown">Product</div>
              <ul className="space-y-1.5 text-[14px]">
                {FOOTER_COPY.productLinks.map((link) => (
                  <li key={link.label}>
                    <a href={link.href} className="inline-flex min-h-[32px] items-center text-maroon transition-colors duration-150 hover:text-crimson">
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

            <nav aria-label="Build links" className="space-y-2.5">
              <div className="type-ui-label text-brown">Project</div>
              <ul className="space-y-1.5 text-[14px]">
                {FOOTER_COPY.buildLinks.map((link) => (
                  <li key={link.label}>
                    <a
                      href={link.href}
                      target={link.external ? '_blank' : undefined}
                      rel={link.external ? 'noopener noreferrer' : undefined}
                      className="inline-flex min-h-[32px] items-center text-maroon transition-colors duration-150 hover:text-crimson"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

            <div className="space-y-2">
              <div className="type-ui-label text-brown">Event</div>
              <p className="type-small text-ink-3">{FOOTER_COPY.eventLine}</p>
            </div>
          </div>

          <div className="mt-10 space-y-1 border-t border-line pt-6">
            <p className="type-small font-medium text-brown">{FOOTER_COPY.tagline}</p>
            <p className="type-small text-ink-3">{FOOTER_COPY.creditLine}</p>
          </div>
        </div>
      </footer>
    </>
  );
}
