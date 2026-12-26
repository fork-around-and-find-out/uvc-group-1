// Unit tests for the tasks staff resolve in the Control Tower: npm test
import { afterAll, beforeEach, describe, expect, it } from '@jest/globals';
import { prisma } from '../src/lib/prisma.js';
import {
  CONTACT_ACTION,
  PICKING_STATUS,
  RESTOCK_ACTION,
  RETURN_ACTION,
  RETURN_REQUESTED_STATUS,
  TaskService,
} from '../src/services/TaskService.js';
import { HttpError } from '../src/middleware/errorHandling.js';
import { createOrder, createOrganizations, resetDatabase } from './helpers.js';

const taskService = new TaskService();

beforeEach(async () => {
  await resetDatabase();
  const { Webshop } = await createOrganizations();
  await createOrder(Webshop.id, { id: 1 });
  await createOrder(Webshop.id, { id: 2 });
});

afterAll(async () => {
  await prisma.$disconnect();
});

const actions = async () => (await prisma.task.findMany({ orderBy: { id: 'asc' } })).map((t) => `${t.orderId}:${t.action}`);

describe('the names other services and the frontend rely on', () => {
  it('stay the same', () => {
    expect(RESTOCK_ACTION).toBe('RESTOCK');
    expect(CONTACT_ACTION).toBe('CONTACT');
    expect(RETURN_ACTION).toBe('RETURN');
    expect(PICKING_STATUS).toBe('Picking');
    expect(RETURN_REQUESTED_STATUS).toBe('return requested');
  });
});

describe('a new task', () => {
  it('is saved for its order', async () => {
    const task = await taskService.create({ orderId: 1, description: 'Pack items into box', action: 'PACK' });

    expect(task).toEqual({ id: expect.any(Number), orderId: 1, description: 'Pack items into box', action: 'PACK' });
    expect(await taskService.getById(task.id)).toEqual(task);
  });

  it('is a 404 for an order that does not exist, and is not saved', async () => {
    await expect(taskService.create({ orderId: 999, description: 'x', action: 'PACK' })).rejects.toEqual(
      new HttpError(404, 'Order not found'),
    );
    expect(await prisma.task.count()).toBe(0);
  });

  it('may be one of several of the same order and action', async () => {
    await taskService.create({ orderId: 1, description: 'First', action: 'PACK' });
    await taskService.create({ orderId: 1, description: 'Second', action: 'PACK' });

    expect(await prisma.task.count()).toBe(2);
  });

  it('keeps special characters in its description', async () => {
    const description = 'Klant "Jansen" — 3 × 02-L-W-00 <b>urgent</b> 🎁';

    expect(await taskService.create({ orderId: 1, description, action: 'PACK' })).toMatchObject({ description });
  });
});

describe('the tasks', () => {
  it('are listed oldest first, and paged', async () => {
    for (const description of ['A', 'B', 'C', 'D']) await taskService.create({ orderId: 1, description, action: 'PACK' });

    expect((await taskService.getAll()).map((t) => t.description)).toEqual(['A', 'B', 'C', 'D']);
    expect((await taskService.getAll({ limit: 2, offset: 1 })).map((t) => t.description)).toEqual(['B', 'C']);
    expect(await taskService.getAll({ offset: 4 })).toEqual([]);
  });

  it('are each a 404 when there is none with that id', async () => {
    await expect(taskService.getById(999)).rejects.toEqual(new HttpError(404, 'Task not found'));
  });
});

describe('a change to a task', () => {
  it('changes only the fields that are sent', async () => {
    const { id } = await taskService.create({ orderId: 1, description: 'Pack', action: 'PACK' });

    expect(await taskService.update(id, { description: 'Pack carefully' }))
      .toEqual({ id, orderId: 1, description: 'Pack carefully', action: 'PACK' });
  });

  it('can move the task to another order', async () => {
    const { id } = await taskService.create({ orderId: 1, description: 'Pack', action: 'PACK' });

    expect(await taskService.update(id, { orderId: 2 })).toMatchObject({ orderId: 2 });
  });

  it('is a 404 for an order that does not exist, and changes nothing', async () => {
    const task = await taskService.create({ orderId: 1, description: 'Pack', action: 'PACK' });

    await expect(taskService.update(task.id, { orderId: 999, description: 'Changed' })).rejects.toEqual(
      new HttpError(404, 'Order not found'),
    );
    expect(await taskService.getById(task.id)).toEqual(task);
  });

  it('is a 404 for a task that does not exist', async () => {
    await expect(taskService.update(999, { action: 'PACK' })).rejects.toEqual(new HttpError(404, 'Task not found'));
  });
});

