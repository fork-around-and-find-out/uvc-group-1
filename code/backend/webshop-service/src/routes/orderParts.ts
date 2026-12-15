import { Router } from 'express';
import { orderPartService } from '../services/index.js';
import { asyncHandler } from '../middleware/errorHandling.js';
import { sendData } from '../lib/apiResponse.js';
import { createOrderPartInputSchema, idSchema, updateOrderPartInputSchema } from '../validation/schemas.js';

export const orderPartsRouter = Router();

// GET /order-parts/:id
orderPartsRouter.get('/:id', asyncHandler(async (req, res) => {
  const id = idSchema('Order part id').parse(req.params.id);
  const part = await orderPartService.getById(id);
  sendData(req, res, part);
}));

// POST /order-parts
orderPartsRouter.post('/', asyncHandler(async (req, res) => {
  const input = createOrderPartInputSchema.parse(req.body);
  const part = await orderPartService.create(input);
  sendData(req, res, part, { status: 201 });
}));

// PATCH /order-parts/:id
orderPartsRouter.patch('/:id', asyncHandler(async (req, res) => {
  const id = idSchema('Order part id').parse(req.params.id);
  const input = updateOrderPartInputSchema.parse(req.body);
  const part = await orderPartService.update(id, input);
  sendData(req, res, part);
}));
