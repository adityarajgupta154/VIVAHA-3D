declare module 'node:fs' {
  export function readFileSync(path: string | URL, encoding: 'utf8'): string;
  export function writeFileSync(path: string | URL, data: string, encoding: 'utf8'): void;
  export function mkdirSync(path: string | URL, options?: { recursive?: boolean }): void;
}

interface ImportMeta {
  readonly url: string;
}

declare const URL: {
  new (url: string, base?: string | URL): URL;
};

interface URL {
  readonly href: string;
}

declare const console: {
  log(...data: unknown[]): void;
};

declare const performance: {
  now(): number;
};
