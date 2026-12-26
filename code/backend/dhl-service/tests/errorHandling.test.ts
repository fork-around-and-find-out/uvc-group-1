// Unit tests for how errors become error messages: npm test
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ZodError, z } from 'zod';
import { HttpError, asyncHandler, errorHandler, notFoundHandler } from '../src/middleware/errorHandling.js';

const request = () => ({ protocol: 'http', originalUrl: '/orders/1', get: () => undefined }) as unknown as Request;

const response = () => {
  const res = { status: jest.fn(), json: jest.fn() };
  res.status.mockReturnValue(res);
  return res as unknown as Response & { status: jest.Mock; json: jest.Mock };
};

// The status and the error part of the message the handler sent
const handle = (error: unknown) => {
  const res = response();
  errorHandler(error, request(), res, jest.fn());
  return { status: res.status.mock.calls[0][0], error: (res.json.mock.calls[0][0] as { error: unknown }).error };
};

afterEach(() => {
  jest.restoreAllMocks();
});

describe('an HttpError', () => {
  it('is an Error with a status and a message', () => {
    const error = new HttpError(404, 'Order not found');

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('HttpError');
    expect(error.status).toBe(404);
    expect(error.message).toBe('Order not found');
  });

  it('is sent with its own status and message', () => {
    expect(handle(new HttpError(409, 'Username already taken'))).toEqual({
      status: 409,
      error: { code: 'CONFLICT', message: 'Username already taken' },
    });
  });

  it('can be a server error too', () => {
    expect(handle(new HttpError(502, 'The warehouse could not be reached'))).toEqual({
      status: 502,
      error: { code: 'BAD_GATEWAY', message: 'The warehouse could not be reached' },
    });
  });
});

describe('a validation error', () => {
  it('is a 400 with the first readable message', () => {
    const result = z.object({ name: z.string().min(1, 'Name is mandatory'), age: z.number() }).safeParse({ name: '' });

    expect(handle(result.error)).toEqual({ status: 400, error: { code: 'VALIDATION_ERROR', message: 'Name is mandatory' } });
  });

  it('is a 400 with a general message when it has no issues', () => {
    expect(handle(new ZodError([]))).toEqual({ status: 400, error: { code: 'VALIDATION_ERROR', message: 'Validation error' } });
  });
});

describe('an error of the JSON body parser', () => {
  it('says that the body is not valid JSON when it could not be parsed', () => {
    const error = Object.assign(new SyntaxError('Unexpected token } in JSON'), { status: 400, type: 'entity.parse.failed' });

    expect(handle(error)).toEqual({ status: 400, error: { code: 'VALIDATION_ERROR', message: 'Request body is not valid JSON' } });
  });

  it('keeps its own status and message for anything else, e.g. a body that is too large', () => {
    const error = Object.assign(new Error('request entity too large'), { status: 413, type: 'entity.too.large' });

    expect(handle(error)).toEqual({ status: 413, error: { code: 'PAYLOAD_TOO_LARGE', message: 'request entity too large' } });
  });
});

describe('an unexpected error', () => {
  it.each([
    ['an Error', new Error('SQLITE_CONSTRAINT: UNIQUE constraint failed: orders.id')],
    ['a string', 'something broke'],
    ['null', null],
    ['undefined', undefined],
    ['a number', 42],
    ['an object with only a status', { status: 418 }],
    ['an object with only a type', { type: 'entity.parse.failed' }],
  ])('is a 500 that tells nothing about it when it is %s', (_kind, error) => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});

    expect(handle(error)).toEqual({ status: 500, error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' } });
    expect(log).toHaveBeenCalledWith(error);
  });

  it('is not logged when it was expected', () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});

    handle(new HttpError(404, 'Order not found'));

    expect(log).not.toHaveBeenCalled();
  });
});

describe('a route that does not exist', () => {
  it('is a 404', () => {
    const res = response();

    notFoundHandler(request(), res);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ meta: expect.any(Object), error: { code: 'NOT_FOUND', message: 'Not found' } });
  });
});

describe('an async route handler', () => {
  const req = request();
  const res = response();

  it('calls the handler with the request, response and next', async () => {
    const handler = jest.fn<RequestHandler>(async () => {});
    const next = jest.fn() as unknown as NextFunction;

    await asyncHandler(handler)(req, res, next);

    expect(handler).toHaveBeenCalledWith(req, res, next);
    expect(next).not.toHaveBeenCalled();
  });

  it('passes an error it throws on to the error handler', async () => {
    const error = new HttpError(404, 'Order not found');
    const next = jest.fn();

    await asyncHandler(async () => { throw error; })(req, res, next as unknown as NextFunction);

    expect(next).toHaveBeenCalledWith(error);
  });

  it('passes a rejection that is not an Error on as well', async () => {
    const next = jest.fn();

    await asyncHandler(() => Promise.reject('nope'))(req, res, next as unknown as NextFunction);

    expect(next).toHaveBeenCalledWith('nope');
  });

  it('also takes a handler that does not return a promise', async () => {
    const next = jest.fn();

    await asyncHandler(() => {})(req, res, next as unknown as NextFunction);

    expect(next).not.toHaveBeenCalled();
  });
});
