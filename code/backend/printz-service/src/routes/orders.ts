import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandling.js';
import { sendData } from '../lib/apiResponse.js';
import { OrderService } from '../services/index.js';
import {
  idSchema,
  paginationQuerySchema,
  orderFilterQuerySchema,
  createOrderInputSchema,
  changeOrderStatusInputSchema,
  updateOrderInputSchema,
} from '../validation/schemas.js';

export const ordersRouter = Router();
const orderService = new OrderService();

ordersRouter.get('/', asyncHandler(async (req, res) => {
  const pagination = paginationQuerySchema.parse(req.query);
  const filter = orderFilterQuerySchema.parse(req.query);
  const orders = await orderService.getAllOrders(pagination, filter);
  sendData(req, res, orders, { pagination });
}));

ordersRouter.get('/:id', asyncHandler(async (req, res) => {
  const id = idSchema('Order id').parse(req.params.id);
  sendData(req, res, await orderService.getOrderById(id));
}));

ordersRouter.post('/', asyncHandler(async (req, res) => {
  const input = createOrderInputSchema.parse(req.body);
  sendData(req, res, await orderService.createOrder(input), { status: 201 });
}));

// Only the fragile tag can be changed here; DHL sets it when it delivers the order
ordersRouter.patch('/:id', asyncHandler(async (req, res) => {
  const id = idSchema('Order id').parse(req.params.id);
  sendData(req, res, await orderService.updateOrder(id, updateOrderInputSchema.parse(req.body)));
}));

ordersRouter.post('/:id/status', asyncHandler(async (req, res) => {
  const id = idSchema('Order id').parse(req.params.id);
  const { statusId } = changeOrderStatusInputSchema.parse(req.body);
  sendData(req, res, await orderService.changeOrderStatus(id, statusId));
}));

// The status history of one order, with each change's time in CET
ordersRouter.get('/:id/status-changes', asyncHandler(async (req, res) => {
  const id = idSchema('Order id').parse(req.params.id);
  sendData(req, res, await orderService.getStatusChanges(id));
}));
