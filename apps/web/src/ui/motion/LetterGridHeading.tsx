import { useMemo } from 'react';
import { splitLetterGrid, useRevealOnce } from './reveal';

export interface LetterGridHeadingProps {
  as: 'h1' | 'h2';
  text: string;
  lines?: readonly string[];
  className?: string;
  /** Controlled trigger for hero (fires when M1 ends); omitted = IntersectionObserver on viewport entry. */
  active?: boolean;
}

/** Amendment 1 M2: Display 1 / Display 2 clipped cell reveal with full accessible aria-label. */
export function LetterGridHeading({
  as,
  text,
  lines,
  className = '',
  active,
}: LetterGridHeadingProps): JSX.Element {
  const { ref, revealed, done } = useRevealOnce<HTMLHeadingElement>('0px 0px -8% 0px');
  const isRevealed = active !== undefined ? active : revealed;
  const rows = useMemo(() => splitLetterGrid(lines ?? [text]), [lines, text]);
  const Tag = as;

  return (
    <Tag
      ref={ref}
      aria-label={text}
      className={`${className} ${isRevealed ? 'letter-grid-active' : ''}`}
      style={{ textWrap: 'balance' }}
    >
      {rows.map((row, rIdx) => (
        <span key={rIdx} aria-hidden="true" className={rows.length > 1 ? 'block' : undefined}>
          {row.map((cell, cIdx) => {
            if (cell.char === ' ') {
              return (
                <span key={cIdx} className="inline-block w-[0.26em]">
                  {' '}
                </span>
              );
            }
            return (
              <span key={cIdx} className="letter-cell">
                <span
                  className="letter-glyph"
                  style={{
                    transitionDelay: `${cell.delayMs}ms`,
                    willChange: isRevealed && !done ? 'transform, opacity' : undefined,
                  }}
                >
                  {cell.char}
                </span>
              </span>
            );
          })}
        </span>
      ))}
    </Tag>
  );
}
