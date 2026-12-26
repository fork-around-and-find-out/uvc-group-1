// Unit tests for the { meta, data } and { meta, error } messages every route sends: npm test
import { describe, expect, it, jest } from '@jest/globals';
import type { Request, Response } from 'express';
import { API_VERSION_NO, buildMeta, errorBody, sendData, sendError } from '../src/lib/apiResponse.js';

// Just enough of a request for the meta block: its headers, protocol and URL
const request = (headers: Record<string, string> = {}, originalUrl = '/orders?limit=5') => {
  const lowerCase = Object.fromEntries(Object.entries(headers).map(([name, value]) => [name.toLowerCase(), value]));
  return {
    protocol: 'http',
    originalUrl,
    get: (name: string) => lowerCase[name.toLowerCase()],
  } as unknown as Request;
};

const response = () => {
  const res = { status: jest.fn(), json: jest.fn() };
  res.status.mockReturnValue(res);
  return res as unknown as Response & { status: jest.Mock; json: jest.Mock };
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('the meta block', () => {
  it('has the URI the client called, the API version, a message id and the language', () => {
    const meta = buildMeta(request({ host: 'localhost:4000' }));

    expect(meta).toEqual({
      originalRequestURI: 'http://localhost:4000/orders?limit=5',
      apiVersionNo: API_VERSION_NO,
      messageID: expect.stringMatching(UUID),
      limit: null,
      offset: null,
      language: 'en',
    });
    expect(API_VERSION_NO).toBe(1);
  });

  it('has a new message id for every message', () => {
    const req = request({ host: 'localhost:4000' });
    expect(buildMeta(req).messageID).not.toBe(buildMeta(req).messageID);
  });

  it('has the gateway\'s address and prefix when the request came through the gateway', () => {
    const req = request({
      host: 'control-tower-service:4000',
      'X-Forwarded-Proto': 'https',
      'X-Forwarded-Host': 'gifts4u.example',
      'X-Forwarded-Prefix': '/control-tower',
    });

    expect(buildMeta(req).originalRequestURI).toBe('https://gifts4u.example/control-tower/orders?limit=5');
  });

  it('takes the first value of a forwarded header that went through several proxies', () => {
    const req = request({
      host: 'control-tower-service:4000',
      'X-Forwarded-Proto': 'https, http',
      'X-Forwarded-Host': ' gifts4u.example , gateway:3000',
      'X-Forwarded-Prefix': '/control-tower,/other',
    });

    expect(buildMeta(req).originalRequestURI).toBe('https://gifts4u.example/control-tower/orders?limit=5');
  });

  it('uses its own protocol and host for the headers that were not forwarded', () => {
    const req = request({ host: 'localhost:4000', 'X-Forwarded-Prefix': '/control-tower' });

    expect(buildMeta(req).originalRequestURI).toBe('http://localhost:4000/control-tower/orders?limit=5');
  });

  it('has the limit and offset of a list', () => {
    expect(buildMeta(request(), { limit: 10, offset: 20 })).toMatchObject({ limit: 10, offset: 20 });
  });

  it('has a null limit when a list has no limit', () => {
    expect(buildMeta(request(), { offset: 0 })).toMatchObject({ limit: null, offset: 0 });
  });
});

describe('sending data', () => {
  it('answers 200 with the meta block and the data', () => {
    const res = response();

    sendData(request({ host: 'localhost:4000' }), res, { id: 1 });

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      meta: expect.objectContaining({ originalRequestURI: 'http://localhost:4000/orders?limit=5', limit: null, offset: null }),
      data: { id: 1 },
    });
  });

  it('answers with the status it is given, e.g. 201 for something created', () => {
    const res = response();

    sendData(request(), res, { id: 1 }, { status: 201 });

    expect(res.status).toHaveBeenCalledWith(201);
  });

  it('puts the pagination of a list in the meta block', () => {
    const res = response();

    sendData(request(), res, [], { pagination: { limit: 5, offset: 10 } });

    expect(res.json).toHaveBeenCalledWith({ meta: expect.objectContaining({ limit: 5, offset: 10 }), data: [] });
  });

  it.each([null, 0, false, '', [], 'text'])('sends %p as the data as it is', (data) => {
    const res = response();

    sendData(request(), res, data);

    expect(res.json).toHaveBeenCalledWith({ meta: expect.any(Object), data });
  });
});

describe('an error message', () => {
  it.each([
    [400, 'VALIDATION_ERROR'],
    [401, 'UNAUTHORIZED'],
    [403, 'FORBIDDEN'],
    [404, 'NOT_FOUND'],
    [409, 'CONFLICT'],
    [413, 'PAYLOAD_TOO_LARGE'],
    [415, 'UNSUPPORTED_MEDIA_TYPE'],
    [502, 'BAD_GATEWAY'],
    [503, 'SERVICE_UNAVAILABLE'],
  ])('has the code of a %i', (status, code) => {
    expect(errorBody(request(), status, 'Something').error).toEqual({ code, message: 'Something' });
  });

  it.each([500, 504, 599])('is an INTERNAL_ERROR for any other server error, like %i', (status) => {
    expect(errorBody(request(), status, 'x').error.code).toBe('INTERNAL_ERROR');
  });

  it.each([402, 405, 418, 422, 499])('is a REQUEST_ERROR for any other client error, like %i', (status) => {
    expect(errorBody(request(), status, 'x').error.code).toBe('REQUEST_ERROR');
  });

  it('has the same meta block as data, without pagination', () => {
    expect(errorBody(request({ host: 'localhost:4000' }), 404, 'Order not found')).toEqual({
      meta: expect.objectContaining({ originalRequestURI: 'http://localhost:4000/orders?limit=5', limit: null, offset: null }),
      error: { code: 'NOT_FOUND', message: 'Order not found' },
    });
  });

  it('is sent with its status', () => {
    const res = response();

    sendError(request(), res, 409, 'Username already taken');

    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({
      meta: expect.any(Object),
      error: { code: 'CONFLICT', message: 'Username already taken' },
    });
  });
});
