import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        maroon: { DEFAULT: '#7B1426', pressed: '#5C0F1D' },
        crimson: '#A31C2E',
        ivory: '#F5ECDD',
        surface: '#FBF4E8',
        gold: '#C9A24B',
        blush: { DEFAULT: '#E8A5A5', mat: '#F0D3C9', wash: '#F7E4DB' },
        foliage: '#3F6B3A',
        brown: { DEFAULT: '#3B2420', hover: '#52352F' },
        ink: { 2: '#6B4A42', 3: '#7A5B52' },
        line: { DEFAULT: '#E6D5BC', strong: '#9C8160' },
        success: { DEFAULT: '#3F6B3A', bg: '#E5EDDF' },
        warning: { DEFAULT: '#6B4A00', bg: '#F4E6BF' },
        danger: { DEFAULT: '#D32F2F', bg: '#FBE3E3' },
        zone: { family: '#2F5BD8', friends: '#4C8C2B', relatives: '#9B2FB3', vip: '#C8660F' },
        heat: { warm: '#E8782A', cold: '#3B6FB6' },
      },
      fontFamily: {
        display: ['"Young Serif"', 'Georgia', 'serif'],
        ui: ['"Hanken Grotesk"', 'system-ui', 'sans-serif'],
      },
      borderRadius: { xs: '6px', sm: '10px', md: '16px', lg: '28px' },
      boxShadow: {
        1: '0 1px 2px rgba(59,36,32,.08), 0 4px 12px rgba(59,36,32,.08)',
        2: '0 8px 24px rgba(59,36,32,.18)',
        3: '0 24px 64px rgba(59,36,32,.28)',
      },
    },
  },
} satisfies Config;
