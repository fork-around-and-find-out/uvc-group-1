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
  reportDelayInputSchema,
} from '../validation/schema.js';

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

ordersRouter.post('/:id/status', asyncHandler(async (req, res) => {
  const id = idSchema('Order id').parse(req.params.id);
  const { statusId } = changeOrderStatusInputSchema.parse(req.body);
  sendData(req, res, await orderService.changeOrderStatus(id, statusId));
}));

// The receiver confirms the order arrived: its status becomes 'delivered' and deliveredAt is set
ordersRouter.post('/:id/delivery', asyncHandler(async (req, res) => {
  const id = idSchema('Order id').parse(req.params.id);
  sendData(req, res, await orderService.confirmDelivery(id));
}));

// DHL reports a delay: the expected delivery date moves back by delayDays
ordersRouter.post('/:id/delay', asyncHandler(async (req, res) => {
  const id = idSchema('Order id').parse(req.params.id);
  const input = reportDelayInputSchema.parse(req.body);
  sendData(req, res, await orderService.reportDelay(id, input));
}));
