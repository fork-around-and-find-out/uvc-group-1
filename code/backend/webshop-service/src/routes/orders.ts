import { Router } from 'express';
import { orderService } from '../services/index.js';
import { asyncHandler } from '../middleware/errorHandling.js';
import { sendData } from '../lib/apiResponse.js';
import {
  createOrderInputSchema,
  idSchema,
  paginationQuerySchema,
  placeOrderInputSchema,
  returnOrderInputSchema,
  updateOrderWithDelayInputSchema,
} from '../validation/schemas.js';

export const ordersRouter = Router();

// GET /orders
ordersRouter.get('/', asyncHandler(async (req, res) => {
  const pagination = paginationQuerySchema.parse(req.query);
  const orders = await orderService.getAll(pagination);
  sendData(req, res, orders, { pagination });
}));

// GET /orders/:id
ordersRouter.get('/:id', asyncHandler(async (req, res) => {
  const id = idSchema('Order id').parse(req.params.id);
  const order = await orderService.getWithProductionOrders(id);
  sendData(req, res, order);
}));

// POST /orders
ordersRouter.post('/', asyncHandler(async (req, res) => {
  const input = createOrderInputSchema.parse(req.body);
  const order = await orderService.create(input);
  sendData(req, res, order, { status: 201 });
}));

// POST /orders/place
ordersRouter.post('/place', asyncHandler(async (req, res) => {
  const input = placeOrderInputSchema.parse(req.body);
  const order = await orderService.place(input);
  sendData(req, res, order, { status: 201 });
}));

// PATCH /orders/:id
ordersRouter.patch('/:id', asyncHandler(async (req, res) => {
  const id = idSchema('Order id').parse(req.params.id);
  const input = updateOrderWithDelayInputSchema.parse(req.body);
  const order = await orderService.update(id, input);
  sendData(req, res, order);
}));

// POST /orders/:id/confirm-receipt
ordersRouter.post('/:id/confirm-receipt', asyncHandler(async (req, res) => {
  const id = idSchema('Order id').parse(req.params.id);
  const order = await orderService.confirmReceipt(id);
  sendData(req, res, order);
}));

// POST /orders/:id/return
ordersRouter.post('/:id/return', asyncHandler(async (req, res) => {
  const id = idSchema('Order id').parse(req.params.id);
  const input = returnOrderInputSchema.parse(req.body);
  const order = await orderService.requestReturn(id, input);
  sendData(req, res, order, { status: 201 });
}));
