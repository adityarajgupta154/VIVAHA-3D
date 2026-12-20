declare module 'node:fs' {
  export function existsSync(path: string): boolean;
  export function readFileSync(path: string | URL, encoding: 'utf8'): string;
  export function writeFileSync(path: string | URL, data: string, encoding: 'utf8'): void;
  export function mkdirSync(path: string | URL, options?: { recursive?: boolean }): void;
}

declare module 'node:path' {
  export function dirname(path: string): string;
  export function resolve(...paths: string[]): string;
}

declare module 'node:url' {
  export function fileURLToPath(url: string | URL): string;
}

declare module 'node:timers/promises' {
  export function setTimeout(ms: number): Promise<void>;
}

declare module 'node:crypto' {
  export function randomUUID(): string;
  export function randomBytes(size: number): Buffer;
  export function createHash(algorithm: string): {
    update(data: string): { digest(encoding: 'hex'): string };
  };
}

interface BufferConstructor {
  from(data: string, encoding: string): Buffer;
  byteLength(data: string, encoding?: string): number;
}

interface Buffer {
  toString(encoding?: string): string;
}

declare const Buffer: BufferConstructor;

declare const process: {
  cwd(): string;
  env: Record<string, string | undefined>;
};

declare const console: {
  log(...data: unknown[]): void;
};

declare const performance: {
  now(): number;
};

declare function structuredClone<T>(value: T): T;

interface ImportMeta {
  readonly url: string;
}

declare const URL: {
  new (url: string, base?: string | URL): URL;
};

interface URL {
  readonly href: string;
}
