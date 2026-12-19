import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { HttpError } from './errorHandling.js';
import { config } from '../config.js';

// The auth-service's roles that can do the staff's work. Registering always gives USER, so nobody can make themselves staff.
const STAFF_ROLES = ['STAFF', 'ADMIN'];

if (!config.jwtSecret) {
  console.warn('JWT_SECRET is not set: the staff routes answer 503 until it is (the same one as the auth-service, see .env.example)');
}

// For the routes only the webshop's staff can use. The staff log in at the auth-service (POST /auth/login) and send its
// token along as "Authorization: Bearer <token>". It is checked here with the same JWT_SECRET, without asking the
// auth-service. Customers log in at the webshop-service itself and have no token, so they can't get past this.
export const requireStaff: RequestHandler = (req, _res, next) => {
  const secret = config.jwtSecret;
  if (!secret) throw new HttpError(503, 'Staff can not be checked right now');

  const [scheme, token] = req.get('authorization')?.split(' ') ?? [];
  if (scheme?.toLowerCase() !== 'bearer' || !token) throw new HttpError(401, 'Log in as staff first');

  let payload: string | jwt.JwtPayload;
  try {
    payload = jwt.verify(token, secret, { algorithms: ['HS256'] });
  } catch {
    throw new HttpError(401, 'Your staff login is invalid or has expired; log in again');
  }
  if (typeof payload === 'string' || !STAFF_ROLES.includes(payload.role)) {
    throw new HttpError(403, 'Only staff can do this');
  }
  next();
};
