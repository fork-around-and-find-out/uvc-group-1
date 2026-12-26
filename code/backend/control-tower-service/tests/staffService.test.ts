// Unit tests for the Control Tower staff: npm test
import { afterAll, beforeEach, describe, expect, it } from '@jest/globals';
import { prisma } from '../src/lib/prisma.js';
import { StaffService } from '../src/services/StaffService.js';
import { HttpError } from '../src/middleware/errorHandling.js';
import { resetDatabase } from './helpers.js';

const staffService = new StaffService();
const jdoe = { username: 'jdoe', password: 'password123', role: 'operator' };

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('a new staff member', () => {
  it('is saved and sent back without the password', async () => {
    const staff = await staffService.create(jdoe);

    expect(staff).toEqual({ id: expect.any(Number), username: 'jdoe', role: 'operator' });
    expect(staff).not.toHaveProperty('password');
  });

  it('keeps the password in the database', async () => {
    const { id } = await staffService.create(jdoe);

    expect(await prisma.controlTowerStaff.findUnique({ where: { id } })).toMatchObject({ password: 'password123' });
  });

  it('cannot take a username that is taken', async () => {
    await staffService.create(jdoe);

    await expect(staffService.create({ ...jdoe, role: 'admin' })).rejects.toEqual(new HttpError(409, 'Username already taken'));
    expect(await prisma.controlTowerStaff.count()).toBe(1);
  });

  it('may have a username that differs only in case', async () => {
    await staffService.create(jdoe);

    expect(await staffService.create({ ...jdoe, username: 'JDoe' })).toMatchObject({ username: 'JDoe' });
  });
});

describe('the staff', () => {
  it('are listed oldest first, without passwords, and paged', async () => {
    for (const username of ['a', 'b', 'c']) await staffService.create({ ...jdoe, username });

    const all = await staffService.getAll();
    expect(all.map((s) => s.username)).toEqual(['a', 'b', 'c']);
    for (const staff of all) expect(staff).not.toHaveProperty('password');
    expect((await staffService.getAll({ limit: 1, offset: 2 })).map((s) => s.username)).toEqual(['c']);
  });

  it('is an empty list without staff', async () => {
    expect(await staffService.getAll()).toEqual([]);
  });

  it('are each found by id, without the password', async () => {
    const created = await staffService.create(jdoe);

    expect(await staffService.getById(created.id)).toEqual(created);
  });

  it('are each a 404 when there is none with that id', async () => {
    await expect(staffService.getById(999)).rejects.toEqual(new HttpError(404, 'Staff member not found'));
  });
});

describe('a change to a staff member', () => {
  it('changes only the fields that are sent, and sends no password back', async () => {
    const { id } = await staffService.create(jdoe);

    const staff = await staffService.update(id, { role: 'admin' });

    expect(staff).toEqual({ id, username: 'jdoe', role: 'admin' });
  });

  it('can change the password', async () => {
    const { id } = await staffService.create(jdoe);

    expect(await staffService.update(id, { password: 'new-password' })).not.toHaveProperty('password');
    expect(await prisma.controlTowerStaff.findUnique({ where: { id } })).toMatchObject({ password: 'new-password' });
  });

  it('may keep the staff member\'s own username', async () => {
    const { id } = await staffService.create(jdoe);

    expect(await staffService.update(id, { username: 'jdoe', role: 'viewer' })).toMatchObject({ username: 'jdoe', role: 'viewer' });
  });

  it('cannot take the username of someone else, and changes nothing', async () => {
    await staffService.create({ ...jdoe, username: 'msmith' });
    const { id } = await staffService.create(jdoe);

    await expect(staffService.update(id, { username: 'msmith', role: 'admin' })).rejects.toEqual(
      new HttpError(409, 'Username already taken'),
    );
    expect(await staffService.getById(id)).toMatchObject({ username: 'jdoe', role: 'operator' });
  });

  it('is a 404 for a staff member that does not exist', async () => {
    await expect(staffService.update(999, { role: 'admin' })).rejects.toEqual(new HttpError(404, 'Staff member not found'));
  });
});
