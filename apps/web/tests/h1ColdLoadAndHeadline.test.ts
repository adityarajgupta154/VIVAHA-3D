import { existsSync, readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LetterGridHeading } from '../src/ui/motion/LetterGridHeading';
import {
  getMotionReadyState,
  markHeroEngineReady,
  markIntroDone,
  resetMotionReadyForTests,
  subscribeMotionReady,
  whenHeroEngineReady,
  whenIntroDone,
} from '../src/ui/motion/motionReady';
import { splitLetterGridWords } from '../src/ui/motion/reveal';

describe('H1 cold-load progressive enhancement and word-safe headline split', () => {
  it('preserves exact text, wraps every word with zero internal spaces, and matches word count', () => {
    const lines = ['A seating plan', 'you can walk', 'through.'];
    const rows = splitLetterGridWords(lines);
    const flatWords = rows.flat();
    const expectedWords = lines.flatMap((l) => l.split(/\s+/));

    expect(flatWords).toHaveLength(expectedWords.length);
    for (const w of flatWords) {
      expect(w.word).not.toMatch(/\s/);
      expect(w.letters.map((c) => c.char).join('')).toBe(w.word);
      for (const cell of w.letters) {
        expect(cell.char).not.toMatch(/\s/);
      }
    }

    const reconstructed = rows
      .map((row) => row.map((w) => w.letters.map((c) => c.char).join('')).join(' '))
      .join(' ');
    expect(reconstructed).toBe('A seating plan you can walk through.');

    // Verify rendered markup wraps each word in <span class="w"> with plain spaces between
    const html = renderToStaticMarkup(
      createElement(LetterGridHeading, {
        as: 'h1',
        text: 'A seating plan you can walk through.',
        lines,
        className: 'type-display-1',
        active: true,
      }),
    );
    expect(html).toContain('aria-label="A seating plan you can walk through."');
    const wordMatches = html.match(/<span class="w">/g) ?? [];
    expect(wordMatches).toHaveLength(expectedWords.length);
    expect(html).toContain('</span> <span class="w">');
  });

  it('provides idempotent motionReady store where late subscribers resolve immediately', async () => {
    resetMotionReadyForTests();
    expect(getMotionReadyState()).toEqual({ heroEngineReady: false, introDone: false });

    const seen: Array<{ heroEngineReady: boolean; introDone: boolean }> = [];
    const unsub = subscribeMotionReady((s) => seen.push(s));
    markHeroEngineReady();
    markHeroEngineReady(); // idempotent duplicate
    markIntroDone();
    await Promise.all([whenHeroEngineReady(), whenIntroDone()]);

    expect(getMotionReadyState()).toEqual({ heroEngineReady: true, introDone: true });
    expect(seen).toHaveLength(3); // initial + hero + intro (no duplicate emit)
    unsub();

    // Late subscriber immediately receives resolved state
    let lateState: { heroEngineReady: boolean; introDone: boolean } | null = null;
    const unsubLate = subscribeMotionReady((s) => {
      lateState = s;
    });
    expect(lateState).toEqual({ heroEngineReady: true, introDone: true });
    unsubLate();
  });

  it('scopes hidden animation start states strictly under html.motion with clamp headline and nowrap words', () => {
    const css = readFileSync(new URL('../src/styles/tailwind.css', import.meta.url), 'utf8');
    expect(css).toContain('font-size: clamp(44px, 5.6vw, 88px);');
    expect(css).toContain('line-height: 1.02;');
    expect(css).toContain('text-wrap: balance;');
    expect(css).toContain('.w {\n    display: inline-block;\n    white-space: nowrap;');
    expect(css).toContain('html.motion .letter-glyph');
    expect(css).toContain('html.motion .mask-wipe');
  });

  it('ships initial maroon intro cutout, html.motion failsafes, and font preconnect in index.html', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    expect(html).toContain('id="vivaha-initial-intro"');
    expect(html).toContain('vivaha-intro-active');
    expect(html).toContain("root.classList.add('motion')");
    expect(html).toContain('2500');
    expect(html).toContain("window.addEventListener('load'");
    expect(html).toContain('rel="preconnect" href="https://fonts.googleapis.com"');
    expect(html).toContain('rel="preconnect" href="https://fonts.gstatic.com" crossorigin');
    expect(html).toContain('display=swap');
  });

  it('ships apps/web/public/posters/hero.webp under 150 KB', () => {
    const posterUrl = new URL('../public/posters/hero.webp', import.meta.url);
    expect(existsSync(posterUrl)).toBe(true);
    const bytes = readFileSync(posterUrl).byteLength;
    expect(bytes).toBeGreaterThan(1000);
    expect(bytes).toBeLessThanOrEqual(150 * 1024);
  });
});
