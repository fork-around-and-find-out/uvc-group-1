#!/usr/bin/env node

/**
 * WEBSHOP-SERVICE API SMOKE TEST
 *
 * Run the server first: npm run dev
 * Then run: npm run test:api
 *
 * Targets http://localhost:$PORT (default 4008), or BASE_URL if set.
 * Expects the sample data (npm run prisma:seed). Every run registers its own customer and
 * places its own orders, so it can run again without reseeding.
 */

import 'dotenv/config';

const BASE = process.env.BASE_URL || `http://localhost:${process.env.PORT || 4008}`;

async function request(method, path, { body } = {}) {
  // A string body is sent as-is, so a test can send malformed JSON
  const payload = typeof body === 'string' ? body : body && JSON.stringify(body);
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: payload ? { 'Content-Type': 'application/json' } : {},
    body: payload,
  });
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // Non-JSON responses (e.g. an HTML error page) show up as text in a FAIL line
    data = text;
  }
  return { status: res.status, data };
}

// Every data and error response carries the same meta block (src/lib/apiResponse.ts)
const hasMeta = (res) => typeof res.data?.meta?.messageID === 'string' && res.data.meta.apiVersionNo === 1;
const isError = (code) => (res) => hasMeta(res) && res.data.error?.code === code;
const dataOf = (res) => res.data?.data;
const noPasswordHash = (customer) => Boolean(customer) && !('passwordHash' in customer);
const statusIs = (label) => (res) => dataOf(res)?.status?.label === label;

// Ids the seed sets (prisma/seed.ts)
const SEED = {
  b2bCustomer: 1,
  status: { delivered: 1, inTransit: 2, processed: 3 },
  defect: { damaged: 1, notReceived: 2, incorrectQuantity: 3, return: 4 },
};
const CUSTOM_SKU = '02-L-W-00';
const PRE_MADE_SKU = '02-L-W-01';
const DAY_MS = 24 * 60 * 60 * 1000;

// Unique per run, so registering a customer and adding a product can be repeated
const RUN = Date.now().toString(36);
// The size part of a SKU only takes letters
const RUN_LETTERS = [...Date.now().toString(26)].map((c) => String.fromCharCode(65 + parseInt(c, 26))).join('');
const testProduct = {
  sku: `99-${RUN_LETTERS}-T-00`,
  title: 'Test product',
  summary: 'Added by the API smoke test.',
  priceCents: 100,
  imagePath: 'images/products/test.jpg',
  customizable: false,
};
const consumer = {
  username: `consumer-${RUN}`,
  password: 'supersecret1',
  email: `consumer-${RUN}@example.com`,
  phone: '+31612345678',
  type: 'B2C',
};

