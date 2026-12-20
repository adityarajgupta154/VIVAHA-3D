import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const tokensCss = readFileSync(
  new URL('../src/styles/tokens.css', import.meta.url),
  'utf8',
);
const tailwindConfigTs = readFileSync(
  new URL('../tailwind.config.ts', import.meta.url),
  'utf8',
);
const tailwindCss = readFileSync(
  new URL('../src/styles/tailwind.css', import.meta.url),
  'utf8',
);

// DESIGN 3.1, 3.2, 3.4, 3.5 approved hex values
const EXPECTED_CSS_TOKENS: Record<string, string> = {
  // 3.1 Core palette
  '--maroon': '#7B1426',
  '--crimson': '#A31C2E',
  '--ivory': '#F5ECDD',
  '--surface': '#FBF4E8',
  '--gold': '#C9A24B',
  '--blush': '#E8A5A5',
  '--foliage': '#3F6B3A',
  '--brown': '#3B2420',
  '--white': '#FFFFFF',
  // 3.2 Derived tints & semantic
  '--blush-mat': '#F0D3C9',
  '--blush-wash': '#F7E4DB',
  '--line': '#E6D5BC',
  '--line-strong': '#9C8160',
  '--ink-2': '#6B4A42',
  '--ink-3': '#7A5B52',
  '--maroon-pressed': '#5C0F1D',
  '--pill-hover': '#52352F',
  '--success': '#3F6B3A',
  '--success-bg': '#E5EDDF',
  '--warning': '#6B4A00',
  '--warning-bg': '#F4E6BF',
  '--danger': '#D32F2F',
  '--danger-bg': '#FBE3E3',
  // 3.4 Zone colours
  '--zone-family': '#2F5BD8',
  '--zone-friends': '#4C8C2B',
  '--zone-relatives': '#9B2FB3',
  '--zone-vip': '#C8660F',
  // 3.5 Scene overlays
  '--heat-warm': '#E8782A',
  '--heat-cold': '#3B6FB6',
  '--moved-glow': '#E7B84A',
  '--canvas-bg': '#E6D5BC',
};

const EXPECTED_TAILWIND_HEXES: string[] = [
  '#7B1426',
  '#5C0F1D',
  '#A31C2E',
  '#F5ECDD',
  '#FBF4E8',
  '#C9A24B',
  '#E8A5A5',
  '#F0D3C9',
  '#F7E4DB',
  '#3F6B3A',
  '#3B2420',
  '#52352F',
  '#6B4A42',
  '#7A5B52',
  '#E6D5BC',
  '#9C8160',
  '#3F6B3A',
  '#E5EDDF',
  '#6B4A00',
  '#F4E6BF',
  '#D32F2F',
  '#FBE3E3',
  '#2F5BD8',
  '#4C8C2B',
  '#9B2FB3',
  '#C8660F',
  '#E8782A',
  '#3B6FB6',
];

const APPROVED_HEX_SET = new Set(
  Object.values(EXPECTED_CSS_TOKENS).map((h: string) => h.toUpperCase()),
);

describe('design tokens', () => {
  it('tokens.css matches every hex value in DESIGN 3.1, 3.2, 3.4 and 3.5', () => {
    const tokenRegex = /(--[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\b/g;
    const found: Record<string, string> = {};
    for (const match of tokensCss.matchAll(tokenRegex)) {
      found[match[1]] = match[2].toUpperCase();
    }

    expect(found).toEqual(EXPECTED_CSS_TOKENS);

    const allHexes = tokensCss.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
    for (const hex of allHexes) {
      expect(APPROVED_HEX_SET.has(hex.toUpperCase())).toBe(true);
    }
  });

  it('tailwind.config.ts matches every hex value in DESIGN 14.2 and 3.1-3.5', () => {
    const hexes = (tailwindConfigTs.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).map(
      (h: string) => h.toUpperCase(),
    );

    expect(hexes).toEqual(EXPECTED_TAILWIND_HEXES);
    for (const hex of hexes) {
      expect(APPROVED_HEX_SET.has(hex)).toBe(true);
    }
  });

  it('tailwind.css uses CSS variables with no raw hex values', () => {
    const hexes = tailwindCss.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
    expect(hexes).toEqual([]);
  });
});
