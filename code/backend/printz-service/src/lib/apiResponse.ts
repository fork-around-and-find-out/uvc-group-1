import crypto from 'crypto';
import type { Request, Response } from 'express';

// Every message, data or error, carries the same meta block (products/logical_data_objects)
export const API_VERSION_NO = 1.0;
// All messages are written in English for now; 'nl' is reserved for Dutch
const LANGUAGE = 'en';

export interface Pagination {
  limit?: number;
  offset: number;
}

const ERROR_CODES: Record<number, string> = {
  400: 'VALIDATION_ERROR',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
  502: 'BAD_GATEWAY',
  503: 'SERVICE_UNAVAILABLE',
};

const errorCodeFor = (status: number) => ERROR_CODES[status] ?? (status >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR');

// The URI the client called; behind the gateway that is the gateway's host, passed on in X-Forwarded-*,
// plus the path prefix the gateway stripped (e.g. /dhl), passed on in X-Forwarded-Prefix
const originalRequestUri = (req: Request) => {
  const proto = req.get('x-forwarded-proto')?.split(',')[0].trim() ?? req.protocol;
  const host = req.get('x-forwarded-host')?.split(',')[0].trim() ?? req.get('host');
  const prefix = req.get('x-forwarded-prefix')?.split(',')[0].trim() ?? '';
  return `${proto}://${host}${prefix}${req.originalUrl}`;
};

export const buildMeta = (req: Request, pagination?: Pagination) => ({
  originalRequestURI: originalRequestUri(req),
  apiVersionNo: API_VERSION_NO,
  messageID: crypto.randomUUID(),
  // Only list responses are paged; for anything else these stay null
  limit: pagination?.limit ?? null,
  offset: pagination?.offset ?? null,
  language: LANGUAGE,
});

export const sendData = (
  req: Request,
  res: Response,
  data: unknown,
  { status = 200, pagination }: { status?: number; pagination?: Pagination } = {},
) => {
  res.status(status).json({ meta: buildMeta(req, pagination), data });
};

export const errorBody = (req: Request, status: number, message: string) => ({
  meta: buildMeta(req),
  error: { code: errorCodeFor(status), message },
});

export const sendError = (req: Request, res: Response, status: number, message: string) => {
  res.status(status).json(errorBody(req, status, message));
};

