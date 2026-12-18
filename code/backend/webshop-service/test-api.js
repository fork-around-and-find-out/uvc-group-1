#!/usr/bin/env node

/**
 * WEBSHOP-SERVICE API SMOKE TEST
 *
 * Run: npm run test:api
 *
 * Starts its own webshop-service on a throwaway database with the sample data, next to fake Control Tower,
 * warehouse, PRINTZ and DHL services, and stops it again afterwards. So it needs no server running, and it never
 * leaves orders, production orders or taken stock behind in a running stack (e.g. the one for a demo).
 *
 * BASE_URL=http://localhost:4008 npm run test:api tests a server that is already running instead. That server keeps
 * every customer, product and order the test creates, and hands the paid orders to its warehouse and PRINTZ;
 * the tests that need the fake services are skipped. Every run registers its own customers and places its own
 * orders, so it can run again without reseeding. The test signs the staff's tokens itself, so set JWT_SECRET to that
 * server's secret when it isn't the one from .env.example.
 */

import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import jwt from 'jsonwebtoken';

const RUNNING_SERVER = process.env.BASE_URL;
let BASE = RUNNING_SERVER;

// The staff's tokens come from the auth-service; here the test signs them, with the secret the webshop-service checks
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-in-production';
const tokenFor = (role, { secret = JWT_SECRET, expiresIn = '1h' } = {}) =>
  jwt.sign({ sub: 1, email: `${role.toLowerCase()}@example.com`, role }, secret, { expiresIn });

