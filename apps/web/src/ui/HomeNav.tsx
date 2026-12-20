import { useEffect, useState } from 'react';
import { Button } from './base/Button';
import { BrandMark, CloseIcon } from './icons';

export interface HomeNavProps {
  onOpenDemo: () => void;
}

const NAV_LINKS = [
  { href: '#problem', label: 'How it works' },
  { href: '#views', label: 'Views' },
  { href: '#solver', label: 'Solver' },
  { href: '#aws', label: 'AWS' },
] as const;

const GITHUB_URL = 'https://github.com/adityarajgupta154/VIVAHA-3D';

function GitHubIcon(): JSX.Element {
  return (
    <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.4 5.4 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
      <path d="M9 18c-4.51 2-5-2-7-2" />
    </svg>
  );
}

export function HomeNav({ onOpenDemo }: HomeNavProps): JSX.Element {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  return (
    <>
      <header className="sticky top-0 z-30 h-[68px] border-b border-line bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-[1240px] items-center justify-between gap-2 px-3 sm:gap-6 sm:px-6 md:px-10">
          <div className="flex min-w-0 items-center gap-6 md:gap-8">
            <a href="#top" className="flex shrink-0 items-center gap-2">
              <BrandMark size={24} />
              <span className="font-display text-[20px] leading-none tracking-[-0.01em] text-maroon sm:text-[24px]">
                Vivaha
              </span>
            </a>

            <nav aria-label="Primary" className="hidden items-center gap-4 md:flex lg:gap-6">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="type-ui-label whitespace-nowrap text-brown transition-colors duration-150 hover:text-maroon"
                >
                  {link.label}
                </a>
              ))}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden h-[36px] items-center gap-2 rounded-sm px-4 text-[14px] font-semibold text-maroon transition-colors duration-150 hover:bg-blush-wash md:inline-flex"
            >
              <GitHubIcon />
              <span>GitHub</span>
            </a>
            <Button variant="primary" size="compact" onClick={onOpenDemo} className="!px-3 text-[13px] sm:!px-4 sm:text-[14px]">
              Open demo wedding
            </Button>
            <button
              type="button"
              aria-label="Open menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
              className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-sm text-brown hover:bg-ivory md:hidden"
            >
              <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} aria-hidden="true">
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      {menuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Site navigation"
          className="fixed inset-0 z-50 flex flex-col justify-between bg-surface p-6 md:hidden"
        >
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <BrandMark size={28} />
                <span className="font-display text-[24px] leading-none text-maroon">Vivaha</span>
              </div>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMenuOpen(false)}
                className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-sm text-brown hover:bg-ivory"
              >
                <CloseIcon size={20} />
              </button>
            </div>
            <nav className="flex flex-col gap-3">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMenuOpen(false)}
                  className="flex min-h-[44px] items-center rounded-sm px-3 text-[18px] font-semibold text-brown hover:bg-ivory"
                >
                  {link.label}
                </a>
              ))}
              <a
                href={GITHUB_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[44px] items-center gap-2 rounded-sm px-3 text-[18px] font-semibold text-maroon hover:bg-ivory"
              >
                <GitHubIcon />
                <span>GitHub</span>
              </a>
            </nav>
          </div>
          <Button
            variant="primary"
            onClick={() => {
              setMenuOpen(false);
              onOpenDemo();
            }}
          >
            Open demo wedding
          </Button>
        </div>
      )}
    </>
  );
}
