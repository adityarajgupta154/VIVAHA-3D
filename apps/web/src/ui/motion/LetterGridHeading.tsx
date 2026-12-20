import { Fragment, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { splitLetterGridWords, useRevealOnce, waitForFontsReady } from './reveal';

export interface LetterGridHeadingProps {
  as: 'h1' | 'h2';
  text: string;
  lines?: readonly string[];
  className?: string;
  /** Optional word receiving the M6 antique-gold hand-drawn stroke underline (Amendment 2). */
  underlineWord?: string;
  /** Controlled trigger for hero (fires when M1 ends or failsafe clears); omitted = IntersectionObserver. */
  active?: boolean;
}

/**
 * Amendment 1 M2 + Amendment 2 M6 + H1 Rules 1, 3, 4:
 * Splits words first (<span class="w"> nowrap) with plain spaces between words so lines wrap ONLY at spaces.
 * Keeps full text in aria-label and visible by default with no JS or after failsafe.
 */
export function LetterGridHeading({
  as,
  text,
  lines,
  className = '',
  underlineWord,
  active,
}: LetterGridHeadingProps): JSX.Element {
  const { ref, revealed, done } = useRevealOnce<HTMLHeadingElement>('0px 0px -8% 0px');
  const [fontsReady, setFontsReady] = useState(() => typeof document === 'undefined');

  useEffect(() => {
    let mounted = true;
    void waitForFontsReady(1200).then(() => {
      if (mounted) setFontsReady(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const isRevealed = (active !== undefined ? active : revealed) && fontsReady;
  const rows = useMemo(() => splitLetterGridWords(lines ?? [text]), [lines, text]);
  const targetWord = underlineWord?.toLowerCase();
  const Tag = as;

  return (
    <Tag
      ref={ref}
      aria-label={text}
      className={`${className} ${isRevealed ? 'letter-grid-active' : ''}`}
    >
      {rows.map((words, rIdx) => (
        <span key={rIdx} aria-hidden="true" className={rows.length > 1 ? 'block xl:whitespace-nowrap' : undefined}>
          {words.map((wordObj, wIdx) => {
            const matchUnderline = Boolean(targetWord && wordObj.word.toLowerCase() === targetWord);
            return (
              <Fragment key={`${rIdx}-${wIdx}`}>
                {wIdx > 0 && ' '}
                <span className={matchUnderline ? 'w relative' : 'w'}>
                  {wordObj.letters.map((cell, cIdx) => (
                    <span key={cIdx} className="letter-cell">
                      <span
                        className="letter-glyph"
                        style={{
                          ['--d' as string]: `${cell.delayMs}ms`,
                          willChange: isRevealed && !done ? 'transform, opacity' : undefined,
                        } as CSSProperties}
                      >
                        {cell.char}
                      </span>
                    </span>
                  ))}
                  {matchUnderline && (
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 180 18"
                      fill="none"
                      preserveAspectRatio="none"
                      className="pointer-events-none absolute -bottom-1.5 left-0 h-[14px] w-full overflow-visible"
                    >
                      <path
                        d="M3 13 C 42 4, 118 3, 177 10"
                        stroke="var(--gold)"
                        strokeWidth={4}
                        strokeLinecap="round"
                        pathLength={180}
                        className="stroke-draw-path"
                      />
                    </svg>
                  )}
                </span>
              </Fragment>
            );
          })}
        </span>
      ))}
    </Tag>
  );
}
