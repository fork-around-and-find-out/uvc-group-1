import { Router } from 'express';
import { orderStatusService } from '../services/index.js';
import { asyncHandler } from '../middleware/errorHandling.js';
import { requireStaff } from '../middleware/requireStaff.js';
import { sendData } from '../lib/apiResponse.js';
import { createOrderStatusInputSchema, idSchema, updateOrderStatusInputSchema } from '../validation/schemas.js';

export const orderStatusesRouter = Router();

// GET /order-statuses
orderStatusesRouter.get('/', asyncHandler(async (req, res) => {
  const statuses = await orderStatusService.getAll();
  sendData(req, res, statuses);
}));

// GET /order-statuses/:id
orderStatusesRouter.get('/:id', asyncHandler(async (req, res) => {
  const id = idSchema('Order status id').parse(req.params.id);
  const status = await orderStatusService.getById(id);
  sendData(req, res, status);
}));

// POST /order-statuses (staff only)
orderStatusesRouter.post('/', requireStaff, asyncHandler(async (req, res) => {
  const input = createOrderStatusInputSchema.parse(req.body);
  const status = await orderStatusService.create(input);
  sendData(req, res, status, { status: 201 });
}));

// PATCH /order-statuses/:id (staff only)
orderStatusesRouter.patch('/:id', requireStaff, asyncHandler(async (req, res) => {
  const id = idSchema('Order status id').parse(req.params.id);
  const input = updateOrderStatusInputSchema.parse(req.body);
  const status = await orderStatusService.update(id, input);
  sendData(req, res, status);
}));
