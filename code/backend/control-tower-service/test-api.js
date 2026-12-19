#!/usr/bin/env node

/**
 * CONTROL TOWER API SMOKE TEST
 *
 * Run the server first (with seeded data): npm run prisma:seed && npm run dev
 * Then run: npm run test:api
 *
 * Targets http://localhost:$PORT (default 4000), or BASE_URL if set.
 *
 * The checks leave the seeded data unchanged: PATCH requests send back the values a
 * record already has, and POST requests only send invalid bodies, which are rejected.
 * The exceptions are one new order, with its status changes, delays and return, and new purchase orders for it,
 * and a purchase order for a test product, whose stock task is resolved again.
 */

import 'dotenv/config';

const BASE = process.env.BASE_URL || `http://localhost:${process.env.PORT || 4000}`;

async function request(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  try {
    return { status: res.status, body: text ? JSON.parse(text) : null };
  } catch {
    // Not JSON, e.g. Express' default HTML 404 page
    return { status: res.status, body: text };
  }
}

const get = (path) => request('GET', path);
const post = (path, body) => request('POST', path, body);
const patch = (path, body) => request('PATCH', path, body);
const del = (path) => request('DELETE', path);

// Stops the test with an error if the check is false
function check(name, passed, response) {
  if (!passed) {
    throw new Error(name + ' failed: ' + JSON.stringify(response));
  }
  console.log('ok - ' + name);
}

