const baseUrl = `http://localhost:${process.env.PORT || 4002}`;

// Sends a GET request and returns the status code and JSON body
async function get(path) {
  const response = await fetch(baseUrl + path);
  const body = await response.json();
  return { status: response.status, body: body };
}

// Sends a POST request with a JSON body and returns the status code and JSON body
async function post(path, data) {
  const response = await fetch(baseUrl + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const body = await response.json();
  return { status: response.status, body: body };
}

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

  const orders = await get('/orders');
  check('List orders', orders.status === 200 && Array.isArray(orders.body.data), orders);

  const gfuOrderId = orders.body.data[0].gfuOrderId;
  const filtered = await get('/orders?gfuOrderId=' + gfuOrderId);
  check('Filter on a GFU order', filtered.status === 200 && filtered.body.data.length === 1 && filtered.body.data[0].gfuOrderId === gfuOrderId, filtered);

  const badFilter = await get('/orders?gfuOrderId=abc');
  check('Invalid GFU order filter returns 400', badFilter.status === 400, badFilter);

  const order = await get('/orders/1');
  check('Get order 1', order.status === 200 && order.body.data.status, order);
  check('Order has an expected arrival', typeof order.body.data.expectedArrival === 'string', order);

  const unknownOrder = await get('/orders/999999');
  check('Unknown order returns 404', unknownOrder.status === 404, unknownOrder);

  // Sends the status the order already has, so the seeded data stays the same
  const currentStatusId = order.body.data.statusId;
  const statusChange = await post('/orders/1/status', { statusId: currentStatusId });
  check('Change order status', statusChange.status === 200, statusChange);

  const invalidStatus = await post('/orders/1/status', { statusId: 0 });
  check('Invalid status id returns 400', invalidStatus.status === 400, invalidStatus);

  const invalidDelay = await post('/orders/1/status', { statusId: currentStatusId, delayDays: 0 });
  check('Delay of 0 days returns 400', invalidDelay.status === 400, invalidDelay);

  const tooLongDelay = await post('/orders/1/status', { statusId: currentStatusId, delayDays: 366 });
  check('Delay of more than a year returns 400', tooLongDelay.status === 400, tooLongDelay);

  const tooLongException = await post('/orders/1/exceptions', { type: 'Incident', description: 'Test incident', delayDays: 366 });
  check('Exception with a delay of more than a year returns 400', tooLongException.status === 400, tooLongException);

  const unknownDelay = await post('/orders/999999/status', { statusId: currentStatusId, delayDays: 1 });
  check('Delay on an unknown order returns 404', unknownDelay.status === 404, unknownDelay);

  // 0 days, so the order's expected arrival stays the same
  const exception = await post('/orders/1/exceptions', { type: 'Incident', description: 'Test incident', delayDays: 0 });
  check('Report an exception', exception.status === 201 && exception.body.data.type === 'Incident' && exception.body.data.reportedAt, exception);

  const wrongType = await post('/orders/1/exceptions', { type: 'Flood', description: 'x', delayDays: 1 });
  check('Unknown exception type returns 400', wrongType.status === 400, wrongType);

  const noDescription = await post('/orders/1/exceptions', { type: 'Incident', description: ' ', delayDays: 1 });
  check('Exception without description returns 400', noDescription.status === 400, noDescription);

  const unknownException = await post('/orders/999999/exceptions', { type: 'Incident', description: 'x', delayDays: 1 });
  check('Exception on an unknown order returns 404', unknownException.status === 404, unknownException);

  const withoutDate = await post('/orders', { gfuOrderId: 999999, sku: '02-L-W-00', quantity: 1, statusId: 1 });
  check('Order without requested date returns 400', withoutDate.status === 400, withoutDate);

  const statuses = await get('/statuses');
  check('List statuses', statuses.status === 200 && Array.isArray(statuses.body.data), statuses);

  // Only these three statuses are allowed
  const labels = statuses.body.data.map((status) => status.label).join(', ');
  check('Statuses are Confirmed, Preparing and Ready for pickup', labels === 'Confirmed, Preparing, Ready for pickup', statuses);

  const stock = await get('/stock');
  check('List stock', stock.status === 200 && Array.isArray(stock.body.data), stock);

  const item = await get('/stock/02-L-W-00');
  check('Get stock item by SKU', item.status === 200 && item.body.data.sku === '02-L-W-00', item);

  console.log('Hong Kong service API checks passed.');
}

main().catch((error) => {
  console.error('API test failed:', error);
  process.exitCode = 1;
});
