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
 * The one exception are new purchase orders with their status changes and exception, which aren't part of the seed.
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

  const expectedDelivery = new Date(order.body.data.estimatedDeliveryTime);
  expectedDelivery.setDate(expectedDelivery.getDate() + 2);
  const delayed = await post('/status-changes', {
    orderId: orderId,
    author: orgName,
    lastStatus: order.body.data.status,
    newStatus: order.body.data.status,
    delayDays: 2,
  });
  check('Status change with a delay', delayed.status === 201, delayed);

  const delayedOrder = await get(`/orders/${orderId}`);
  check('Delay moves the delivery time', delayedOrder.body.data.estimatedDeliveryTime === expectedDelivery.toISOString(), delayedOrder);

  const tasksAfterDelay = await get('/tasks');
  const delayTask = tasksAfterDelay.body.data.find((item) => item.orderId === orderId && item.action === 'CONTACT');
  check('Delay creates a task', delayTask !== undefined, tasksAfterDelay);

  // Deletes the task the delay made, so the seeded data stays the same
  const deletedDelayTask = await del(`/tasks/${delayTask.id}`);
  check('Delete the delay task', deletedDelayTask.status === 200, deletedDelayTask);

  // Sends the original delivery time back, so the seeded data stays the same
  const restoredOrder = await patch(`/orders/${orderId}`, { estimatedDeliveryTime: order.body.data.estimatedDeliveryTime });
  check('Restore delivery time', restoredOrder.status === 200, restoredOrder);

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
  const forOrder = await post('/purchase-orders', { sku: '02-L-W-01', quantity: 100, orderId, shortfall: 60 });
  check('Create purchase order for a customer order', forOrder.status === 201 && forOrder.body.data.orderId === orderId, forOrder);
  const listed = await get('/purchase-orders');
  check('The list has the order id', listed.body.data?.find(({ id }) => id === forOrder.body.data.id)?.orderId === orderId, listed);

  // That order gets a task with what is short, until the warehouse can pick it (US-026)
  const restockTasks = async () => {
    const tasks = await get('/tasks');
    return tasks.body.data.filter((task) => task.description.includes(`PO-${forOrder.body.data.id} (`));
  };
  const restockTask = (await restockTasks())[0];
  check('The order that waits for stock gets a task', restockTask?.orderId === orderId && restockTask.action === 'RESTOCK'
    && restockTask.description.includes('60 × 02-L-W-01'), restockTask);

  const forUnknownOrder = await post('/purchase-orders', { sku: '02-L-W-01', quantity: 100, orderId: 999999 });
  check('A purchase order for an unknown order is still created', forUnknownOrder.status === 201, forUnknownOrder);

  const wrongShortfall = await post('/purchase-orders', { sku: '02-L-W-01', quantity: 100, orderId, shortfall: 0 });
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

  const backInHongKong = await post(statusPath, purchaseOrderUpdate);
  check('Hong Kong can not change a purchase order DHL has', backInHongKong.status === 409, backInHongKong);
  const lateException = await post(`/purchase-orders/${forOrder.body.data.id}/exceptions`, exception);
  check('Hong Kong can not report an exception on a purchase order DHL has', lateException.status === 409, lateException);

  await post(statusPath, { ...dhlUpdate, status: 'Delivered' });
  const received = await post(statusPath, { ...dhlUpdate, author: 'Warehouse', status: 'Received' });
  check('The warehouse receives a purchase order', received.status === 200 && received.body.data.status === 'Received', received);

  // The stock can go to an order that has waited longer, so the task stays until the warehouse picks this order
  check('The order keeps its task', (await restockTasks()).length === 1, await restockTasks());
  await post('/status-changes', { orderId, author: 'Warehouse', lastStatus: order.body.data.status, newStatus: 'Picking' });
  check('The task is gone once the order is picked', (await restockTasks()).length === 0, await restockTasks());
  // Puts the status of the order back, so the seeded data stays the same
  const restoredStatus = await post('/status-changes', { orderId, author: orgName, lastStatus: 'Picking', newStatus: order.body.data.status });
  check('Restore the status', restoredStatus.status === 201, restoredStatus);

  const afterReception = await post(statusPath, { ...dhlUpdate, status: 'In transit' });
  check('A received purchase order can not change anymore', afterReception.status === 409, afterReception);

  console.log('Control tower service API checks passed.');
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});