// Tests run in order. fn and check get ctx, where save stores what later tests need (ids of created records).
const tests = [
  {
    name: 'Health check', expect: 200,
    fn: () => request('GET', '/health'),
    check: (res) => res.data?.status === 'ok' && res.data.service === 'webshop-service',
  },
  {
    name: 'Malformed JSON body', expect: 400,
    fn: () => request('POST', '/health', { body: '{"username":' }),
    check: isError('VALIDATION_ERROR'),
  },
  {
    name: 'Unknown path', expect: 404,
    fn: () => request('GET', '/does-not-exist'),
    check: isError('NOT_FOUND'),
  },

  // Customers (FR22)
  {
    name: 'List customers', expect: 200,
    fn: () => request('GET', '/customers?limit=2'),
    check: (res) => hasMeta(res) && dataOf(res).length <= 2 && res.data.meta.limit === 2 && dataOf(res).every(noPasswordHash),
  },
  {
    name: 'Get a customer', expect: 200,
    fn: () => request('GET', `/customers/${SEED.b2bCustomer}`),
    check: (res) => dataOf(res)?.type === 'B2B' && noPasswordHash(dataOf(res)),
  },
  {
    name: 'Unknown customer', expect: 404,
    fn: () => request('GET', '/customers/999999'),
    check: isError('NOT_FOUND'),
  },
  {
    name: 'Invalid customer id', expect: 400,
    fn: () => request('GET', '/customers/abc'),
    check: isError('VALIDATION_ERROR'),
  },
  {
    name: 'Register as a consumer', expect: 201,
    fn: () => request('POST', '/customers', { body: consumer }),
    check: (res) => dataOf(res)?.type === 'B2C' && noPasswordHash(dataOf(res)),
    save: (res, ctx) => { ctx.customer = dataOf(res); },
  },
  {
    name: 'Register with a registered email', expect: 409,
    fn: () => request('POST', '/customers', { body: { ...consumer, username: `other-${RUN}` } }),
    check: isError('CONFLICT'),
  },
  {
    name: 'Register with an unknown customer type', expect: 400,
    fn: () => request('POST', '/customers', { body: { ...consumer, username: `b2x-${RUN}`, email: `b2x-${RUN}@example.com`, type: 'B2X' } }),
    check: isError('VALIDATION_ERROR'),
  },
  {
    name: 'Log in', expect: 200,
    fn: () => request('POST', '/customers/login', { body: { email: consumer.email, password: consumer.password } }),
    check: (res, ctx) => dataOf(res)?.id === ctx.customer.id && noPasswordHash(dataOf(res)),
  },
  {
    name: 'Log in with a wrong password', expect: 401,
    fn: () => request('POST', '/customers/login', { body: { email: consumer.email, password: 'wrong-password' } }),
    check: isError('UNAUTHORIZED'),
  },
  {
    name: 'Update a customer', expect: 200,
    fn: (ctx) => request('PATCH', `/customers/${ctx.customer.id}`, { body: { phone: '+31687654321' } }),
    check: (res) => dataOf(res)?.phone === '+31687654321',
  },
  {
    name: "List a customer's orders, newest first", expect: 200,
    fn: () => request('GET', `/customers/${SEED.b2bCustomer}/orders`),
    check: (res) => {
      const dates = dataOf(res)?.map((order) => Date.parse(order.createdAt));
      return Array.isArray(dates) && dates.every((date, i) => i === 0 || dates[i - 1] >= date);
    },
  },

  // Order statuses and defects
  {
    name: 'List order statuses', expect: 200,
    fn: () => request('GET', '/order-statuses'),
    check: (res) => dataOf(res)?.some((status) => status.label === 'processed'),
  },
  {
    name: 'Get an order status', expect: 200,
    fn: () => request('GET', `/order-statuses/${SEED.status.processed}`),
    check: (res) => dataOf(res)?.label === 'processed',
  },
  {
    name: 'Create an order status without a label', expect: 400,
    fn: () => request('POST', '/order-statuses', { body: { label: ' ', description: 'Test' } }),
    check: isError('VALIDATION_ERROR'),
  },
  {
    name: 'Create an order status that already exists', expect: 409,
    fn: () => request('POST', '/order-statuses', { body: { label: 'Processed', description: 'Test' } }),
    check: isError('CONFLICT'),
  },
  {
    name: 'Rename one of the six order flow statuses', expect: 409,
    fn: () => request('PATCH', `/order-statuses/${SEED.status.delivered}`, { body: { label: 'Delivered to customer' } }),
    check: isError('CONFLICT'),
  },
  {
    name: 'Change the description of an order flow status', expect: 409,
    fn: () => request('PATCH', `/order-statuses/${SEED.status.processed}`, { body: { description: 'Test' } }),
    check: isError('CONFLICT'),
  },
  {
    name: 'List order defects', expect: 200,
    fn: () => request('GET', '/order-defects'),
    check: (res) => dataOf(res)?.some((defect) => defect.label === 'Damaged'),
  },
  {
    name: 'Get an order defect', expect: 200,
    fn: () => request('GET', `/order-defects/${SEED.defect.damaged}`),
    check: (res) => dataOf(res)?.label === 'Damaged',
  },
  {
    name: 'Create an order defect that already exists', expect: 409,
    fn: () => request('POST', '/order-defects', { body: { label: 'damaged' } }),
    check: isError('CONFLICT'),
  },
  {
    name: 'Rename one of the four order flow defects', expect: 409,
    fn: () => request('PATCH', `/order-defects/${SEED.defect.damaged}`, { body: { label: 'Broken' } }),
    check: isError('CONFLICT'),
  },
  {
    name: 'Rename the Return defect', expect: 409,
    fn: () => request('PATCH', `/order-defects/${SEED.defect.return}`, { body: { label: 'Returned' } }),
    check: isError('CONFLICT'),
  },

  // Products (FR23, FR24, FR57, NFR9, NFR10)
  {
    name: 'List products', expect: 200,
    fn: () => request('GET', '/products'),
    check: (res) => dataOf(res)?.length > 0 && dataOf(res).every((product) =>
      product.title.length <= 50 && product.summary.length <= 100
      && typeof product.stock?.status === 'string'
      && Date.parse(product.delivery?.estimatedDelivery) > Date.now()),
  },
  {
    name: 'List pre-made products', expect: 200,
    fn: () => request('GET', '/products?type=pre-made'),
    check: (res) => dataOf(res)?.length > 0 && dataOf(res).every((product) => product.customizable === false),
  },
  {
    name: 'List products of an unknown type', expect: 400,
    fn: () => request('GET', '/products?type=used'),
    check: isError('VALIDATION_ERROR'),
  },
  {
    name: 'Get a product with the delivery time for 3', expect: 200,
    fn: () => request('GET', `/products/${CUSTOM_SKU.toLowerCase()}?quantity=3`),
    check: (res) => dataOf(res)?.sku === CUSTOM_SKU && dataOf(res).delivery.quantity === 3,
  },
  {
    name: 'Unknown product', expect: 404,
    fn: () => request('GET', '/products/99-X-X-00'),
    check: isError('NOT_FOUND'),
  },
  {
    name: 'Invalid SKU', expect: 400,
    fn: () => request('GET', '/products/mug'),
    check: isError('VALIDATION_ERROR'),
  },
  {
    name: 'Add a product', expect: 201,
    fn: () => request('POST', '/products', { body: testProduct }),
    check: (res) => dataOf(res)?.sku === testProduct.sku && dataOf(res).customizable === false && typeof dataOf(res).delivery === 'object',
  },
  {
    name: 'Add a product whose SKU exists', expect: 409,
    fn: () => request('POST', '/products', { body: { ...testProduct, sku: CUSTOM_SKU } }),
    check: isError('CONFLICT'),
  },
  {
    name: 'Add a product with a title over 50 characters (NFR9)', expect: 400,
    fn: () => request('POST', '/products', { body: { ...testProduct, title: 'x'.repeat(51) } }),
    check: isError('VALIDATION_ERROR'),
  },
  {
    name: 'Add a product with a summary over 100 characters (NFR10)', expect: 400,
    fn: () => request('POST', '/products', { body: { ...testProduct, summary: 'x'.repeat(101) } }),
    check: isError('VALIDATION_ERROR'),
  },
  {
    name: 'Update a product', expect: 200,
    fn: () => request('PATCH', `/products/${testProduct.sku}`, { body: { priceCents: 150 } }),
    check: (res) => dataOf(res)?.priceCents === 150,
  },
  {
    name: 'Update an unknown product', expect: 404,
    fn: () => request('PATCH', '/products/99-X-X-00', { body: { priceCents: 150 } }),
    check: isError('NOT_FOUND'),
  },

  // Orders with customized and pre-made parts (FR19, FR20, FR27, FR57)
  {
    name: 'List orders', expect: 200,
    fn: () => request('GET', '/orders?limit=2'),
    check: (res) => dataOf(res)?.length <= 2 && dataOf(res).every((order) => noPasswordHash(order.customer)),
  },
  {
    name: 'Get an order with its parts', expect: 200,
    fn: () => request('GET', '/orders/1'),
    check: (res) => noPasswordHash(dataOf(res)?.customer)
      && dataOf(res).orderParts[0]?.orderPartText !== undefined
      && typeof dataOf(res).orderParts[0].product?.title === 'string',
  },
  {
    name: 'An order shows its production orders at PRINTZ', expect: 200,
    fn: () => request('GET', '/orders/1'),
    check: (res) => {
      const order = res.data?.data;
      if (!order || !('productionOrders' in order)) return false;
      if (order.productionOrders === null) return true;
      return order.productionOrders.length > 0
        && order.productionOrders.every((p) => p.gfuOrderId === order.id && typeof p.sku === 'string' && p.status?.label);
    },
  },
  {
    name: 'Unknown order', expect: 404,
    fn: () => request('GET', '/orders/999999'),
    check: isError('NOT_FOUND'),
  },
  {
    name: 'Place an order', expect: 201,
    fn: (ctx) => request('POST', '/orders', { body: { customerId: ctx.customer.id, statusId: SEED.status.processed, paymentMethod: 'wero', priceCents: 5000 } }),
    check: (res) => Date.parse(dataOf(res)?.estimatedDelivery) > Date.now(),
    save: (res, ctx) => { ctx.order = dataOf(res); },
  },
  {
    name: 'Place an order for an unknown customer', expect: 404,
    fn: () => request('POST', '/orders', { body: { customerId: 999999, statusId: SEED.status.processed, paymentMethod: 'wero', priceCents: 100 } }),
    check: isError('NOT_FOUND'),
  },
  {
    name: 'Place an order with an unknown payment method', expect: 400,
    fn: (ctx) => request('POST', '/orders', { body: { customerId: ctx.customer.id, statusId: SEED.status.processed, paymentMethod: 'cash', priceCents: 100 } }),
    check: isError('VALIDATION_ERROR'),
  },
  {
    name: 'Add a customized product', expect: 201,
    fn: (ctx) => request('POST', '/order-parts', { body: { orderId: ctx.order.id, sku: CUSTOM_SKU, quantity: 1 } }),
    check: (res) => dataOf(res)?.sku === CUSTOM_SKU,
    save: (res, ctx) => { ctx.part = dataOf(res); },
  },
  {
    name: 'Add a pre-made product to the same order', expect: 201,
    fn: (ctx) => request('POST', '/order-parts', { body: { orderId: ctx.order.id, sku: PRE_MADE_SKU, quantity: 2 } }),
    check: (res) => dataOf(res)?.sku === PRE_MADE_SKU,
    save: (res, ctx) => { ctx.preMadePart = dataOf(res); },
  },
  {
    name: 'Add a product that is not in the catalog', expect: 404,
    fn: (ctx) => request('POST', '/order-parts', { body: { orderId: ctx.order.id, sku: '99-X-X-00', quantity: 1 } }),
    check: (res) => isError('NOT_FOUND')(res) && res.data.error.message === 'Product not found',
  },
  {
    name: 'Add a product to an unknown order', expect: 404,
    fn: () => request('POST', '/order-parts', { body: { orderId: 999999, sku: CUSTOM_SKU, quantity: 1 } }),
    check: isError('NOT_FOUND'),
  },
  {
    name: 'Add the text to print', expect: 201,
    fn: (ctx) => request('POST', '/order-part-texts', { body: { orderPartId: ctx.part.id, color: 'white', size: 'L', text: 'Happy birthday' } }),
    check: (res) => dataOf(res)?.text === 'Happy birthday',
    save: (res, ctx) => { ctx.text = dataOf(res); },
  },
  {
    name: 'Add a second text to the same product', expect: 409,
    fn: (ctx) => request('POST', '/order-part-texts', { body: { orderPartId: ctx.part.id, color: 'black', size: 'L', text: 'Again' } }),
    check: isError('CONFLICT'),
  },
  {
    name: 'Add a text to a pre-made product', expect: 400,
    fn: (ctx) => request('POST', '/order-part-texts', { body: { orderPartId: ctx.preMadePart.id, color: 'white', size: 'L', text: 'Nope' } }),
    check: isError('VALIDATION_ERROR'),
  },
  {
    name: 'Add the image to print', expect: 201,
    fn: (ctx) => request('POST', '/images', { body: { orderPartId: ctx.part.id, path: 'images/test-run.jpg' } }),
    check: (res) => dataOf(res)?.path === 'images/test-run.jpg',
    save: (res, ctx) => { ctx.image = dataOf(res); },
  },
  {
    name: 'Add an image to a pre-made product', expect: 400,
    fn: (ctx) => request('POST', '/images', { body: { orderPartId: ctx.preMadePart.id, path: 'images/nope.jpg' } }),
    check: isError('VALIDATION_ERROR'),
  },
  {
    name: 'Get an order part with its customization', expect: 200,
    fn: (ctx) => request('GET', `/order-parts/${ctx.part.id}`),
    check: (res) => dataOf(res)?.orderPartText?.text === 'Happy birthday' && dataOf(res).image?.path === 'images/test-run.jpg',
  },
  {
    name: 'Change the quantity of an order part', expect: 200,
    fn: (ctx) => request('PATCH', `/order-parts/${ctx.part.id}`, { body: { quantity: 2 } }),
    check: (res) => dataOf(res)?.quantity === 2,
  },
  {
    name: 'Get an order part text', expect: 200,
    fn: (ctx) => request('GET', `/order-part-texts/${ctx.text.id}`),
    check: (res, ctx) => dataOf(res)?.orderPartId === ctx.part.id,
  },
  {
    name: 'Update an order part text', expect: 200,
    fn: (ctx) => request('PATCH', `/order-part-texts/${ctx.text.id}`, { body: { text: 'Happy 30th birthday' } }),
    check: (res) => dataOf(res)?.text === 'Happy 30th birthday',
  },
  {
    name: 'Get an image', expect: 200,
    fn: (ctx) => request('GET', `/images/${ctx.image.id}`),
    check: (res, ctx) => dataOf(res)?.orderPartId === ctx.part.id,
  },
  {
    name: 'Update an image', expect: 200,
    fn: (ctx) => request('PATCH', `/images/${ctx.image.id}`, { body: { path: 'images/test-run-2.jpg' } }),
    check: (res) => dataOf(res)?.path === 'images/test-run-2.jpg',
  },
  {
    name: 'The order holds both products', expect: 200,
    fn: (ctx) => request('GET', `/orders/${ctx.order.id}`),
    check: (res) => dataOf(res)?.orderParts.length === 2 && Date.parse(dataOf(res).estimatedDelivery) > Date.now(),
    save: (res, ctx) => { ctx.order = dataOf(res); },
  },

  // Delays (FR21)
  {
    name: 'Delay an order without a reason', expect: 400,
    fn: (ctx) => request('PATCH', `/orders/${ctx.order.id}`, { body: { estimatedDelivery: new Date(Date.parse(ctx.order.estimatedDelivery) + 7 * DAY_MS).toISOString() } }),
    check: isError('VALIDATION_ERROR'),
  },
  {
    name: 'Delay an order (emails the customer)', expect: 200,
    fn: (ctx) => {
      ctx.delayedTo = new Date(Date.parse(ctx.order.estimatedDelivery) + 7 * DAY_MS).toISOString();
      return request('PATCH', `/orders/${ctx.order.id}`, { body: { estimatedDelivery: ctx.delayedTo, delayReason: 'Printer fault at PRINTZ' } });
    },
    check: (res, ctx) => dataOf(res)?.estimatedDelivery === ctx.delayedTo,
  },

  // Confirm receipt (FR25) and returns (FR28)
  {
    name: 'Confirm receipt of an order that has not shipped', expect: 409,
    fn: (ctx) => request('POST', `/orders/${ctx.order.id}/confirm-receipt`),
    check: isError('CONFLICT'),
  },
  {
    name: 'Ship the order', expect: 200,
    fn: (ctx) => request('PATCH', `/orders/${ctx.order.id}`, { body: { statusId: SEED.status.inTransit } }),
    check: statusIs('in transit'),
  },
  {
    name: 'Return an order that is still in transit', expect: 409,
    fn: (ctx) => request('POST', `/orders/${ctx.order.id}/return`, { body: { reason: 'Changed my mind' } }),
    check: isError('CONFLICT'),
  },
  {
    name: 'Confirm receipt', expect: 200,
    fn: (ctx) => request('POST', `/orders/${ctx.order.id}/confirm-receipt`),
    check: statusIs('received'),
  },
  {
    name: 'Confirm receipt twice', expect: 409,
    fn: (ctx) => request('POST', `/orders/${ctx.order.id}/confirm-receipt`),
    check: isError('CONFLICT'),
  },
  {
    name: 'Report a problem after confirming receipt', expect: 409,
    fn: (ctx) => request('POST', '/order-reports', { body: { orderPartId: ctx.part.id, orderDefectId: SEED.defect.damaged, additionalInfo: 'Cracked' } }),
    check: isError('CONFLICT'),
  },
  {
    name: 'Return more than was ordered', expect: 400,
    fn: (ctx) => request('POST', `/orders/${ctx.order.id}/return`, { body: { reason: 'Too many', parts: [{ orderPartId: ctx.preMadePart.id, quantity: 99 }] } }),
    check: isError('VALIDATION_ERROR'),
  },
  {
    name: 'Return a product from the order', expect: 201,
    fn: (ctx) => request('POST', `/orders/${ctx.order.id}/return`, { body: { reason: 'Wrong photo printed', parts: [{ orderPartId: ctx.part.id, quantity: 1 }] } }),
    check: (res, ctx) => statusIs('return requested')(res)
      && dataOf(res).orderParts.find((part) => part.id === ctx.part.id)?.orderReports.some((report) => report.orderDefect.label === 'Return'),
  },
  {
    name: 'Return the same order twice', expect: 409,
    fn: (ctx) => request('POST', `/orders/${ctx.order.id}/return`, { body: { reason: 'Again' } }),
    check: isError('CONFLICT'),
  },

  // Problem reports (FR26)
  {
    name: 'Place an order that is in transit', expect: 201,
    fn: (ctx) => request('POST', '/orders', { body: { customerId: ctx.customer.id, statusId: SEED.status.inTransit, paymentMethod: 'credit-card', priceCents: 11000 } }),
    save: (res, ctx) => { ctx.shippedOrder = dataOf(res); },
  },
  {
    name: 'Add a product to the shipped order', expect: 201,
    fn: (ctx) => request('POST', '/order-parts', { body: { orderId: ctx.shippedOrder.id, sku: '03-M-B-00', quantity: 5 } }),
    save: (res, ctx) => { ctx.shippedPart = dataOf(res); },
  },
  {
    name: 'Report not received before the expected delivery date', expect: 409,
    fn: (ctx) => request('POST', '/order-reports', { body: { orderPartId: ctx.shippedPart.id, orderDefectId: SEED.defect.notReceived } }),
    check: isError('CONFLICT'),
  },
  {
    name: 'Report damage without a description', expect: 400,
    fn: (ctx) => request('POST', '/order-reports', { body: { orderPartId: ctx.shippedPart.id, orderDefectId: SEED.defect.damaged } }),
    check: isError('VALIDATION_ERROR'),
  },
  {
    name: 'Report damage', expect: 201,
    fn: (ctx) => request('POST', '/order-reports', { body: { orderPartId: ctx.shippedPart.id, orderDefectId: SEED.defect.damaged, additionalInfo: '2 of 5 shirts arrived torn' } }),
    check: (res) => dataOf(res)?.priority === false && dataOf(res).orderDefect.label === 'Damaged',
  },
  {
    name: 'Report the same damage twice', expect: 409,
    fn: (ctx) => request('POST', '/order-reports', { body: { orderPartId: ctx.shippedPart.id, orderDefectId: SEED.defect.damaged, additionalInfo: 'Again' } }),
    check: isError('CONFLICT'),
  },
  {
    name: 'Report a wrong quantity on the same order', expect: 201,
    fn: (ctx) => request('POST', '/order-reports', { body: { orderPartId: ctx.shippedPart.id, orderDefectId: SEED.defect.incorrectQuantity, additionalInfo: 'Received 4 of 5' } }),
  },
  {
    name: 'The order shows the reported issue', expect: 200,
    fn: (ctx) => request('GET', `/orders/${ctx.shippedOrder.id}`),
    check: statusIs('issue reported'),
  },
  {
    name: 'Update an order report', expect: 200,
    fn: (ctx) => request('PATCH', `/order-reports/${ctx.shippedPart.id}/${SEED.defect.damaged}`, { body: { additionalInfo: '3 of 5 shirts arrived torn' } }),
    check: (res) => dataOf(res)?.additionalInfo === '3 of 5 shirts arrived torn',
  },
  {
    name: 'Place a delivered B2B order', expect: 201,
    fn: () => request('POST', '/orders', { body: { customerId: SEED.b2bCustomer, statusId: SEED.status.delivered, paymentMethod: 'bank-transfer', priceCents: 180000 } }),
    save: (res, ctx) => { ctx.b2bOrder = dataOf(res); },
  },
  {
    name: 'Add a product to the B2B order', expect: 201,
    fn: (ctx) => request('POST', '/order-parts', { body: { orderId: ctx.b2bOrder.id, sku: CUSTOM_SKU, quantity: 100 } }),
    save: (res, ctx) => { ctx.b2bPart = dataOf(res); },
  },
  {
    name: 'Report a delivered B2B order as not received (priority)', expect: 201,
    fn: (ctx) => request('POST', '/order-reports', { body: { orderPartId: ctx.b2bPart.id, orderDefectId: SEED.defect.notReceived, additionalInfo: 'Nothing at reception' } }),
    check: (res) => dataOf(res)?.priority === true,
  },
  {
    name: 'List order reports, B2B first', expect: 200,
    fn: () => request('GET', '/order-reports'),
    check: (res) => {
      const priorities = dataOf(res)?.map((report) => report.priority);
      if (!Array.isArray(priorities) || priorities[0] !== true) return false;
      // Once a B2C report appears, no B2B report may follow
      const firstB2c = priorities.indexOf(false);
      return firstB2c === -1 || !priorities.slice(firstB2c).includes(true);
    },
  },
  {
    name: 'Get an order report', expect: 200,
    fn: (ctx) => request('GET', `/order-reports/${ctx.b2bPart.id}/${SEED.defect.notReceived}`),
    check: (res, ctx) => dataOf(res)?.orderPart.order.id === ctx.b2bOrder.id,
  },
  {
    name: 'Unknown order report', expect: 404,
    fn: () => request('GET', `/order-reports/999999/${SEED.defect.damaged}`),
    check: isError('NOT_FOUND'),
  },
  // US-031: sales trends per product
  {
    name: 'Sales trends show the last 4 weeks by default, for every product', expect: 200,
    fn: () => request('GET', '/reports/sales-trends'),
    check: (res) => {
      const trends = dataOf(res);
      return hasMeta(res) && trends?.period === '4w' && trends.weeks.length === 4 &&
        trends.products.length >= 12 &&
        trends.products.every((p) => p.perWeek.length === trends.weeks.length && p.perMonth.length === trends.months.length);
    },
    save: (res, ctx) => { ctx.trendsBefore = dataOf(res).products.find((p) => p.sku === PRE_MADE_SKU); },
  },
  {
    name: 'Place an order for the sales trends', expect: 201,
    fn: () => request('POST', '/orders', { body: { customerId: SEED.b2bCustomer, statusId: SEED.status.processed, paymentMethod: 'wero', priceCents: 4800 } }),
    save: (res, ctx) => { ctx.trendOrder = dataOf(res); },
  },
  {
    name: 'Add 3 pre-made mugs to that order', expect: 201,
    fn: (ctx) => request('POST', '/order-parts', { body: { orderId: ctx.trendOrder.id, sku: PRE_MADE_SKU, quantity: 3 } }),
  },
  {
    name: 'The new order is counted automatically in this week and this month', expect: 200,
    fn: () => request('GET', '/reports/sales-trends?period=4w'),
    check: (res, ctx) => {
      const before = ctx.trendsBefore;
      const after = dataOf(res)?.products.find((p) => p.sku === PRE_MADE_SKU);
      return Boolean(before && after) &&
        after.totalUnits === before.totalUnits + 3 &&
        after.perWeek.at(-1) === before.perWeek.at(-1) + 3 &&
        after.perMonth.at(-1) === before.perMonth.at(-1) + 3;
    },
    save: (res, ctx) => { ctx.units4w = dataOf(res).products.find((p) => p.sku === PRE_MADE_SKU).totalUnits; },
  },
  {
    name: 'Sales trends for the last 3 months', expect: 200,
    fn: () => request('GET', '/reports/sales-trends?period=3m'),
    check: (res, ctx) => {
      const trends = dataOf(res);
      return trends?.period === '3m' && trends.months.length === 3 &&
        trends.products.find((p) => p.sku === PRE_MADE_SKU).totalUnits >= ctx.units4w;
    },
    save: (res, ctx) => { ctx.units3m = dataOf(res).products.find((p) => p.sku === PRE_MADE_SKU).totalUnits; },
  },
  {
    name: 'Sales trends for the last 12 months', expect: 200,
    fn: () => request('GET', '/reports/sales-trends?period=12m'),
    check: (res, ctx) => {
      const trends = dataOf(res);
      return trends?.period === '12m' && trends.months.length === 12 &&
        trends.products.find((p) => p.sku === PRE_MADE_SKU).totalUnits >= ctx.units3m;
    },
  },
  {
    name: 'Sales trends for an unknown period', expect: 400,
    fn: () => request('GET', '/reports/sales-trends?period=1y'),
    check: isError('VALIDATION_ERROR'),
  },
];

async function runTests() {
  console.log('\nWEBSHOP-SERVICE API SMOKE TEST\n');
  console.log(`Target: ${BASE}\n`);

  const ctx = {};
  let failed = 0;
  for (const test of tests) {
    let result;
    try {
      result = await test.fn(ctx);
    } catch (error) {
      if (error.message === 'fetch failed') {
        console.log(`\nConnection error: ${error.cause?.code || error.message}`);
        console.log(`Make sure the server is running at ${BASE} (npm run dev)\n`);
        process.exit(1);
      }
      // Usually an earlier test failed to create what this one needs
      failed++;
      console.log(`FAIL ${test.name} (${error.message})`);
      continue;
    }

    const ok = result.status === test.expect && (test.check?.(result, ctx) ?? true);
    if (ok) test.save?.(result, ctx);
    else failed++;
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${test.name} (got ${result.status}, expected ${test.expect})`);
    if (!ok) console.log(`     ${JSON.stringify(result.data)}`);
  }

  console.log(`\n${tests.length - failed}/${tests.length} passed\n`);
  process.exit(failed ? 1 : 0);
}

runTests();
