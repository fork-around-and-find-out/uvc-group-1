import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import type {
  CreateControlTowerStaffInput,
  UpdateControlTowerStaffInput,
  PaginationQuery,
} from '../validation/schemas.js';

// Never send the password back to clients
const omitPassword = { password: true } as const;

export class StaffService {
  async getAll({ limit, offset }: PaginationQuery = { offset: 0 }) {
    return prisma.controlTowerStaff.findMany({ omit: omitPassword, orderBy: { id: 'asc' }, skip: offset, take: limit });
  }

  async getById(id: number) {
    const staff = await prisma.controlTowerStaff.findUnique({ where: { id }, omit: omitPassword });
    if (!staff) throw new HttpError(404, 'Staff member not found');
    return staff;
  }

  async create(input: CreateControlTowerStaffInput) {
    await this.ensureUsernameFree(input.username);
    // TODO: hash the password once auth is set up (seed data is plain text for now)
    return prisma.controlTowerStaff.create({ data: input, omit: omitPassword });
  }

  async update(id: number, input: UpdateControlTowerStaffInput) {
    await this.getById(id);
    if (input.username !== undefined) await this.ensureUsernameFree(input.username, id);
    return prisma.controlTowerStaff.update({ where: { id }, data: input, omit: omitPassword });
  }

  private async ensureUsernameFree(username: string, excludeId?: number) {
    const existing = await prisma.controlTowerStaff.findFirst({ where: { username }, select: { id: true } });
    if (existing && existing.id !== excludeId) throw new HttpError(409, 'Username already taken');
  }
}
