import { Router } from 'express';
import { orderService } from '../services/index.js';
import { asyncHandler } from '../middleware/errorHandling.js';
import { sendData } from '../lib/apiResponse.js';
import { idSchema, paginationQuerySchema, orderFilterQuerySchema, createOrderInputSchema, updateOrderInputSchema, orderDelayInputSchema, orderExceptionInputSchema } from '../validation/schemas.js';

export const ordersRouter = Router();

// GET /orders
ordersRouter.get('/', asyncHandler(async (req, res) => {
  const pagination = paginationQuerySchema.parse(req.query);
  const filter = orderFilterQuerySchema.parse(req.query);
  const orders = await orderService.getAll(pagination, filter);
  sendData(req, res, orders, { pagination: pagination });
}));

// GET /orders/:id
ordersRouter.get('/:id', asyncHandler(async (req, res) => {
  const id = idSchema('Order id').parse(req.params.id);
  const order = await orderService.getById(id);
  sendData(req, res, order);
}));

// POST /orders
ordersRouter.post('/', asyncHandler(async (req, res) => {
  const input = createOrderInputSchema.parse(req.body);
  const order = await orderService.create(input);
  sendData(req, res, order, { status: 201 });
}));

// POST /orders/:id/status
ordersRouter.post('/:id/status', asyncHandler(async (req, res) => {
  const id = idSchema('Order id').parse(req.params.id);
  const input = updateOrderInputSchema.parse(req.body);
  const order = await orderService.changeStatus(id, input.statusId);
  sendData(req, res, order);
}));

// POST /orders/:id/delay
ordersRouter.post('/:id/delay', asyncHandler(async (req, res) => {
  const id = idSchema('Order id').parse(req.params.id);
  const input = orderDelayInputSchema.parse(req.body);
  const order = await orderService.reportDelay(id, input.days);
  sendData(req, res, order);
}));

// POST /orders/:id/exceptions
ordersRouter.post('/:id/exceptions', asyncHandler(async (req, res) => {
  const id = idSchema('Order id').parse(req.params.id);
  const input = orderExceptionInputSchema.parse(req.body);
  const exception = await orderService.reportException(id, input);
  sendData(req, res, exception, { status: 201 });
}));
