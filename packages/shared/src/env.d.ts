declare module 'node:fs' {
  export function readFileSync(path: string | URL, encoding: 'utf8'): string;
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
