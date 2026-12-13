import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert';
import { orderService } from '../src/services/OrderService.js';

// Fakes the order Hong Kong has, with the given status
function fakeOrder(label: string) {
  mock.method(orderService, 'getById', async () => ({ id: 5, delayDays: 0, status: { label } }));
}

afterEach(() => mock.restoreAll());

test('refuses a status change once the order is ready for pickup', async () => {
  fakeOrder('Ready for pickup');
  await assert.rejects(orderService.changeStatus(5, 2), { status: 409 });
});

test('refuses an exception once the order is ready for pickup', async () => {
  fakeOrder('Ready for pickup');
  await assert.rejects(
    orderService.reportException(5, { type: 'Incident', description: 'Fire in the factory', delayDays: 2 }),
    { status: 409 },
  );
});

test('still lets Hong Kong change an order that is being prepared', () => {
  assert.doesNotThrow(() => orderService.checkNotWithDhl({ status: { label: 'Preparing' } }));
});
