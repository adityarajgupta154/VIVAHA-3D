import type { HttpEvent, HttpResult } from './types';

export const MAX_BODY_BYTES = 1_048_576;

const JSON_HEADERS: Record<string, string> = {
  'content-type': 'application/json',
};

export class HttpError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function jsonResponse(statusCode: number, payload: unknown): HttpResult {
  return {
    statusCode,
    headers: JSON_HEADERS,
    body: JSON.stringify(payload),
  };
}

export function errorResponse(err: unknown): HttpResult {
  if (err instanceof HttpError) {
    return jsonResponse(err.statusCode, {
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
  }
  return jsonResponse(500, {
    error: {
      code: 'INTERNAL_ERROR',
      message: err instanceof Error ? err.message : 'Unexpected backend error',
    },
  });
}

export function parseJsonBody(event: HttpEvent): unknown {
  const raw = event.body ?? '';
  const decoded = event.isBase64Encoded ? Buffer.from(raw, 'base64').toString('utf8') : raw;
  if (Buffer.byteLength(decoded, 'utf8') > MAX_BODY_BYTES) {
    throw new HttpError(400, 'BODY_TOO_LARGE', 'Request body exceeds 1 MB limit');
  }
  if (!decoded.trim()) {
    throw new HttpError(400, 'EMPTY_BODY', 'Request body is required');
  }
  try {
    return JSON.parse(decoded) as unknown;
  } catch {
    throw new HttpError(400, 'INVALID_JSON', 'Request body must be valid JSON');
  }
}
