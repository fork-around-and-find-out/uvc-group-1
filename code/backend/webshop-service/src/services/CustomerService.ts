import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import type { CreateCustomerInput, LoginInput, PaginationQuery, UpdateCustomerInput } from '../validation/schemas.js';
import { orderSyncService } from './OrderSyncService.js';

// The password hash must never leave the server
export const omitPassword = { passwordHash: true } as const;

// bcrypt cost factor; the same as the hashes in the seed data
const BCRYPT_ROUNDS = 12;

const hashPassword = (password: string) => bcrypt.hash(password, BCRYPT_ROUNDS);

// Checked when the email is unknown, so a failed login takes as long whether or not the account exists.
// Made on the first login, not when the file loads
let dummyHash: Promise<string> | undefined;

export class CustomerService {
  async getAll({ limit, offset }: PaginationQuery) {
    return prisma.customer.findMany({ omit: omitPassword, orderBy: { id: 'asc' }, take: limit, skip: offset });
  }

  async getById(id: number) {
    const customer = await prisma.customer.findUnique({ where: { id }, omit: omitPassword });
    if (!customer) throw new HttpError(404, 'Customer not found');
    return customer;
  }

  // "My Orders" (FR20): newest first, each with its status, expected delivery date and products.
  // In transit and delivered are brought up to date from DHL first, the expected delivery from the Control Tower,
  // and each order gets its tracking from the Control Tower: the latest status, when, and the delays (US-008, US-042).
  async getOrders(id: number, { limit, offset }: PaginationQuery) {
    await this.getById(id);
    const orders = await prisma.order.findMany({
      where: { customerId: id },
      include: { status: true, orderParts: { orderBy: { id: 'asc' }, include: { product: true } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
      skip: offset,
    });
    return orderSyncService.withTracking(orders);
  }

  // FR22: a customer registers as a Consumer (B2C) or a Business (B2B); every order they place gets that type
  async register({ password, ...input }: CreateCustomerInput) {
    await this.checkUnique(input);
    return prisma.customer.create({
      data: { ...input, passwordHash: await hashPassword(password) },
      omit: omitPassword,
    });
  }

  async login({ email, password }: LoginInput) {
    const customer = await prisma.customer.findUnique({ where: { email } });
    const valid = await bcrypt.compare(password, customer?.passwordHash ?? await (dummyHash ??= hashPassword('no account has this password')));
    if (!customer || !valid) throw new HttpError(401, 'Invalid email or password');
    return this.getById(customer.id);
  }

  async update(id: number, { password, ...input }: UpdateCustomerInput) {
    await this.getById(id);
    await this.checkUnique(input, id);
    return prisma.customer.update({
      where: { id },
      data: { ...input, ...(password && { passwordHash: await hashPassword(password) }) },
      omit: omitPassword,
    });
  }

  // Usernames and emails are unique, so a clash is a 409 instead of a database error
  private async checkUnique({ username, email }: { username?: string; email?: string }, exceptId?: number) {
    const taken = [
      ...(username ? [{ username }] : []),
      ...(email ? [{ email }] : []),
    ];
    if (taken.length === 0) return;

    const clash = await prisma.customer.findFirst({
      where: { ...(exceptId !== undefined && { id: { not: exceptId } }), OR: taken },
    });
    if (clash) {
      throw new HttpError(409, clash.email === email ? 'Email is already registered' : 'Username is already taken');
    }
  }
}

export const customerService = new CustomerService();
