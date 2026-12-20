import { describe, expect, it } from 'vitest';
import { App } from '../src/App';

describe('app shell', () => {
  it('exports App component', () => {
    expect(typeof App).toBe('function');
  });
});