async function request(method, path, { body, token } = {}) {
  // A string body is sent as-is, so a test can send malformed JSON
  const payload = typeof body === 'string' ? body : body && JSON.stringify(body);
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(payload ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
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

// The routes only the staff can use; everything a customer does goes without a token, through request()
const asStaff = (method, path, options) => request(method, path, { ...options, token: tokenFor('STAFF') });

// Every data and error response carries the same meta block (src/lib/apiResponse.ts)
const hasMeta = (res) => typeof res.data?.meta?.messageID === 'string' && res.data.meta.apiVersionNo === 1;
const isError = (code) => (res) => hasMeta(res) && res.data.error?.code === code;
const dataOf = (res) => res.data?.data;
const noPasswordHash = (customer) => Boolean(customer) && !('passwordHash' in customer);
const statusIs = (label) => (res) => dataOf(res)?.status?.label === label;

// Ids the seed sets (prisma/seed.ts)
const SEED = {
  // Only read from, never given orders: the test places its own customers' orders
  b2bCustomer: 1,
  status: { delivered: 1, inTransit: 2, processed: 3, received: 4, placed: 7, paymentDelayed: 8 },
  defect: { damaged: 1, notReceived: 2, incorrectQuantity: 3, return: 4 },
};
const CUSTOM_SKU = '02-L-W-00';
const PRE_MADE_SKU = '02-L-W-01';
const DELIVERY_ADDRESS = 'Jan Jansen, Dorpsstraat 1, 1234 AB Amsterdam, Netherlands';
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
const business = { ...consumer, username: `business-${RUN}`, email: `business-${RUN}@example.com`, type: 'B2B' };

// What the fake services were sent, and what they answer (only when the test started its own webshop-service).
// The webshop-service waits for its calls to them before it answers, so a test can check them straight after.
let fakes = null;
const newFakes = () => ({
  // The Control Tower's orders by id: { id, customer, status, estimatedDeliveryTime }
  controlTower: new Map(),
  // Its organizations (as its seed names them), status changes and delays
  organizations: ['Hong Kong', 'Warehouse', 'Webshop', 'DHL', 'PRINTZ'].map((name, index) => ({ id: index + 1, name })),
  statusChanges: [],
  // { id, orderId, author, days, reason, purchaseOrderId, reportedAt }
  delays: [],
  // The orders the warehouse got: { id, parts }
  warehouse: [],
  // PRINTZ's production orders: { id, gfuOrderId, sku, status }, starting with the ones PRINTZ's seed has for orders 1-3
  printz: [
    { id: 1, gfuOrderId: 1, sku: '02-L-W-00', status: { label: 'Received' } },
    { id: 2, gfuOrderId: 2, sku: '03-M-B-00', status: { label: 'Ready for Pickup' } },
    { id: 3, gfuOrderId: 3, sku: '06-M-W-00', status: { label: 'Received' } },
  ],
  // DHL's shipments, set by the tests: { id, gfuOrderId, route, orderStatus: { label }, pickupDate }
  dhl: [],
});

// Every route only the staff can use (src/middleware/requireStaff.ts). Order 1 and the ids are the seed's: were one of
// these to get through, it would be refused for its empty body or change nothing.
const STAFF_ROUTES = [
  ['POST', '/orders'],
  ['PATCH', '/orders/1'],
  ['POST', '/orders/1/status'],
  ['POST', '/products'],
  ['PATCH', `/products/${CUSTOM_SKU}`],
  ['POST', '/order-statuses'],
  ['PATCH', `/order-statuses/${SEED.status.processed}`],
  ['POST', '/order-defects'],
  ['PATCH', `/order-defects/${SEED.defect.damaged}`],
];
const changeOrderWith = (token) => request('POST', '/orders/999999/status', { token, body: { statusId: SEED.status.processed } });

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
    name: 'Register as a business', expect: 201,
    fn: () => request('POST', '/customers', { body: business }),
    check: (res) => dataOf(res)?.type === 'B2B',
    save: (res, ctx) => { ctx.business = dataOf(res); },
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

  // Only the staff can change orders and the catalog
  ...STAFF_ROUTES.flatMap(([method, path]) => [
    { name: `${method} ${path} without a token`, expect: 401, fn: () => request(method, path, { body: {} }), check: isError('UNAUTHORIZED') },
    { name: `${method} ${path} as a user who is not staff`, expect: 403, fn: () => request(method, path, { body: {}, token: tokenFor('USER') }), check: isError('FORBIDDEN') },
  ]),
  {
    name: 'A staff token signed with another secret', expect: 401,
    fn: () => changeOrderWith(tokenFor('STAFF', { secret: 'not-the-secret' })),
    check: isError('UNAUTHORIZED'),
  },
  {
    name: 'An unsigned staff token', expect: 401,
    fn: () => changeOrderWith(jwt.sign({ sub: 1, role: 'STAFF' }, null, { algorithm: 'none' })),
    check: isError('UNAUTHORIZED'),
  },
  {
    name: 'An expired staff token', expect: 401,
    fn: () => changeOrderWith(tokenFor('STAFF', { expiresIn: -60 })),
    check: isError('UNAUTHORIZED'),
  },
  { name: 'A staff token gets through (there is no such order)', expect: 404, fn: () => changeOrderWith(tokenFor('STAFF')), check: isError('NOT_FOUND') },
  { name: 'So does an admin token', expect: 404, fn: () => changeOrderWith(tokenFor('ADMIN')), check: isError('NOT_FOUND') },

  // Order statuses and defects
  {
    name: 'List order statuses in the order an order goes through them', expect: 200,
    fn: () => request('GET', '/order-statuses'),
    check: (res) => dataOf(res)?.slice(0, 8).map((status) => status.label).join(', ')
      === 'placed, payment delayed, processed, in transit, delivered, received, issue reported, return requested',
  },
  {
    name: 'A delayed payment adds 2 days', expect: 200,
    fn: () => request('GET', `/order-statuses/${SEED.status.paymentDelayed}`),
    check: (res) => dataOf(res)?.delay === 2,
  },
  {
    name: 'Get an order status', expect: 200,
    fn: () => request('GET', `/order-statuses/${SEED.status.processed}`),
    check: (res) => dataOf(res)?.label === 'processed',
  },
  {
    name: 'Create an order status without a label', expect: 400,
    fn: () => asStaff('POST', '/order-statuses', { body: { label: ' ', description: 'Test' } }),
    check: isError('VALIDATION_ERROR'),
  },
  {
    name: 'Create an order status that already exists', expect: 409,
    fn: () => asStaff('POST', '/order-statuses', { body: { label: 'Processed', description: 'Test' } }),
    check: isError('CONFLICT'),
  },
  {
    name: 'Rename one of the eight order flow statuses', expect: 409,
    fn: () => asStaff('PATCH', `/order-statuses/${SEED.status.delivered}`, { body: { label: 'Delivered to customer' } }),
    check: isError('CONFLICT'),
  },
  {
    name: 'Change the description of an order flow status', expect: 409,
    fn: () => asStaff('PATCH', `/order-statuses/${SEED.status.processed}`, { body: { description: 'Test' } }),
    check: isError('CONFLICT'),
  },
  {
    name: 'Create an order status with a negative delay', expect: 400,
    fn: () => asStaff('POST', '/order-statuses', { body: { label: `test-${RUN}`, description: 'Test', delay: -1 } }),
    check: isError('VALIDATION_ERROR'),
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
    fn: () => asStaff('POST', '/order-defects', { body: { label: 'damaged' } }),
    check: isError('CONFLICT'),
  },
  {
    name: 'Rename one of the four order flow defects', expect: 409,
    fn: () => asStaff('PATCH', `/order-defects/${SEED.defect.damaged}`, { body: { label: 'Broken' } }),
    check: isError('CONFLICT'),
  },
  {
    name: 'Rename the Return defect', expect: 409,
    fn: () => asStaff('PATCH', `/order-defects/${SEED.defect.return}`, { body: { label: 'Returned' } }),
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
    fn: () => asStaff('POST', '/products', { body: testProduct }),
    check: (res) => dataOf(res)?.sku === testProduct.sku && dataOf(res).customizable === false && typeof dataOf(res).delivery === 'object',
  },
  {
    name: 'Add a product whose SKU exists', expect: 409,
    fn: () => asStaff('POST', '/products', { body: { ...testProduct, sku: CUSTOM_SKU } }),
    check: isError('CONFLICT'),
  },
  {
    name: 'Add a product with a title over 50 characters (NFR9)', expect: 400,
    fn: () => asStaff('POST', '/products', { body: { ...testProduct, title: 'x'.repeat(51) } }),
    check: isError('VALIDATION_ERROR'),
  },
  {
    name: 'Add a product with a summary over 100 characters (NFR10)', expect: 400,
    fn: () => asStaff('POST', '/products', { body: { ...testProduct, summary: 'x'.repeat(101) } }),
    check: isError('VALIDATION_ERROR'),
  },
  {
    name: 'Update a product', expect: 200,
    fn: () => asStaff('PATCH', `/products/${testProduct.sku}`, { body: { priceCents: 150 } }),
    check: (res) => dataOf(res)?.priceCents === 150,
  },
  {
    name: 'Update an unknown product', expect: 404,
    fn: () => asStaff('PATCH', '/products/99-X-X-00', { body: { priceCents: 150 } }),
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
    name: "An order's page has its tracking from the Control Tower (null when it can't be reached)", expect: 200,
    fn: () => request('GET', '/orders/1'),
    check: (res) => {
      const tracking = dataOf(res)?.tracking;
      return tracking === null || (Array.isArray(tracking?.delays) && 'latest' in tracking);
    },
  },
  {
    name: 'Unknown order', expect: 404,
    fn: () => request('GET', '/orders/999999'),
    check: isError('NOT_FOUND'),
  },
  {
    name: 'Place an order', expect: 201,
    fn: (ctx) => asStaff('POST', '/orders', { body: { customerId: ctx.customer.id, statusId: SEED.status.processed, paymentMethod: 'wero', priceCents: 5000 } }),
    check: (res) => Date.parse(dataOf(res)?.estimatedDelivery) > Date.now() && dataOf(res).customerType === 'B2C',
    save: (res, ctx) => { ctx.order = dataOf(res); },
  },
  {
    name: 'Place an order for an unknown customer', expect: 404,
    fn: () => asStaff('POST', '/orders', { body: { customerId: 999999, statusId: SEED.status.processed, paymentMethod: 'wero', priceCents: 100 } }),
    check: isError('NOT_FOUND'),
  },
  {
    name: 'Place an order with an unknown payment method', expect: 400,
    fn: (ctx) => asStaff('POST', '/orders', { body: { customerId: ctx.customer.id, statusId: SEED.status.processed, paymentMethod: 'cash', priceCents: 100 } }),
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
  // The files of the sample orders' images (public/images), which PRINTZ links to; order 1 is the seed's
  {
    name: "Open the image of a sample order", expect: 200,
    fn: async () => {
      const path = dataOf(await request('GET', '/orders/1')).orderParts[0].image.path;
      const res = await fetch(`${BASE}/${path}`);
      return { status: res.status, data: res.headers.get('content-type') };
    },
    check: (res) => res.data === 'image/jpeg',
  },
  {
    name: 'An image file that does not exist', expect: 400,
    fn: () => request('GET', '/images/does-not-exist.jpg'),
    check: isError('VALIDATION_ERROR'),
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
    fn: (ctx) => asStaff('PATCH', `/orders/${ctx.order.id}`, { body: { estimatedDelivery: new Date(Date.parse(ctx.order.estimatedDelivery) + 7 * DAY_MS).toISOString() } }),
    check: isError('VALIDATION_ERROR'),
  },
  {
    name: 'Delay an order (emails the customer)', expect: 200,
    fn: (ctx) => {
      ctx.delayedTo = new Date(Date.parse(ctx.order.estimatedDelivery) + 7 * DAY_MS).toISOString();
      return asStaff('PATCH', `/orders/${ctx.order.id}`, { body: { estimatedDelivery: ctx.delayedTo, delayReason: 'Printer fault at PRINTZ' } });
    },
    check: (res, ctx) => dataOf(res)?.estimatedDelivery === ctx.delayedTo,
  },
  {
    name: 'The Control Tower gets the new expected delivery too', expect: 200, fakes: true,
    fn: (ctx) => request('GET', `/orders/${ctx.order.id}`),
    check: (res, ctx) => fakes.controlTower.get(ctx.order.id)?.estimatedDeliveryTime === ctx.delayedTo
      && dataOf(res)?.estimatedDelivery === ctx.delayedTo,
  },

  // Status changes by the webshop's staff; each one is also sent to the Control Tower
  {
    name: 'Place an order paid by bank transfer', expect: 201,
    fn: (ctx) => asStaff('POST', '/orders', { body: { customerId: ctx.customer.id, statusId: SEED.status.placed, paymentMethod: 'bank-transfer', priceCents: 2500 } }),
    check: statusIs('placed'),
    save: (res, ctx) => { ctx.unpaidOrder = dataOf(res); },
  },
  {
    name: 'Change the status without choosing one', expect: 400,
    fn: (ctx) => asStaff('POST', `/orders/${ctx.unpaidOrder.id}/status`, { body: {} }),
    check: isError('VALIDATION_ERROR'),
  },
  {
    name: 'Change to an unknown status', expect: 404,
    fn: (ctx) => asStaff('POST', `/orders/${ctx.unpaidOrder.id}/status`, { body: { statusId: 999999 } }),
    check: isError('NOT_FOUND'),
  },
  {
    name: 'Change the status of an unknown order', expect: 404,
    fn: () => asStaff('POST', '/orders/999999/status', { body: { statusId: SEED.status.processed } }),
    check: isError('NOT_FOUND'),
  },
  {
    name: 'Change to the status the order already has', expect: 409,
    fn: (ctx) => asStaff('POST', `/orders/${ctx.unpaidOrder.id}/status`, { body: { statusId: SEED.status.placed } }),
    check: isError('CONFLICT'),
  },
  {
    name: 'Ship an order that is still at the webshop', expect: 409,
    fn: (ctx) => asStaff('POST', `/orders/${ctx.unpaidOrder.id}/status`, { body: { statusId: SEED.status.inTransit } }),
    check: isError('CONFLICT'),
  },
  {
    name: 'Set a status only the customer sets', expect: 409,
    fn: (ctx) => asStaff('POST', `/orders/${ctx.unpaidOrder.id}/status`, { body: { statusId: SEED.status.received } }),
    check: isError('CONFLICT'),
  },
  {
    name: 'Delay the payment (the expected delivery moves 2 days)', expect: 200,
    fn: (ctx) => asStaff('POST', `/orders/${ctx.unpaidOrder.id}/status`, { body: { statusId: SEED.status.paymentDelayed } }),
    check: (res, ctx) => statusIs('payment delayed')(res)
      && Date.parse(dataOf(res).estimatedDelivery) - Date.parse(ctx.unpaidOrder.estimatedDelivery) === 2 * DAY_MS,
  },
  {
    name: 'The Control Tower moved its expected delivery 2 days too', expect: 200, fakes: true,
    fn: (ctx) => request('GET', `/orders/${ctx.unpaidOrder.id}`),
    check: (res, ctx) => {
      const atControlTower = fakes.controlTower.get(ctx.unpaidOrder.id);
      return Date.parse(atControlTower?.estimatedDeliveryTime) - Date.parse(ctx.unpaidOrder.estimatedDelivery) === 2 * DAY_MS
        && dataOf(res)?.estimatedDelivery === atControlTower.estimatedDeliveryTime;
    },
  },
  {
    name: 'A date the Control Tower moves without a new delay: the order follows it, without a second email about the payment', expect: 200, fakes: true,
    fn: async (ctx) => {
      const atControlTower = fakes.controlTower.get(ctx.unpaidOrder.id);
      ctx.movedTo = new Date(Date.parse(atControlTower.estimatedDeliveryTime) + DAY_MS).toISOString();
      atControlTower.estimatedDeliveryTime = ctx.movedTo;
      const page = await request('GET', `/orders/${ctx.unpaidOrder.id}`);
      ctx.emails = await delayEmails(ctx, ctx.unpaidOrder.id);
      return page;
    },
    check: (res, ctx) => dataOf(res)?.estimatedDelivery === ctx.movedTo && ctx.emails.length === 1,
  },
  {
    name: 'Move a delayed payment back to placed (its 2 days are added only once)', expect: 409,
    fn: (ctx) => asStaff('POST', `/orders/${ctx.unpaidOrder.id}/status`, { body: { statusId: SEED.status.placed } }),
    check: (res) => isError('CONFLICT')(res) && res.data.error.message.includes("can't go back"),
  },
  {
    name: 'Hand an order without products to the warehouse', expect: 409,
    fn: (ctx) => asStaff('POST', `/orders/${ctx.unpaidOrder.id}/status`, { body: { statusId: SEED.status.processed } }),
    check: (res) => isError('CONFLICT')(res) && res.data.error.message.includes('no products'),
  },
  {
    name: 'Add a product to the order paid by bank transfer', expect: 201,
    fn: (ctx) => request('POST', '/order-parts', { body: { orderId: ctx.unpaidOrder.id, sku: PRE_MADE_SKU, quantity: 1 } }),
  },
  {
    name: 'Hand the paid order to the warehouse', expect: 200,
    fn: (ctx) => asStaff('POST', `/orders/${ctx.unpaidOrder.id}/status`, { body: { statusId: SEED.status.processed } }),
    check: statusIs('processed'),
  },
  {
    name: 'The warehouse and PRINTZ got it, with its product', expect: 200, fakes: true,
    fn: (ctx) => request('GET', `/orders/${ctx.unpaidOrder.id}`),
    check: (res, ctx) => fakes.warehouse.find((order) => order.id === ctx.unpaidOrder.id)?.parts.map((part) => part.sku).join() === PRE_MADE_SKU
      && fakes.printz.filter((order) => order.gfuOrderId === ctx.unpaidOrder.id).map((order) => order.sku).join() === PRE_MADE_SKU,
  },
  {
    name: "Hong Kong's fire holds up the stock the order waits for (+3 days): its date moves, with the reason", expect: 200, fakes: true,
    fn: (ctx) => {
      // An hour ago, before this order was placed: for an older order with the same id, from before the webshop was seeded again
      fakes.delays.push({ id: 100, orderId: ctx.unpaidOrder.id, author: 'DHL', days: 5, reason: 'road accident', purchaseOrderId: null, reportedAt: new Date(Date.now() - 3600 * 1000).toISOString() });
      delayAtFakeControlTower({ orderId: ctx.unpaidOrder.id, author: 'Hong Kong', days: 3, reason: 'Incident: Fire in the factory', purchaseOrderId: 7 });
      ctx.restockDelayTo = fakes.controlTower.get(ctx.unpaidOrder.id).estimatedDeliveryTime;
      return request('GET', `/orders/${ctx.unpaidOrder.id}`);
    },
    check: (res, ctx) => dataOf(res)?.estimatedDelivery === ctx.restockDelayTo
      && delaysIn(dataOf(res)) === 'Webshop 2 payment delayed, Hong Kong 3 Incident: Fire in the factory'
      && dataOf(res).tracking.latest.organization === 'Webshop',
  },
  {
    name: 'My orders has the same date, and the delay once', expect: 200, fakes: true,
    fn: (ctx) => request('GET', `/customers/${ctx.customer.id}/orders`),
    check: (res, ctx) => {
      const order = dataOf(res)?.find(({ id }) => id === ctx.unpaidOrder.id);
      return order?.estimatedDelivery === ctx.restockDelayTo && delaysIn(order).endsWith(', Hong Kong 3 Incident: Fire in the factory');
    },
  },
  {
    name: 'The customer got one email about it, with the reason (FR21), next to the one about the payment', expect: 200, fakes: true,
    fn: async (ctx) => { ctx.emails = await delayEmails(ctx, ctx.unpaidOrder.id); return request('GET', '/health'); },
    check: (_res, ctx) => ctx.emails.length === 2
      && ctx.emails[1].includes('Reason: Our supplier in Hong Kong reported a delay of 3 days (Incident: Fire in the factory)\n'),
  },
  {
    name: 'Two delays at once (customs +1 day, the warehouse +2 days), read by three pages at the same moment', expect: 200, fakes: true,
    fn: async (ctx) => {
      delayAtFakeControlTower({ orderId: ctx.unpaidOrder.id, author: 'DHL', days: 1, reason: 'stuck in customs', purchaseOrderId: 7 });
      reportToFakeControlTower({ orderId: ctx.unpaidOrder.id, author: 'Warehouse', lastStatus: 'Received', newStatus: 'Delayed', delayDays: 2 });
      const [page] = await Promise.all([1, 2, 3].map(() => request('GET', `/orders/${ctx.unpaidOrder.id}`)));
      ctx.emails = await delayEmails(ctx, ctx.unpaidOrder.id);
      return page;
    },
    check: (res, ctx) => dataOf(res)?.estimatedDelivery === new Date(Date.parse(ctx.restockDelayTo) + 3 * DAY_MS).toISOString()
      && delaysIn(dataOf(res)).endsWith(', DHL 1 stuck in customs, Warehouse 2 null')
      && ctx.emails.length === 3
      && ctx.emails[2].includes('Reason: DHL reported a delay of 1 day (stuck in customs); Our warehouse reported a delay of 2 days\n'),
  },
  {
    name: 'Move an order back to the webshop once it went to the warehouse', expect: 409,
    fn: (ctx) => asStaff('POST', `/orders/${ctx.unpaidOrder.id}/status`, { body: { statusId: SEED.status.placed } }),
    check: isError('CONFLICT'),
  },
  // In transit and delivered come from DHL: the webshop reads them from DHL's shipment, nobody sets them by hand
  {
    name: 'Ship it by hand', expect: 409,
    fn: (ctx) => asStaff('POST', `/orders/${ctx.unpaidOrder.id}/status`, { body: { statusId: SEED.status.inTransit } }),
    check: (res) => isError('CONFLICT')(res) && res.data.error.message.includes('comes from DHL'),
  },
  {
    name: 'Deliver it by hand', expect: 409,
    fn: (ctx) => asStaff('POST', `/orders/${ctx.unpaidOrder.id}/status`, { body: { statusId: SEED.status.delivered } }),
    check: (res) => isError('CONFLICT')(res) && res.data.error.message.includes('comes from DHL'),
  },
  {
    name: 'Move it back through PATCH', expect: 409,
    fn: (ctx) => asStaff('PATCH', `/orders/${ctx.unpaidOrder.id}`, { body: { statusId: SEED.status.paymentDelayed } }),
    check: isError('CONFLICT'),
  },

  // Placing an order paid by card hands it over straight away: to the warehouse, and to PRINTZ as one production order
  {
    name: 'Place an order paid by card (a ready-made and a personalised mug)', expect: 201,
    fn: (ctx) => request('POST', '/orders/place', { body: {
      customerId: ctx.customer.id,
      paymentMethod: 'credit-card',
      deliveryAddress: DELIVERY_ADDRESS,
      parts: [
        { sku: PRE_MADE_SKU, quantity: 1 },
        { sku: CUSTOM_SKU, quantity: 2, customization: { color: 'white', size: 'L', text: 'Morning magic' } },
      ],
    } }),
    check: (res) => statusIs('processed')(res) && dataOf(res).deliveryAddress === DELIVERY_ADDRESS && dataOf(res).customerType === 'B2C',
    save: (res, ctx) => { ctx.paidOrder = dataOf(res); },
  },
  {
    name: 'Its page has the delivery address, which PRINTZ asks for when it books DHL', expect: 200,
    fn: (ctx) => request('GET', `/orders/${ctx.paidOrder.id}`),
    check: (res) => dataOf(res)?.deliveryAddress === DELIVERY_ADDRESS,
  },
  {
    name: 'Place an order without a delivery address', expect: 400,
    fn: (ctx) => request('POST', '/orders/place', { body: { customerId: ctx.customer.id, paymentMethod: 'wero', parts: [{ sku: PRE_MADE_SKU, quantity: 1 }] } }),
    check: isError('VALIDATION_ERROR'),
  },
  {
    name: 'PRINTZ has one production order for it, for the personalised mug (skipped when PRINTZ is not running)', expect: 200,
    fn: (ctx) => request('GET', `/orders/${ctx.paidOrder.id}`),
    check: (res, ctx) => {
      const productionOrders = dataOf(res)?.productionOrders;
      if (productionOrders === null) return true;
      return productionOrders?.length === 1
        && productionOrders[0].gfuOrderId === ctx.paidOrder.id
        && productionOrders[0].sku === CUSTOM_SKU;
    },
  },

  // The webshop reads the expected delivery from the Control Tower, and in transit and delivered from DHL
  {
    name: 'The order page shows the latest status at the Control Tower, with its time (US-042)', expect: 200, fakes: true,
    fn: (ctx) => request('GET', `/orders/${ctx.paidOrder.id}`),
    check: (res) => {
      const { latest, delays } = dataOf(res)?.tracking ?? {};
      return latest?.organization === 'Webshop' && latest.status === 'processed' && Date.parse(latest.changedAt) <= Date.now() && delays?.length === 0;
    },
  },
  {
    name: "DHL's road accident (+1 day): the order shows DHL's status, its delay and the Control Tower's new date", expect: 200, fakes: true,
    fn: (ctx) => {
      reportToFakeControlTower({ orderId: ctx.paidOrder.id, author: 'DHL', lastStatus: 'picked up', newStatus: 'road accident', delayDays: 1 });
      ctx.dhlDelayTo = fakes.controlTower.get(ctx.paidOrder.id).estimatedDeliveryTime;
      return request('GET', `/orders/${ctx.paidOrder.id}`);
    },
    check: (res, ctx) => dataOf(res)?.estimatedDelivery === ctx.dhlDelayTo
      && dataOf(res).tracking.latest.organization === 'DHL' && dataOf(res).tracking.latest.status === 'road accident'
      && delaysIn(dataOf(res)) === 'DHL 1 road accident',
  },
  {
    name: 'My orders shows the same date, status and delay (US-008)', expect: 200, fakes: true,
    fn: (ctx) => request('GET', `/customers/${ctx.customer.id}/orders`),
    check: (res, ctx) => {
      const order = dataOf(res)?.find(({ id }) => id === ctx.paidOrder.id);
      return order?.estimatedDelivery === ctx.dhlDelayTo && order.tracking.latest.status === 'road accident' && order.tracking.delays.length === 1;
    },
  },
  {
    name: "Hong Kong's status changes don't show as the order's status", expect: 200, fakes: true,
    fn: (ctx) => {
      reportToFakeControlTower({ orderId: ctx.paidOrder.id, author: 'Hong Kong', lastStatus: 'CREATED', newStatus: 'IN_PRODUCTION', delayDays: 4 });
      ctx.hongKongReportedTo = fakes.controlTower.get(ctx.paidOrder.id).estimatedDeliveryTime;
      return request('GET', `/orders/${ctx.paidOrder.id}`);
    },
    // The Control Tower moved its date, so the delay shows, but the latest status leaves Hong Kong out
    check: (res, ctx) => dataOf(res)?.estimatedDelivery === ctx.hongKongReportedTo
      && dataOf(res).tracking.latest.organization === 'DHL'
      && delaysIn(dataOf(res)) === 'DHL 1 road accident, Hong Kong 4 IN_PRODUCTION',
    save: (res, ctx) => { ctx.dhlDelayTo = ctx.hongKongReportedTo; },
  },
  {
    name: "An earlier date at the Control Tower doesn't undo a delay", expect: 200, fakes: true,
    fn: (ctx) => {
      fakes.controlTower.get(ctx.paidOrder.id).estimatedDeliveryTime = new Date(Date.parse(ctx.dhlDelayTo) - 5 * DAY_MS).toISOString();
      return request('GET', `/orders/${ctx.paidOrder.id}`);
    },
    check: (res, ctx) => dataOf(res)?.estimatedDelivery === ctx.dhlDelayTo,
  },
  {
    name: "DHL delivering the products to PRINTZ doesn't move the order", expect: 200, fakes: true,
    fn: (ctx) => {
      fakes.dhl.push({ id: 1, gfuOrderId: ctx.paidOrder.id, route: 'warehouse - PRINTZ', orderStatus: { label: 'Delivered' }, pickupDate: new Date().toISOString() });
      return request('GET', `/orders/${ctx.paidOrder.id}`);
    },
    check: statusIs('processed'),
  },
  {
    name: 'PRINTZ booked DHL, but the parcel is still there: not in transit yet', expect: 200, fakes: true,
    fn: (ctx) => {
      fakes.dhl.push({ id: 2, gfuOrderId: ctx.paidOrder.id, route: 'PRINTZ - customer', orderStatus: { label: 'Picked up' }, pickupDate: null });
      return request('GET', `/orders/${ctx.paidOrder.id}`);
    },
    check: statusIs('processed'),
  },
  {
    name: 'DHL has no staff to collect it: not in transit yet', expect: 200, fakes: true,
    fn: (ctx) => {
      fakes.dhl.find((shipment) => shipment.id === 2).orderStatus.label = 'Staff shortage';
      return request('GET', `/orders/${ctx.paidOrder.id}`);
    },
    check: statusIs('processed'),
  },
  {
    name: 'DHL left with it for the customer, and has an accident on the way: in transit', expect: 200, fakes: true,
    fn: (ctx) => {
      Object.assign(fakes.dhl.find((shipment) => shipment.id === 2), { orderStatus: { label: 'Road accident' }, pickupDate: new Date().toISOString() });
      return request('GET', `/orders/${ctx.paidOrder.id}`);
    },
    check: statusIs('in transit'),
  },
  {
    name: 'DHL delivers it: delivered, also in the staff list', expect: 200, fakes: true,
    fn: () => {
      fakes.dhl.find((shipment) => shipment.id === 2).orderStatus.label = 'Delivered';
      return request('GET', '/orders');
    },
    check: (res, ctx) => dataOf(res)?.find((order) => order.id === ctx.paidOrder.id)?.status.label === 'delivered',
  },

  // Confirm receipt (FR25) and returns (FR28)
  {
    name: 'Confirm receipt of an order that has not shipped', expect: 409,
    fn: (ctx) => request('POST', `/orders/${ctx.order.id}/confirm-receipt`),
    check: isError('CONFLICT'),
  },
  {
    name: 'Ship the order by hand through PATCH', expect: 409,
    fn: (ctx) => asStaff('PATCH', `/orders/${ctx.order.id}`, { body: { statusId: SEED.status.inTransit } }),
    check: isError('CONFLICT'),
  },
  // DHL's shipment can't be faked here, so the rest uses an order created straight at 'in transit'
  {
    name: 'Place an order that DHL is bringing', expect: 201,
    fn: (ctx) => asStaff('POST', '/orders', { body: { customerId: ctx.customer.id, statusId: SEED.status.inTransit, paymentMethod: 'wero', priceCents: 5200 } }),
    check: statusIs('in transit'),
    save: (res, ctx) => { ctx.order = dataOf(res); },
  },
  {
    name: 'Add a personalised product to it', expect: 201,
    fn: (ctx) => request('POST', '/order-parts', { body: { orderId: ctx.order.id, sku: CUSTOM_SKU, quantity: 2 } }),
    save: (res, ctx) => { ctx.part = dataOf(res); },
  },
  {
    name: 'Add a pre-made product to it', expect: 201,
    fn: (ctx) => request('POST', '/order-parts', { body: { orderId: ctx.order.id, sku: PRE_MADE_SKU, quantity: 2 } }),
    save: (res, ctx) => { ctx.preMadePart = dataOf(res); },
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
    name: 'The Control Tower is told that the customer has it, so it can close the tasks about its delays', expect: 200, fakes: true,
    fn: () => request('GET', '/health'),
    check: (_res, ctx) => {
      const changes = fakes.statusChanges.filter(({ orderId }) => orderId === ctx.order.id);
      return changes.at(-1).newStatus === 'received' && changes.at(-1).withCustomer === true
        && changes.slice(0, -1).every(({ withCustomer }) => withCustomer === undefined);
    },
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
    fn: (ctx) => asStaff('POST', '/orders', { body: { customerId: ctx.customer.id, statusId: SEED.status.inTransit, paymentMethod: 'credit-card', priceCents: 11000 } }),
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
    fn: (ctx) => asStaff('POST', '/orders', { body: { customerId: ctx.business.id, statusId: SEED.status.delivered, paymentMethod: 'bank-transfer', priceCents: 180000 } }),
    check: (res) => dataOf(res)?.customerType === 'B2B',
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
    name: 'The business becomes a consumer: its order stays B2B, and so does the report (US-007)', expect: 200,
    fn: async (ctx) => {
      await request('PATCH', `/customers/${ctx.business.id}`, { body: { type: 'B2C' } });
      const order = await request('GET', `/orders/${ctx.b2bOrder.id}`);
      ctx.b2bOrderType = dataOf(order)?.customerType;
      return request('GET', `/order-reports/${ctx.b2bPart.id}/${SEED.defect.notReceived}`);
    },
    check: (res, ctx) => ctx.b2bOrderType === 'B2B' && dataOf(res)?.priority === true,
  },
  {
    name: 'Unknown order report', expect: 404,
    fn: () => request('GET', `/order-reports/999999/${SEED.defect.damaged}`),
    check: isError('NOT_FOUND'),
  },
  // US-031: sales summary per product for the last 4 weeks, 3 months and 12 months
  {
    name: 'Sales trends give every product a total and average for the 3 periods', expect: 200,
    fn: () => request('GET', '/reports/sales-trends'),
    check: (res) => {
      const trends = dataOf(res);
      const isSummary = (s) => Number.isInteger(s?.total) && typeof s.average === 'number';
      return hasMeta(res) && trends?.products.length >= 12 &&
        trends.products.every((p) => isSummary(p.last4Weeks) && isSummary(p.last3Months) && isSummary(p.last12Months) &&
          p.last4Weeks.total <= p.last3Months.total && p.last3Months.total <= p.last12Months.total &&
          ['up', 'down', 'flat', 'too-few', 'none'].includes(p.trend)) &&
        // Most sold in the last 12 months first
        trends.products.every((p, i, all) => i === 0 || all[i - 1].last12Months.total >= p.last12Months.total);
    },
    save: (res, ctx) => { ctx.trendsBefore = dataOf(res).products.find((p) => p.sku === PRE_MADE_SKU); },
  },
  {
    name: 'A product that never sold has 0 in every period, and no trend', expect: 200,
    fn: () => request('GET', '/reports/sales-trends'),
    check: (res) => dataOf(res)?.products.some((p) => p.trend === 'none' &&
      [p.last4Weeks, p.last3Months, p.last12Months].every((s) => s.total === 0 && s.average === 0)),
  },
  {
    name: 'Place an order for the sales trends', expect: 201,
    fn: () => asStaff('POST', '/orders', { body: { customerId: SEED.b2bCustomer, statusId: SEED.status.processed, paymentMethod: 'wero', priceCents: 4800 } }),
    save: (res, ctx) => { ctx.trendOrder = dataOf(res); },
  },
  {
    name: 'Add 3 pre-made mugs to that order', expect: 201,
    fn: (ctx) => request('POST', '/order-parts', { body: { orderId: ctx.trendOrder.id, sku: PRE_MADE_SKU, quantity: 3 } }),
  },
  {
    name: 'The new order is counted automatically in all 3 periods', expect: 200,
    fn: () => request('GET', '/reports/sales-trends'),
    check: (res, ctx) => {
      const before = ctx.trendsBefore;
      const after = dataOf(res)?.products.find((p) => p.sku === PRE_MADE_SKU);
      return Boolean(before && after) &&
        after.last4Weeks.total === before.last4Weeks.total + 3 &&
        after.last3Months.total === before.last3Months.total + 3 &&
        after.last12Months.total === before.last12Months.total + 3 &&
        after.last4Weeks.average === Math.round((after.last4Weeks.total / 4) * 10) / 10;
    },
  },
];

// A delay as the Control Tower saves it (control-tower-service DelayService): it moves the order's expected delivery
function delayAtFakeControlTower({ orderId, author, days, reason, purchaseOrderId = null }) {
  const order = fakes.controlTower.get(orderId);
  order.estimatedDeliveryTime = new Date(Date.parse(order.estimatedDeliveryTime) + days * DAY_MS).toISOString();
  fakes.delays.push({ id: fakes.delays.length + 1, orderId, author, days, reason, purchaseOrderId, reportedAt: new Date().toISOString() });
}

// A status change as the Control Tower saves it (control-tower-service OrderService.createStatusChange): the order takes
// the new status, with its delay. The tests use it to play DHL or PRINTZ.
function reportToFakeControlTower({ orderId, author, lastStatus, newStatus, delayDays, withCustomer }) {
  const order = fakes.controlTower.get(orderId);
  const organization = fakes.organizations.find(({ name }) => name === author);
  if (!order || !organization) return false;
  fakes.statusChanges.push({ id: fakes.statusChanges.length + 1, orderId, author: organization.id, lastStatus, newStatus, withCustomer, changedAt: new Date().toISOString() });
  order.status = newStatus;
  if (delayDays) delayAtFakeControlTower({ orderId, author, days: delayDays, reason: newStatus === 'Delayed' ? null : newStatus });
  return true;
}

// An order's delays in one line: 'DHL 1 road accident, Warehouse 2 null'
const delaysIn = (order) => order.tracking.delays.map(({ organization, days, reason }) => `${organization} ${days} ${reason}`).join(', ');

// The delay emails the customer got about an order, oldest first: the webshop-service writes them to its log
async function delayEmails(ctx, orderId) {
  // The log can arrive just after the answer
  await new Promise((resolve) => setTimeout(resolve, 200));
  return ctx.log().split('[email]').filter((email) => email.includes(`Subject: Your GIFTS-4-U order #${orderId} is delayed`));
}

// The fake Control Tower, warehouse, PRINTZ and DHL, each under its own path: /control-tower/orders, /dhl/orders, ...
// They answer like the real services ({ data } or { error: { message } }), as far as the webshop-service uses them.
async function answerAsFake(req, res) {
  let body = '';
  for await (const chunk of req) body += chunk;
  const input = body ? JSON.parse(body) : {};
  const url = new URL(req.url, 'http://fake');
  const [, service, ...rest] = url.pathname.split('/');
  const path = `/${rest.join('/')}`;
  const send = (status, data) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(status < 400 ? { data } : { error: { message: data } }));
  };
  const orderId = Number(path.split('/')[2]);
  const route = `${req.method} ${path.replace(/\/\d+$/, '/:id')}`;

  if (service === 'control-tower') {
    const order = fakes.controlTower.get(orderId);
    if (route === 'POST /orders') {
      if (fakes.controlTower.has(input.id)) return send(409, 'Order already exists');
      fakes.controlTower.set(input.id, { id: input.id, customer: input.customer, status: input.status, estimatedDeliveryTime: input.estimatedDeliveryTime });
      return send(201, fakes.controlTower.get(input.id));
    }
    if (route === 'POST /status-changes') {
      return reportToFakeControlTower(input) ? send(201, input) : send(404, 'Order or organization not found');
    }
    if (route === 'GET /status-changes') return send(200, fakes.statusChanges);
    if (route === 'GET /organizations') return send(200, fakes.organizations);
    if (route === 'GET /delays') return send(200, fakes.delays);
    if (route === 'GET /orders') return send(200, [...fakes.controlTower.values()]);
    if (route === 'GET /orders/:id') return order ? send(200, order) : send(404, 'Order not found');
    if (route === 'PATCH /orders/:id') {
      if (!order) return send(404, 'Order not found');
      order.estimatedDeliveryTime = new Date(input.estimatedDeliveryTime).toISOString();
      return send(200, order);
    }
  }
  if (service === 'warehouse') {
    // No stock is known, so every estimate includes restocking
    if (req.method === 'GET' && path.startsWith('/stock/')) return send(404, 'Item not found');
    if (route === 'POST /orders') {
      if (!input.parts?.length) return send(400, 'An order needs at least one part');
      fakes.warehouse.push(input);
      return send(201, input);
    }
  }
  const gfuOrderId = url.searchParams.get('gfuOrderId');
  const forOrder = (list) => (gfuOrderId ? list.filter((item) => item.gfuOrderId === Number(gfuOrderId)) : list);
  if (service === 'printz') {
    if (route === 'POST /orders') {
      const productionOrder = { id: fakes.printz.length + 1, gfuOrderId: input.gfuOrderId, sku: input.sku, status: { label: 'Received' } };
      fakes.printz.push(productionOrder);
      return send(201, productionOrder);
    }
    if (route === 'GET /orders') return send(200, forOrder(fakes.printz));
  }
  if (service === 'dhl' && route === 'GET /orders') return send(200, forOrder(fakes.dhl));
  send(404, `The fake ${service} has no ${route}`);
}

