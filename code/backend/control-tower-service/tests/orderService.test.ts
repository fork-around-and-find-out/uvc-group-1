// Unit tests for orders, their status changes and the organizations that hold them: npm test
import { afterAll, beforeEach, describe, expect, it } from '@jest/globals';
import { prisma } from '../src/lib/prisma.js';
import { OrderService } from '../src/services/OrderService.js';
import { CONTACT_ACTION, RESTOCK_ACTION, RETURN_ACTION } from '../src/services/TaskService.js';
import { HttpError } from '../src/middleware/errorHandling.js';
import { createOrder, createOrganizations, resetDatabase, type OrganizationName } from './helpers.js';

const orderService = new OrderService();
let organizations: Record<OrganizationName, { id: number; name: string }>;

beforeEach(async () => {
  await resetDatabase();
  organizations = await createOrganizations();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('the list of orders', () => {
  it('is empty without orders', async () => {
    expect(await orderService.getAllOrders()).toEqual([]);
  });

  it('has every order, oldest first', async () => {
    await createOrder(organizations.Webshop.id, { id: 3 });
    await createOrder(organizations.Webshop.id, { id: 1 });
    await createOrder(organizations.Webshop.id, { id: 2 });

    expect((await orderService.getAllOrders()).map((order) => order.id)).toEqual([1, 2, 3]);
  });

  it('is paged with a limit and an offset', async () => {
    for (const id of [1, 2, 3, 4, 5]) await createOrder(organizations.Webshop.id, { id });

    expect((await orderService.getAllOrders({ limit: 2, offset: 0 })).map((o) => o.id)).toEqual([1, 2]);
    expect((await orderService.getAllOrders({ limit: 2, offset: 3 })).map((o) => o.id)).toEqual([4, 5]);
    expect((await orderService.getAllOrders({ offset: 1 })).map((o) => o.id)).toEqual([2, 3, 4, 5]);
    expect(await orderService.getAllOrders({ limit: 10, offset: 5 })).toEqual([]);
  });
});

describe('one order', () => {
  it('is found by its id', async () => {
    const order = await createOrder(organizations.Warehouse.id, { id: 4, customer: 12, status: 'PICKING' });

    expect(await orderService.getOrderById(4)).toEqual(order);
  });

  it('is a 404 when there is none with that id', async () => {
    await expect(orderService.getOrderById(999)).rejects.toEqual(new HttpError(404, 'Order not found'));
  });
});

describe('a new order', () => {
  const input = { customer: 1001, status: 'CREATED', estimatedDeliveryTime: '2027-01-15T10:30:00Z' };

  it('starts at the Webshop when it has no owner', async () => {
    const order = await orderService.createOrder(input);

    expect(order).toMatchObject({ customer: 1001, status: 'CREATED', currentOwner: organizations.Webshop.id });
    expect(order.estimatedDeliveryTime).toEqual(new Date('2027-01-15T10:30:00Z'));
    expect(await prisma.order.count()).toBe(1);
  });

  it('starts at the owner it is given', async () => {
    expect(await orderService.createOrder({ ...input, currentOwner: organizations.Warehouse.id }))
      .toMatchObject({ currentOwner: organizations.Warehouse.id });
  });

  it('keeps the webshop\'s order id, so it has the same id in every service', async () => {
    expect(await orderService.createOrder({ ...input, id: 42 })).toMatchObject({ id: 42 });
    expect(await orderService.getOrderById(42)).toMatchObject({ customer: 1001 });
  });

  it('gets a new id, higher than any order has, without one', async () => {
    await createOrder(organizations.Webshop.id, { id: 10 });

    const order = await orderService.createOrder(input);

    expect(order.id).toBeGreaterThan(10);
    expect(await prisma.order.count()).toBe(2);
  });

  it('is a 409 when an order with its id exists already, and the existing order stays as it was', async () => {
    const existing = await createOrder(organizations.Webshop.id, { id: 7, customer: 5 });

    await expect(orderService.createOrder({ ...input, id: 7 })).rejects.toEqual(
      new HttpError(409, 'An order with this id already exists'),
    );
    expect(await orderService.getOrderById(7)).toEqual(existing);
  });

  it('is a 404 for an owner that does not exist, and is not saved', async () => {
    await expect(orderService.createOrder({ ...input, currentOwner: 999 })).rejects.toEqual(
      new HttpError(404, 'Organization not found'),
    );
    expect(await prisma.order.count()).toBe(0);
  });

  it('is a 404 without an owner when the Webshop is not an organization', async () => {
    await prisma.organization.delete({ where: { id: organizations.Webshop.id } });

    await expect(orderService.createOrder(input)).rejects.toEqual(new HttpError(404, "Organization 'Webshop' not found"));
  });

  it('takes a date without a time as midnight UTC', async () => {
    const order = await orderService.createOrder({ ...input, estimatedDeliveryTime: '2027-01-15' });

    expect(order.estimatedDeliveryTime).toEqual(new Date('2027-01-15T00:00:00Z'));
  });

  it('takes a date with an offset as that moment', async () => {
    const order = await orderService.createOrder({ ...input, estimatedDeliveryTime: '2027-01-15T11:30:00+01:00' });

    expect(order.estimatedDeliveryTime).toEqual(new Date('2027-01-15T10:30:00Z'));
  });
});

describe('a change to an order', () => {
  beforeEach(async () => {
    await createOrder(organizations.Webshop.id, { id: 1, customer: 5, status: 'CREATED' });
  });

  it('changes only the fields that are sent', async () => {
    const order = await orderService.updateOrder(1, { customer: 6 });

    expect(order).toMatchObject({
      customer: 6,
      status: 'CREATED',
      currentOwner: organizations.Webshop.id,
      estimatedDeliveryTime: new Date('2026-12-20T10:00:00Z'),
    });
  });

  it('can move the order to another owner', async () => {
    expect(await orderService.updateOrder(1, { currentOwner: organizations.DHL.id }))
      .toMatchObject({ currentOwner: organizations.DHL.id });
  });

  it('can move the expected delivery', async () => {
    const order = await orderService.updateOrder(1, { estimatedDeliveryTime: '2027-02-01T09:00:00Z' });

    expect(order.estimatedDeliveryTime).toEqual(new Date('2027-02-01T09:00:00Z'));
  });

  it('keeps the order as it is when nothing is sent', async () => {
    const before = await orderService.getOrderById(1);

    expect(await orderService.updateOrder(1, {})).toEqual(before);
  });

  it('is a 404 for an order that does not exist', async () => {
    await expect(orderService.updateOrder(999, { customer: 1 })).rejects.toEqual(new HttpError(404, 'Order not found'));
  });

  it('is a 404 for an owner that does not exist, and changes nothing', async () => {
    await expect(orderService.updateOrder(1, { customer: 9, currentOwner: 999 })).rejects.toEqual(
      new HttpError(404, 'Organization not found'),
    );
    expect(await orderService.getOrderById(1)).toMatchObject({ customer: 5, currentOwner: organizations.Webshop.id });
  });
});

describe('a new status change', () => {
  beforeEach(async () => {
    await createOrder(organizations.Webshop.id, { id: 1, status: 'CREATED' });
  });

  const change = { orderId: 1, author: 'Warehouse', lastStatus: 'CREATED', newStatus: 'Packed' };

  it('is saved with the id of the organization that sent it', async () => {
    const statusChange = await orderService.createStatusChange(change);

    expect(statusChange).toMatchObject({
      orderId: 1,
      author: organizations.Warehouse.id,
      lastStatus: 'CREATED',
      newStatus: 'Packed',
      changedAt: expect.any(Date),
    });
    expect(await orderService.getStatusChangeById(statusChange.id)).toEqual(statusChange);
  });

  it('gives the order its new status and owner', async () => {
    await orderService.createStatusChange(change);

    expect(await orderService.getOrderById(1)).toMatchObject({ status: 'Packed', currentOwner: organizations.Warehouse.id });
  });

  it('keeps the whole history', async () => {
    await orderService.createStatusChange(change);
    await orderService.createStatusChange({ ...change, author: 'DHL', lastStatus: 'Packed', newStatus: 'In transit' });

    expect((await orderService.getAllStatusChanges()).map((c) => c.newStatus)).toEqual(['Packed', 'In transit']);
    expect(await orderService.getOrderById(1)).toMatchObject({ status: 'In transit', currentOwner: organizations.DHL.id });
  });

  it('is a 404 for an order that does not exist', async () => {
    await expect(orderService.createStatusChange({ ...change, orderId: 999 })).rejects.toEqual(
      new HttpError(404, 'Order not found'),
    );
    expect(await prisma.statusChange.count()).toBe(0);
  });

  it('is a 404 for an author that does not exist, and changes nothing', async () => {
    await expect(orderService.createStatusChange({ ...change, author: 'FedEx' })).rejects.toEqual(
      new HttpError(404, "Organization 'FedEx' not found"),
    );
    expect(await prisma.statusChange.count()).toBe(0);
    expect(await orderService.getOrderById(1)).toMatchObject({ status: 'CREATED', currentOwner: organizations.Webshop.id });
  });

  it('matches the author\'s name exactly, case included', async () => {
    await expect(orderService.createStatusChange({ ...change, author: 'warehouse' })).rejects.toEqual(
      new HttpError(404, "Organization 'warehouse' not found"),
    );
  });

  it('adds no delay without delay days, or with 0', async () => {
    await orderService.createStatusChange(change);
    await orderService.createStatusChange({ ...change, delayDays: 0 });

    expect(await prisma.delay.count()).toBe(0);
    expect(await prisma.task.count()).toBe(0);
    expect((await orderService.getOrderById(1)).estimatedDeliveryTime).toEqual(new Date('2026-12-20T10:00:00Z'));
  });

  it('moves the expected delivery by its delay, and gives staff a task to contact the customer', async () => {
    await orderService.createStatusChange({ ...change, author: 'DHL', newStatus: 'Stuck in customs', delayDays: 2 });

    expect((await orderService.getOrderById(1)).estimatedDeliveryTime).toEqual(new Date('2026-12-22T10:00:00Z'));
    expect(await prisma.delay.findMany()).toEqual([
      expect.objectContaining({ orderId: 1, author: 'DHL', days: 2, reason: 'Stuck in customs', purchaseOrderId: null }),
    ]);
    expect(await prisma.task.findMany()).toEqual([expect.objectContaining({ orderId: 1, action: CONTACT_ACTION })]);
  });

  it('has no reason for its delay when its status only says Delayed', async () => {
    await orderService.createStatusChange({ ...change, newStatus: 'Delayed', delayDays: 1 });

    expect(await prisma.delay.findFirst()).toMatchObject({ author: 'Warehouse', days: 1, reason: null });
  });

  it('removes the tasks about its delays once the customer has the order, and leaves the other tasks', async () => {
    await orderService.createStatusChange({ ...change, author: 'DHL', newStatus: 'Stuck in customs', delayDays: 1 });
    await prisma.task.create({ data: { orderId: 1, description: 'Call the customer back', action: 'CALL' } });

    await orderService.createStatusChange({ ...change, author: 'DHL', newStatus: 'Delivered', withCustomer: true });

    expect((await prisma.task.findMany()).map((t) => t.action)).toEqual(['CALL']);
    // The delay itself stays, so the webshop can keep explaining the date
    expect(await prisma.delay.count()).toBe(1);
  });

  it('keeps the tasks about its delays while the customer does not have the order', async () => {
    await orderService.createStatusChange({ ...change, author: 'DHL', newStatus: 'Stuck in customs', delayDays: 1 });

    await orderService.createStatusChange({ ...change, author: 'DHL', newStatus: 'In transit', withCustomer: false });

    expect(await prisma.task.count()).toBe(1);
  });

  it('removes the restock tasks once the warehouse starts picking the order', async () => {
    await prisma.task.createMany({
      data: [
        { orderId: 1, description: 'Not enough stock', action: RESTOCK_ACTION },
        { orderId: 1, description: 'Call the customer', action: CONTACT_ACTION },
      ],
    });

    await orderService.createStatusChange({ ...change, newStatus: 'Picking' });

    expect((await prisma.task.findMany()).map((t) => t.action)).toEqual([CONTACT_ACTION]);
  });

  it('only removes the restock tasks of its own order', async () => {
    await createOrder(organizations.Webshop.id, { id: 2 });
    await prisma.task.create({ data: { orderId: 2, description: 'Not enough stock', action: RESTOCK_ACTION } });

    await orderService.createStatusChange({ ...change, newStatus: 'Picking' });

    expect(await prisma.task.findMany()).toEqual([expect.objectContaining({ orderId: 2, action: RESTOCK_ACTION })]);
  });

  it('gives staff a return task with the note when the customer requests a return', async () => {
    await orderService.createStatusChange({
      ...change, author: 'Webshop', newStatus: 'return requested', note: 'Broken mug: 1 × 02-L-W-00',
    });

    expect(await prisma.task.findMany()).toEqual([
      expect.objectContaining({ orderId: 1, action: RETURN_ACTION, description: 'The customer requested a return: Broken mug: 1 × 02-L-W-00' }),
    ]);
  });

  it('keeps the note out of the status history', async () => {
    const statusChange = await orderService.createStatusChange({ ...change, newStatus: 'return requested', note: 'Too small' });

    expect(statusChange).not.toHaveProperty('note');
  });

  it('gives an order only one return task, also when the webshop sends the request again', async () => {
    await orderService.createStatusChange({ ...change, author: 'Webshop', newStatus: 'return requested', note: 'First' });
    await orderService.createStatusChange({ ...change, author: 'Webshop', newStatus: 'return requested', note: 'Second' });

    expect(await prisma.task.findMany()).toEqual([expect.objectContaining({ description: 'The customer requested a return: First' })]);
  });

  it('gives no return task for a status that is only written differently', async () => {
    await orderService.createStatusChange({ ...change, newStatus: 'Return Requested' });

    expect(await prisma.task.count()).toBe(0);
  });
});

describe('the status changes', () => {
  beforeEach(async () => {
    await createOrder(organizations.Webshop.id, { id: 1 });
  });

  const save = (newStatus: string) => prisma.statusChange.create({
    data: { orderId: 1, author: organizations.Warehouse.id, lastStatus: 'CREATED', newStatus },
  });

  it('are listed oldest first, and paged', async () => {
    for (const status of ['A', 'B', 'C']) await save(status);

    expect((await orderService.getAllStatusChanges()).map((c) => c.newStatus)).toEqual(['A', 'B', 'C']);
    expect((await orderService.getAllStatusChanges({ limit: 1, offset: 1 })).map((c) => c.newStatus)).toEqual(['B']);
  });

  it('are each a 404 when there is none with that id', async () => {
    await expect(orderService.getStatusChangeById(999)).rejects.toEqual(new HttpError(404, 'Status change not found'));
  });

  describe('changed afterwards', () => {
    it('change only the fields that are sent', async () => {
      const { id } = await save('Packed');

      expect(await orderService.updateStatusChange(id, { newStatus: 'Picking' })).toMatchObject({
        lastStatus: 'CREATED',
        newStatus: 'Picking',
        author: organizations.Warehouse.id,
      });
    });

    it('get the id of an author given by name', async () => {
      const { id } = await save('Packed');

      expect(await orderService.updateStatusChange(id, { author: 'DHL' })).toMatchObject({ author: organizations.DHL.id });
    });

    it('can move to another order', async () => {
      await createOrder(organizations.Webshop.id, { id: 2 });
      const { id } = await save('Packed');

      expect(await orderService.updateStatusChange(id, { orderId: 2 })).toMatchObject({ orderId: 2 });
    });

    it('do not change the order\'s own status', async () => {
      const { id } = await save('Packed');

      await orderService.updateStatusChange(id, { newStatus: 'Picking' });

      expect(await orderService.getOrderById(1)).toMatchObject({ status: 'CREATED' });
    });

    it.each([
      [{ orderId: 999 }, new HttpError(404, 'Order not found')],
      [{ author: 'FedEx' }, new HttpError(404, "Organization 'FedEx' not found")],
    ])('are a 404 with %p', async (input, error) => {
      const { id } = await save('Packed');

      await expect(orderService.updateStatusChange(id, input)).rejects.toEqual(error);
    });

    it('are a 404 when there is none with that id', async () => {
      await expect(orderService.updateStatusChange(999, { newStatus: 'x' })).rejects.toEqual(
        new HttpError(404, 'Status change not found'),
      );
    });
  });
});

describe('the organizations', () => {
  it('are listed oldest first, and paged', async () => {
    expect((await orderService.getAllOrganizations()).map((o) => o.name)).toEqual(['Hong Kong', 'Warehouse', 'Webshop', 'DHL', 'PRINTZ']);
    expect((await orderService.getAllOrganizations({ limit: 2, offset: 3 })).map((o) => o.name)).toEqual(['DHL', 'PRINTZ']);
  });

  it('are found by id and by exact name', async () => {
    expect(await orderService.getOrganizationById(organizations.DHL.id)).toEqual(organizations.DHL);
    expect(await orderService.getOrganizationByName('DHL')).toEqual(organizations.DHL);
  });

  it.each(['dhl', 'DHL ', ' DHL', 'Dhl', ''])('are not found by the name %p', async (name) => {
    await expect(orderService.getOrganizationByName(name)).rejects.toEqual(new HttpError(404, `Organization '${name}' not found`));
  });

  it('are a 404 for an id that does not exist', async () => {
    await expect(orderService.getOrganizationById(999)).rejects.toEqual(new HttpError(404, 'Organization not found'));
  });

  it('can be added', async () => {
    const organization = await orderService.createOrganization({ name: 'FedEx' });

    expect(await orderService.getOrganizationByName('FedEx')).toEqual(organization);
  });

  it('cannot share a name', async () => {
    await expect(orderService.createOrganization({ name: 'DHL' })).rejects.toEqual(
      new HttpError(409, "An organization named 'DHL' already exists"),
    );
  });

  it('may have names that differ only in case', async () => {
    expect(await orderService.createOrganization({ name: 'dhl' })).toMatchObject({ name: 'dhl' });
  });

  it('can be renamed', async () => {
    expect(await orderService.updateOrganization(organizations.DHL.id, { name: 'DHL Express' }))
      .toEqual({ id: organizations.DHL.id, name: 'DHL Express' });
  });

  it('can keep their own name when they are saved again', async () => {
    expect(await orderService.updateOrganization(organizations.DHL.id, { name: 'DHL' })).toEqual(organizations.DHL);
    expect(await orderService.updateOrganization(organizations.DHL.id, {})).toEqual(organizations.DHL);
  });

  it('cannot be renamed to the name of another one', async () => {
    await expect(orderService.updateOrganization(organizations.DHL.id, { name: 'PRINTZ' })).rejects.toEqual(
      new HttpError(409, "An organization named 'PRINTZ' already exists"),
    );
  });

  it('are a 404 when one that does not exist is renamed', async () => {
    await expect(orderService.updateOrganization(999, { name: 'New' })).rejects.toEqual(new HttpError(404, 'Organization not found'));
  });
});