async function main() {
  const health = await get('/health');
  check('Health check', health.status === 200, health);

  const missing = await get('/not-found');
  check('Unknown route returns 404', missing.status === 404, missing);

  // --- Organizations ---
  const organizations = await get('/organizations');
  check('List organizations', organizations.status === 200 && Array.isArray(organizations.body.data), organizations);

  const pagedOrganizations = await get('/organizations?limit=2&offset=1');
  check('List organizations with limit and offset', pagedOrganizations.status === 200 && pagedOrganizations.body.data.length <= 2, pagedOrganizations);

  const invalidLimit = await get('/organizations?limit=0');
  check('Invalid limit returns 400', invalidLimit.status === 400, invalidLimit);

  const orgId = organizations.body.data[0].id;
  const organization = await get(`/organizations/${orgId}`);
  check('Get organization', organization.status === 200 && organization.body.data.name, organization);
  const orgName = organization.body.data.name;

  const unknownOrganization = await get('/organizations/999999');
  check('Unknown organization returns 404', unknownOrganization.status === 404, unknownOrganization);

  const invalidOrganizationId = await get('/organizations/abc');
  check('Invalid organization id returns 400', invalidOrganizationId.status === 400, invalidOrganizationId);

  // Sends the name the organization already has, so the seeded data stays the same
  const updatedOrganization = await patch(`/organizations/${orgId}`, { name: organization.body.data.name });
  check('Update organization', updatedOrganization.status === 200, updatedOrganization);

  const invalidOrganization = await post('/organizations', { name: '' });
  check('Empty organization name returns 400', invalidOrganization.status === 400, invalidOrganization);

  // --- Orders ---
  const orders = await get('/orders');
  check('List orders', orders.status === 200 && Array.isArray(orders.body.data), orders);

  const orderId = orders.body.data[0].id;
  const order = await get(`/orders/${orderId}`);
  check('Get order', order.status === 200 && order.body.data.status, order);

  const unknownOrder = await get('/orders/999999');
  check('Unknown order returns 404', unknownOrder.status === 404, unknownOrder);

  const invalidOrderId = await get('/orders/0');
  check('Invalid order id returns 400', invalidOrderId.status === 400, invalidOrderId);

  // Sends the values the order already has, so the seeded data stays the same
  const updatedOrder = await patch(`/orders/${orderId}`, {
    customer: order.body.data.customer,
    currentOwner: order.body.data.currentOwner,
  });
  check('Update order', updatedOrder.status === 200, updatedOrder);

  const unknownOwner = await patch(`/orders/${orderId}`, { currentOwner: 999999 });
  check('Unknown order owner returns 404', unknownOwner.status === 404, unknownOwner);

  const invalidOrder = await post('/orders', {
    customer: 1001,
    currentOwner: orgId,
    status: 'CREATED',
    estimatedDeliveryTime: 'not-a-date',
  });
  check('Invalid delivery time returns 400', invalidOrder.status === 400, invalidOrder);

  const takenId = await post('/orders', {
    id: orderId,
    customer: 1,
    status: 'CREATED',
    estimatedDeliveryTime: '2027-01-15T10:30:00Z',
  });
  check('Order id that already exists returns 409', takenId.status === 409, takenId);

  const invalidId = await post('/orders', {
    id: 0,
    customer: 1,
    status: 'CREATED',
    estimatedDeliveryTime: '2027-01-15T10:30:00Z',
  });
  check('Invalid order id in the body returns 400', invalidId.status === 400, invalidId);

  // --- Tasks ---
  const tasks = await get('/tasks');
  check('List tasks', tasks.status === 200 && Array.isArray(tasks.body.data), tasks);

  const taskId = tasks.body.data[0].id;
  const task = await get(`/tasks/${taskId}`);
  check('Get task', task.status === 200 && task.body.data.action, task);

  const unknownTask = await get('/tasks/999999');
  check('Unknown task returns 404', unknownTask.status === 404, unknownTask);

  // Sends the action the task already has, so the seeded data stays the same
  const updatedTask = await patch(`/tasks/${taskId}`, { action: task.body.data.action });
  check('Update task', updatedTask.status === 200, updatedTask);

  const taskForUnknownOrder = await post('/tasks', { orderId: 999999, description: 'Test', action: 'TEST' });
  check('Task for unknown order returns 404', taskForUnknownOrder.status === 404, taskForUnknownOrder);

  const invalidTask = await post('/tasks', { orderId: orderId, description: '', action: 'TEST' });
  check('Empty task description returns 400', invalidTask.status === 400, invalidTask);

  // Only deletes a task that doesn't exist, so the seeded tasks stay
  const deleteUnknownTask = await del('/tasks/999999');
  check('Deleting an unknown task returns 404', deleteUnknownTask.status === 404, deleteUnknownTask);

  // --- Status changes ---
  const statusChanges = await get('/status-changes');
  check('List status changes', statusChanges.status === 200 && Array.isArray(statusChanges.body.data), statusChanges);

  const statusChangeId = statusChanges.body.data[0].id;
  const statusChange = await get(`/status-changes/${statusChangeId}`);
  check('Get status change', statusChange.status === 200 && statusChange.body.data.newStatus, statusChange);

  const unknownStatusChange = await get('/status-changes/999999');
  check('Unknown status change returns 404', unknownStatusChange.status === 404, unknownStatusChange);

  // Sends the status the change already has, so the seeded data stays the same
  const updatedStatusChange = await patch(`/status-changes/${statusChangeId}`, { newStatus: statusChange.body.data.newStatus });
  check('Update status change', updatedStatusChange.status === 200, updatedStatusChange);

  const unknownAuthor = await post('/status-changes', { orderId: orderId, author: 'No Such Organization', lastStatus: 'CREATED', newStatus: 'PICKING' });
  check('Status change by unknown author returns 404', unknownAuthor.status === 404, unknownAuthor);

  const missingAuthor = await post('/status-changes', { orderId: orderId, lastStatus: 'CREATED', newStatus: 'PICKING' });
  check('Status change without author returns 400', missingAuthor.status === 400, missingAuthor);

  const blankAuthor = await post('/status-changes', { orderId: orderId, author: '   ', lastStatus: 'CREATED', newStatus: 'PICKING' });
  check('Status change with blank author returns 400', blankAuthor.status === 400, blankAuthor);

  const numericAuthor = await post('/status-changes', { orderId: orderId, author: orgId, lastStatus: 'CREATED', newStatus: 'PICKING' });
  check('Status change with an id as author returns 400', numericAuthor.status === 400, numericAuthor);

  const invalidStatusChange = await post('/status-changes', { orderId: orderId, author: orgName, lastStatus: 'CREATED', newStatus: '' });
  check('Empty new status returns 400', invalidStatusChange.status === 400, invalidStatusChange);

  const negativeDelay = await post('/status-changes', { orderId: orderId, author: orgName, lastStatus: 'CREATED', newStatus: 'PICKING', delayDays: -1 });
  check('Negative delay returns 400', negativeDelay.status === 400, negativeDelay);

  const tooLongDelay = await post('/status-changes', { orderId: orderId, author: orgName, lastStatus: 'CREATED', newStatus: 'PICKING', delayDays: 366 });
  check('Delay of more than a year returns 400', tooLongDelay.status === 400, tooLongDelay);

  // --- Delays ---
  // On an order of the test itself. Its id is far above the webshop's, so it never takes the id of a real order
  const testOrderId = 1_000_000_000 + Date.now() % 1_000_000_000;
  const testOrder = await post('/orders', { id: testOrderId, customer: 1, status: 'CREATED', estimatedDeliveryTime: '2027-01-15T10:30:00.000Z' });
  check('Create an order', testOrder.status === 201 && testOrder.body.data.id === testOrderId, testOrder);

  const report = (change) => post('/status-changes', { orderId: testOrderId, lastStatus: 'CREATED', ...change });
  const expectedDelivery = async () => (await get(`/orders/${testOrderId}`)).body.data.estimatedDeliveryTime;
  const contactTasks = async () => (await get('/tasks')).body.data.filter((item) => item.orderId === testOrderId && item.action === 'CONTACT');
  // The order's delays in one line: 'DHL 1 road accident, Warehouse 2 null'
  const delays = async () => (await get('/delays')).body.data.filter((item) => item.orderId === testOrderId)
    .map(({ author, days, reason }) => `${author} ${days} ${reason}`).join(', ');

  const delayed = await report({ author: 'DHL', newStatus: 'road accident', delayDays: 1 });
  check('Status change with a delay', delayed.status === 201, delayed);
  check('Delay moves the delivery time', await expectedDelivery() === '2027-01-16T10:30:00.000Z', await expectedDelivery());
  const [delayTask] = await contactTasks();
  check('Delay creates a task, with the reason and the new date',
    delayTask?.description === `Shipping delay at DHL on order #${testOrderId} (road accident): 1 day later, now expected on 16 January 2027`, delayTask);

  await report({ author: 'Warehouse', newStatus: 'Delayed', delayDays: 2 });
  check('A second delay is added to the first', await expectedDelivery() === '2027-01-18T10:30:00.000Z', await expectedDelivery());
  check("'Delayed' is not shown as a reason",
    (await contactTasks())[1]?.description === `Warehouse delay on order #${testOrderId}: 2 days later, now expected on 18 January 2027`, await contactTasks());

  const resolved = await del(`/tasks/${delayTask.id}`);
  check('Resolve the first task', resolved.status === 200 && (await contactTasks()).length === 1, resolved);
  check('The delay stays after its task is resolved', await delays() === 'DHL 1 road accident, Warehouse 2 null', await delays());

  await report({ author: 'DHL', newStatus: 'delivered' });
  check('Delivered to PRINTZ is not the end: the task stays', (await contactTasks()).length === 1, await contactTasks());

  // --- Staff ---
  const staff = await get('/staff');
  check('List staff', staff.status === 200 && Array.isArray(staff.body.data), staff);
  check('Staff list hides passwords', staff.body.data.every((member) => !('password' in member)), staff);

  const staffId = staff.body.data[0].id;
  const member = await get(`/staff/${staffId}`);
  check('Get staff member', member.status === 200 && member.body.data.username && !('password' in member.body.data), member);

  const unknownMember = await get('/staff/999999');
  check('Unknown staff member returns 404', unknownMember.status === 404, unknownMember);

  // Sends the role the staff member already has, so the seeded data stays the same
  const updatedMember = await patch(`/staff/${staffId}`, { role: member.body.data.role });
  check('Update staff member', updatedMember.status === 200, updatedMember);

  const takenUsername = await post('/staff', { username: member.body.data.username, password: 'password123', role: 'viewer' });
  check('Taken username returns 409', takenUsername.status === 409, takenUsername);

  const shortPassword = await post('/staff', { username: 'new-user', password: 'short', role: 'viewer' });
  check('Short password returns 400', shortPassword.status === 400, shortPassword);

  // --- Purchase orders ---
  const purchaseOrders = await get('/purchase-orders');
  check('List purchase orders', purchaseOrders.status === 200 && Array.isArray(purchaseOrders.body.data), purchaseOrders);

  // Adds purchase orders; each is sent when Hong Kong is running, otherwise it stays "not sent"
  const purchaseOrder = await post('/purchase-orders', { sku: '02-L-W-01', quantity: 100 });
  check('Create purchase order', purchaseOrder.status === 201 && purchaseOrder.body.data.id
    && purchaseOrder.body.data.requestedDate && typeof purchaseOrder.body.data.sent === 'boolean', purchaseOrder);

  check('Purchase order without an order id has none', purchaseOrder.body.data.orderId === null, purchaseOrder);

  // The warehouse adds the id of the customer order that waits for the stock
  const forTestOrder = { sku: '02-L-W-01', quantity: 100, orderId: testOrderId };
  const forOrder = await post('/purchase-orders', { ...forTestOrder, shortfall: 60 });
  check('Create purchase order for a customer order', forOrder.status === 201 && forOrder.body.data.orderId === testOrderId, forOrder);
  const listed = await get('/purchase-orders');
  check('The list has the order id', listed.body.data?.find(({ id }) => id === forOrder.body.data.id)?.orderId === testOrderId, listed);

  // That order gets a task with what is short, until the warehouse can pick it (US-026)
  const restockTasks = async () => {
    const tasks = await get('/tasks');
    return tasks.body.data.filter((task) => task.action === 'RESTOCK' && task.description.includes(`PO-${forOrder.body.data.id} (`));
  };
  const restockTask = (await restockTasks())[0];
  check('The order that waits for stock gets a task', restockTask?.orderId === testOrderId && restockTask.action === 'RESTOCK'
    && restockTask.description.includes('60 × 02-L-W-01'), restockTask);

  const forUnknownOrder = await post('/purchase-orders', { sku: '02-L-W-01', quantity: 100, orderId: 999999 });
  check('A purchase order for an unknown order is still created', forUnknownOrder.status === 201, forUnknownOrder);

  const wrongShortfall = await post('/purchase-orders', { ...forTestOrder, shortfall: 0 });
  check('Purchase order with an invalid shortfall returns 400', wrongShortfall.status === 400, wrongShortfall);

  const wrongOrderId = await post('/purchase-orders', { sku: '02-L-W-01', quantity: 100, orderId: 0 });
  check('Purchase order with an invalid order id returns 400', wrongOrderId.status === 400, wrongOrderId);

  const resent = await post(`/purchase-orders/${purchaseOrder.body.data.id}/resend`);
  check('Resend purchase order', resent.status === (purchaseOrder.body.data.sent ? 409 : 200), resent);

  const invalidPurchaseOrder = await post('/purchase-orders', { sku: '', quantity: 0 });
  check('Invalid purchase order returns 400', invalidPurchaseOrder.status === 400, invalidPurchaseOrder);

  const unknownResend = await post('/purchase-orders/999999/resend');
  check('Resending an unknown purchase order returns 404', unknownResend.status === 404, unknownResend);

  // Hong Kong reports a status change of the purchase order we just made
  const changedAt = '2026-12-10T13:20:00+01:00';
  const expectedArrival = '2026-12-25T13:00:00+01:00';
  // The author must be spelled exactly as in the seed
  const purchaseOrderUpdate = { author: 'Hong Kong', status: 'Preparing', delayDays: 0, changedAt, expectedArrival };
  const purchaseOrderStatus = await post(`/purchase-orders/${purchaseOrder.body.data.id}/status`, purchaseOrderUpdate);
  const lastChange = purchaseOrderStatus.body.data?.statusChanges?.at(-1);
  check('Change purchase order status', purchaseOrderStatus.status === 200 && purchaseOrderStatus.body.data.status === 'Preparing'
    && purchaseOrderStatus.body.data.expectedArrival === expectedArrival
    && lastChange.author === 'Hong Kong' && lastChange.delayDays === 0, purchaseOrderStatus);

  const wrongAuthor = await post(`/purchase-orders/${purchaseOrder.body.data.id}/status`, { ...purchaseOrderUpdate, author: 'hong kong' });
  check('Author not spelled as in the seed returns 404', wrongAuthor.status === 404, wrongAuthor);

  const noAuthor = await post(`/purchase-orders/${purchaseOrder.body.data.id}/status`, { ...purchaseOrderUpdate, author: undefined });
  check('Purchase order status without author returns 400', noAuthor.status === 400, noAuthor);

  const wrongStatus = await post(`/purchase-orders/${purchaseOrder.body.data.id}/status`, { ...purchaseOrderUpdate, status: 'Shipped' });
  check('Unknown purchase order status returns 400', wrongStatus.status === 400, wrongStatus);

  const unknownPurchaseOrder = await post('/purchase-orders/999999/status', purchaseOrderUpdate);
  check('Status of an unknown purchase order returns 404', unknownPurchaseOrder.status === 404, unknownPurchaseOrder);

  // Hong Kong reports an exception on the same purchase order, with the expected arrival moved 5 days
  const newArrival = '2026-12-30T13:00:00+01:00';
  const exception = { type: 'Incident', description: 'Fire in the factory', delayDays: 5, reportedAt: changedAt, expectedArrival: newArrival };
  const withException = await post(`/purchase-orders/${purchaseOrder.body.data.id}/exceptions`, exception);
  check('Add a purchase order exception', withException.status === 201 && withException.body.data.exceptions.length === 1
    && withException.body.data.expectedArrival === newArrival, withException);

  // The list shows each purchase order with its exceptions too, for the Control Tower page (US-020)
  const listWithExceptions = await get('/purchase-orders');
  const listedOrder = listWithExceptions.body.data.find((po) => po.id === purchaseOrder.body.data.id);
  check('List purchase orders with their exceptions', listWithExceptions.status === 200
    && listedOrder?.exceptions.length === 1 && listedOrder.exceptions[0].type === 'Incident' && listedOrder.exceptions[0].reportedAt === changedAt, listWithExceptions);

  const wrongExceptionType = await post(`/purchase-orders/${purchaseOrder.body.data.id}/exceptions`, { ...exception, type: 'Flood' });
  check('Unknown exception type returns 400', wrongExceptionType.status === 400, wrongExceptionType);

  const unknownException = await post('/purchase-orders/999999/exceptions', exception);
  check('Exception on an unknown purchase order returns 404', unknownException.status === 404, unknownException);

  check('A purchase order that only refills the stock delays no order', await expectedDelivery() === '2027-01-18T10:30:00.000Z', await expectedDelivery());

  const tooLongException = await post(`/purchase-orders/${purchaseOrder.body.data.id}/exceptions`, { ...exception, delayDays: 366 });
  check('Exception with a delay of more than a year returns 400', tooLongException.status === 400, tooLongException);

  // DHL brings the other purchase order to the warehouse. It sends no expected arrival, so its delay is added to the one
  // the purchase order has, and its time is in UTC
  const statusPath = `/purchase-orders/${forOrder.body.data.id}/status`;
  await post(statusPath, { ...purchaseOrderUpdate, status: 'Ready for pickup' });
  const dhlUpdate = { author: 'DHL', status: 'In transit', delayDays: 0, changedAt: '2026-12-11T09:00:00.000Z' };
  const inTransit = await post(statusPath, dhlUpdate);
  check('DHL changes the status of a purchase order', inTransit.status === 200 && inTransit.body.data.status === 'In transit'
    && inTransit.body.data.expectedArrival === expectedArrival, inTransit);
  check('Its time is saved in CET', inTransit.body.data.statusChanges.at(-1).changedAt === '2026-12-11T10:00:00+01:00', inTransit);

  const inCustoms = await post(statusPath, { ...dhlUpdate, status: 'Stuck in customs', delayDays: 2 });
  check('A delay of DHL moves the expected arrival', inCustoms.status === 200
    && inCustoms.body.data.expectedArrival === '2026-12-27T13:00:00+01:00', inCustoms);

  // The order waits for this stock, so it is later too
  check('The order that waits for it is later too', await expectedDelivery() === '2027-01-20T10:30:00.000Z', await expectedDelivery());
  check('Its task names the purchase order', (await contactTasks()).at(-1).description
        === `Shipping delay at DHL on order #${testOrderId} (PO-${forOrder.body.data.id}, stuck in customs): 2 days later, now expected on 20 January 2027`, await contactTasks());

  // The order waits for a second product too. It leaves when the slowest one is in, so only what is longer than the
  // 2 days it already waits counts
  const second = await post('/purchase-orders', forTestOrder);
  const secondStatus = { ...purchaseOrderUpdate, delayDays: 2 };
  await post(`/purchase-orders/${second.body.data.id}/status`, secondStatus);
  check('A delay that is not longer changes nothing', await expectedDelivery() === '2027-01-20T10:30:00.000Z', await expectedDelivery());
  await post(`/purchase-orders/${second.body.data.id}/exceptions`, exception);
  check('A longer one adds the difference', await expectedDelivery() === '2027-01-25T10:30:00.000Z', await expectedDelivery());
  check('The delays have who reported them and why', (await delays()).endsWith(', DHL 2 stuck in customs, Hong Kong 5 Incident: Fire in the factory'), await delays());

  const backInHongKong = await post(statusPath, purchaseOrderUpdate);
  check('Hong Kong can not change a purchase order DHL has', backInHongKong.status === 409, backInHongKong);
  const lateException = await post(`/purchase-orders/${forOrder.body.data.id}/exceptions`, exception);
  check('Hong Kong can not report an exception on a purchase order DHL has', lateException.status === 409, lateException);

  await post(statusPath, { ...dhlUpdate, status: 'Delivered' });
  const received = await post(statusPath, { ...dhlUpdate, author: 'Warehouse', status: 'Received' });
  check('The warehouse receives a purchase order', received.status === 200 && received.body.data.status === 'Received', received);

  // The stock can go to an order that has waited longer, so the task stays until the warehouse picks this order
  check('The order keeps its task', (await restockTasks()).length === 1, await restockTasks());
  await report({ author: 'Warehouse', newStatus: 'Picking' });
  check('The task is gone once the order is picked', (await restockTasks()).length === 0, await restockTasks());

  await post(`/purchase-orders/${second.body.data.id}/status`, { ...secondStatus, delayDays: 9 });
  check('An order that got its stock is not delayed by a purchase order anymore', await expectedDelivery() === '2027-01-25T10:30:00.000Z', await expectedDelivery());

  await report({ author: 'DHL', newStatus: 'delivered', withCustomer: true });
  check('The tasks about the delays are gone once the customer has the order', (await contactTasks()).length === 0, await contactTasks());
  check('The delays stay', (await delays()).split(', ').length === 4, await delays());

  const afterReception = await post(statusPath, { ...dhlUpdate, status: 'In transit' });
  check('A received purchase order can not change anymore', afterReception.status === 409, afterReception);

  // --- Return request (FR28, #247) ---
  // The webshop reports it as a status change with a note; staff get one task to arrange the return
  const returnTasks = async () => (await get('/tasks')).body.data.filter((item) => item.orderId === testOrderId && item.action === 'RETURN');
  const tooLongNote = await report({ author: 'Webshop', lastStatus: 'received', newStatus: 'return requested', note: 'x'.repeat(501) });
  check('A note of more than 500 characters returns 400', tooLongNote.status === 400, tooLongNote);

  const returnNote = 'Damaged: the print is smudged (returns 1 of 1 × 02-L-W-00)';
  const returned = await report({ author: 'Webshop', lastStatus: 'received', newStatus: 'return requested', note: returnNote });
  check('Report a return request', returned.status === 201 && !('note' in returned.body.data), returned);
  check('The order is return requested', (await get(`/orders/${testOrderId}`)).body.data.status === 'return requested');
  const [returnTask] = await returnTasks();
  check('A return request gets a task with the reason and products',
    returnTask?.description === `The customer requested a return: ${returnNote}`, await returnTasks());

  await report({ author: 'Webshop', lastStatus: 'received', newStatus: 'return requested', note: returnNote });
  check('Sending it again makes no second task', (await returnTasks()).length === 1, await returnTasks());
  await del(`/tasks/${returnTask.id}`);

  // --- Stock tasks ---
  // The warehouse reports a product whose stock went to or below its threshold. A test product, so the seeded
  // products keep their own tasks; the purchase order made for it is the one its task names
  const stockTaskSku = `TEST-${Date.now()}`;
  const stockTasks = async () => (await get('/stock-tasks')).body.data.filter((item) => item.sku === stockTaskSku);
  const invalidStockTask = await post('/stock-tasks', { sku: stockTaskSku, quantity: -1, threshold: 10 });
  check('A stock task with a negative quantity returns 400', invalidStockTask.status === 400, invalidStockTask);

  const refill = await post('/purchase-orders', { sku: stockTaskSku, quantity: 10 });
  const stockTask = await post('/stock-tasks', { sku: stockTaskSku, quantity: 3, threshold: 10 });
  check('A product that went to or below its threshold gets a task',
    stockTask.status === 201 && stockTask.body.data.quantity === 3 && stockTask.body.data.threshold === 10, stockTask);
  check('The task names the purchase order that refills it', stockTask.body.data.purchaseOrderId === refill.body.data.id, stockTask);

  const sameProduct = await post('/stock-tasks', { sku: stockTaskSku, quantity: 2, threshold: 10 });
  check('A product has one open stock task at a time',
    sameProduct.status === 200 && sameProduct.body.data.id === stockTask.body.data.id && (await stockTasks()).length === 1, sameProduct);

  const resolvedStockTask = await del(`/stock-tasks/${stockTask.body.data.id}`);
  check('Resolve the stock task', resolvedStockTask.status === 200 && (await stockTasks()).length === 0, resolvedStockTask);
  const resolvedAgain = await del(`/stock-tasks/${stockTask.body.data.id}`);
  check('An unknown stock task returns 404', resolvedAgain.status === 404, resolvedAgain);

  console.log('Control tower service API checks passed.');
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});