// A port nothing listens on yet
async function freePort() {
  const probe = createServer();
  await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

// The webshop-service on a throwaway SQLite database, migrated and seeded, talking to the fake services
async function startOwnWebshop() {
  fakes = newFakes();
  const fakeServer = createServer((req, res) => answerAsFake(req, res).catch((err) => {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: { message: err.message } }));
  }));
  await new Promise((resolve) => fakeServer.listen(0, '127.0.0.1', resolve));
  const fakeUrl = `http://127.0.0.1:${fakeServer.address().port}`;
  const dir = mkdtempSync(join(tmpdir(), 'webshop-api-test-'));
  const port = await freePort();
  const env = {
    ...process.env,
    PORT: String(port),
    DATABASE_URL: `file:${join(dir, 'test.sqlite')}`,
    CONTROL_TOWER_SERVICE_URL: `${fakeUrl}/control-tower`,
    WAREHOUSE_SERVICE_URL: `${fakeUrl}/warehouse`,
    PRINTZ_SERVICE_URL: `${fakeUrl}/printz`,
    DHL_SERVICE_URL: `${fakeUrl}/dhl`,
    JWT_SECRET,
  };
  let output = '';
  const stop = async (server) => {
    if (server && server.exitCode === null) {
      server.kill();
      await new Promise((resolve) => { server.once('exit', resolve); setTimeout(resolve, 5000); });
    }
    await new Promise((resolve) => fakeServer.close(resolve));
    rmSync(dir, { recursive: true, force: true });
  };
  const fail = async (server, what) => {
    console.log(`\nCould not start the webshop-service for the test: ${what}\n${output}`);
    await stop(server);
    process.exit(1);
  };

  for (const args of [['prisma', 'migrate', 'deploy'], ['tsx', 'prisma/seed.ts']]) {
    const step = spawnSync('npx', args, { env, encoding: 'utf8', shell: process.platform === 'win32' });
    output += `${step.stdout ?? ''}${step.stderr ?? ''}`;
    if (step.status !== 0) await fail(null, `npx ${args.join(' ')} failed`);
  }
  // node itself, not npx, so stopping it stops the server
  const server = spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'], { env });
  server.stdout.on('data', (data) => { output += data; });
  server.stderr.on('data', (data) => { output += data; });

  const base = `http://127.0.0.1:${port}`;
  for (const startedAt = Date.now(); ;) {
    if (server.exitCode !== null) await fail(server, `it stopped (exit code ${server.exitCode})`);
    if (await fetch(`${base}/health`).then((res) => res.ok, () => false)) break;
    if (Date.now() - startedAt > 30000) await fail(server, 'it did not answer within 30 seconds');
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return { base, log: () => output, stop: () => stop(server) };
}

