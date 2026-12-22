import type { Request, Response, NextFunction, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { sendError } from '../lib/apiResponse.js';

export class HttpError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = 'HttpError';
  }
}

export const asyncHandler = (fn: RequestHandler): RequestHandler =>
  (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// express.json() errors (malformed JSON, body too large) carry their own status
const isBodyParserError = (err: unknown): err is { status: number; type: string; message: string } =>
  typeof err === 'object' && err !== null && 'type' in err && 'status' in err;

export const notFoundHandler = (req: Request, res: Response) => {
  sendError(req, res, 404, 'Not found');
};

export const errorHandler = (err: unknown, req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof HttpError) {
    sendError(req, res, err.status, err.message);
    return;
  }
  // Zod's own message is technical JSON; show the first readable message instead
  if (err instanceof ZodError) {
    sendError(req, res, 400, err.issues[0]?.message ?? 'Validation error');
    return;
  }
  if (isBodyParserError(err)) {
    sendError(req, res, err.status, err.type === 'entity.parse.failed' ? 'Request body is not valid JSON' : err.message);
    return;
  }
  // Unexpected errors can contain database details; log them instead of sending them
  console.error(err);
  sendError(req, res, 500, 'An unexpected error occurred');
};