describe('resolving a task', () => {
  it('removes it and sends it back', async () => {
    const task = await taskService.create({ orderId: 1, description: 'Pack', action: 'PACK' });

    expect(await taskService.delete(task.id)).toEqual(task);
    expect(await prisma.task.count()).toBe(0);
  });

  it('leaves the other tasks', async () => {
    const task = await taskService.create({ orderId: 1, description: 'Pack', action: 'PACK' });
    await taskService.create({ orderId: 1, description: 'Ship', action: 'SHIP' });

    await taskService.delete(task.id);

    expect(await actions()).toEqual(['1:SHIP']);
  });

  it('is a 404 for a task that does not exist, also when it was resolved already', async () => {
    const { id } = await taskService.create({ orderId: 1, description: 'Pack', action: 'PACK' });
    await taskService.delete(id);

    await expect(taskService.delete(id)).rejects.toEqual(new HttpError(404, 'Task not found'));
    await expect(taskService.delete(999)).rejects.toEqual(new HttpError(404, 'Task not found'));
  });
});

describe('the tasks removed for an order', () => {
  beforeEach(async () => {
    await prisma.task.createMany({
      data: [
        { orderId: 1, description: 'Not enough stock', action: RESTOCK_ACTION },
        { orderId: 1, description: 'Another shortage', action: RESTOCK_ACTION },
        { orderId: 1, description: 'Call about the delay', action: CONTACT_ACTION },
        { orderId: 1, description: 'Pack', action: 'PACK' },
        { orderId: 2, description: 'Not enough stock', action: RESTOCK_ACTION },
        { orderId: 2, description: 'Call about the delay', action: CONTACT_ACTION },
      ],
    });
  });

  it('are all its restock tasks once it has its stock', async () => {
    await taskService.removeRestockTasks(1);

    expect(await actions()).toEqual(['1:CONTACT', '1:PACK', '2:RESTOCK', '2:CONTACT']);
  });

  it('are all its delay tasks once the customer has it', async () => {
    await taskService.removeDelayTasks(1);

    expect(await actions()).toEqual(['1:RESTOCK', '1:RESTOCK', '1:PACK', '2:RESTOCK', '2:CONTACT']);
  });

  it('are none when it has none of them, e.g. because staff resolved them already', async () => {
    await taskService.removeRestockTasks(1);

    await expect(taskService.removeRestockTasks(1)).resolves.toBeUndefined();
    await expect(taskService.removeDelayTasks(999)).resolves.toBeUndefined();
    expect(await prisma.task.count()).toBe(4);
  });
});

describe('the return task of an order', () => {
  it('has the note of the customer', async () => {
    await taskService.addReturnTask(1, 'Wrong size: 1 × 02-L-W-00');

    expect(await prisma.task.findMany()).toEqual([
      expect.objectContaining({ orderId: 1, action: RETURN_ACTION, description: 'The customer requested a return: Wrong size: 1 × 02-L-W-00' }),
    ]);
  });

  it.each([undefined, ''])('only says that the customer requested a return without a note (%p)', async (note) => {
    await taskService.addReturnTask(1, note);

    expect(await prisma.task.findFirst()).toMatchObject({ description: 'The customer requested a return' });
  });

  it('is added once per order', async () => {
    await taskService.addReturnTask(1, 'First');
    await taskService.addReturnTask(1, 'Second');
    await taskService.addReturnTask(2);

    expect(await actions()).toEqual(['1:RETURN', '2:RETURN']);
  });

  it('can be added again once staff resolved it', async () => {
    await taskService.addReturnTask(1, 'First');
    const [task] = await prisma.task.findMany();
    await taskService.delete(task.id);

    await taskService.addReturnTask(1, 'Again');

    expect(await prisma.task.findFirst()).toMatchObject({ description: 'The customer requested a return: Again' });
  });
});
