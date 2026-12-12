// STAFF: the webshop's staff, who can change orders (webshop-service, requireStaff). Registering always gives USER.
export type Role = 'USER' | 'STAFF' | 'ADMIN';

export interface JwtPayload {
  sub: number;
  email: string;
  role: Role;
  iat?: number;
  exp?: number;
}