async function runTests() {
  console.log('\nWEBSHOP-SERVICE API SMOKE TEST\n');
  const own = RUNNING_SERVER ? null : await startOwnWebshop();
  if (own) BASE = own.base;
  console.log(own
    ? `Target: its own webshop-service at ${BASE}, on a throwaway database, with fake Control Tower, warehouse, PRINTZ and DHL\n`
    : `Target: ${BASE} (keeps everything the test creates; the tests that need the fake services are skipped)\n`);

  // log: what the webshop-service wrote so far
  const ctx = { log: () => own?.log() ?? '' };
  let failed = 0;
  let skipped = 0;
  for (const test of tests) {
    if (test.fakes && !fakes) {
      skipped++;
      console.log(`SKIP ${test.name} (needs the fake services)`);
      continue;
    }
    let result;
    try {
      result = await test.fn(ctx);
    } catch (error) {
      if (error.message === 'fetch failed') {
        console.log(`\nConnection error: ${error.cause?.code || error.message}`);
        console.log(`Make sure the server is running at ${BASE} (npm run dev)\n`);
        await own?.stop();
        process.exit(1);
      }
      // Usually an earlier test failed to create what this one needs
      failed++;
      console.log(`FAIL ${test.name} (${error.message})`);
      continue;
    }

    let ok = false;
    try {
      ok = result.status === test.expect && (test.check?.(result, ctx) ?? true);
    } catch (error) {
      console.log(`     check failed: ${error.message}`);
    }
    if (ok) test.save?.(result, ctx);
    else failed++;
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${test.name} (got ${result.status}, expected ${test.expect})`);
    if (!ok) console.log(`     ${JSON.stringify(result.data)}`);
  }

  const run = tests.length - skipped;
  console.log(`\n${run - failed}/${run} passed${skipped ? `, ${skipped} skipped` : ''}\n`);
  if (own) {
    if (failed) console.log(`The webshop-service's log:\n${own.log()}`);
    await own.stop();
  }
  process.exit(failed ? 1 : 0);
}

runTests();
