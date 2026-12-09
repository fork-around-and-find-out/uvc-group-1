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

  // US-017: every purchase order has its number, SKU, quantity, latest status, expected arrival and late flag
  const hasPurchaseOrderFields = (po) =>
    Number.isInteger(po.gfuOrderId) &&
    typeof po.sku === 'string' &&
    Number.isInteger(po.quantity) &&
    typeof po.status?.label === 'string' &&
    !Number.isNaN(Date.parse(po.expectedArrival)) &&
    typeof po.late === 'boolean';
  check('Orders have number, SKU, quantity, status, expected arrival and late flag',
    orders.body.data.length > 0 && orders.body.data.every(hasPurchaseOrderFields), orders);

  // The seed has 100002 past its date and not received, and 100003 past its date but received
  const byNumber = (gfuOrderId) => orders.body.data.find((po) => po.gfuOrderId === gfuOrderId);
  check('Order past its expected arrival and not received is late', byNumber(100002)?.late === true, byNumber(100002));
  check('Order past its expected arrival but received is not late', byNumber(100003)?.late === false, byNumber(100003));

  const order = await get('/orders/1');
  check('Get order 1', order.status === 200 && order.body.data.status && typeof order.body.data.late === 'boolean', order);

  const unknownOrder = await get('/orders/999999');
  check('Unknown order returns 404', unknownOrder.status === 404, unknownOrder);

  // Sends the status the order already has, so the seeded data stays the same
  const currentStatusId = order.body.data.statusId;
  const statusChange = await post('/orders/1/status', { statusId: currentStatusId });
  check('Change order status', statusChange.status === 200, statusChange);

  const invalidStatus = await post('/orders/1/status', { statusId: 0 });
  check('Invalid status id returns 400', invalidStatus.status === 400, invalidStatus);

  const statuses = await get('/statuses');
  check('List statuses', statuses.status === 200 && Array.isArray(statuses.body.data), statuses);

  const stock = await get('/stock');
  check('List stock', stock.status === 200 && Array.isArray(stock.body.data), stock);

  const item = await get('/stock/HK-ITEM-001');
  check('Get stock item by SKU', item.status === 200 && item.body.data.sku === 'HK-ITEM-001', item);

  console.log('Hong Kong service API checks passed.');
}

main().catch((error) => {
  console.error('API test failed:', error);
  process.exitCode = 1;
});
