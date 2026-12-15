import { Router } from 'express';
import { orderPartTextService } from '../services/index.js';
import { asyncHandler } from '../middleware/errorHandling.js';
import { sendData } from '../lib/apiResponse.js';
import { createOrderPartTextInputSchema, idSchema, updateOrderPartTextInputSchema } from '../validation/schemas.js';

export const orderPartTextsRouter = Router();

// GET /order-part-texts/:id
orderPartTextsRouter.get('/:id', asyncHandler(async (req, res) => {
  const id = idSchema('Order part text id').parse(req.params.id);
  const text = await orderPartTextService.getById(id);
  sendData(req, res, text);
}));

// POST /order-part-texts
orderPartTextsRouter.post('/', asyncHandler(async (req, res) => {
  const input = createOrderPartTextInputSchema.parse(req.body);
  const text = await orderPartTextService.create(input);
  sendData(req, res, text, { status: 201 });
}));

// PATCH /order-part-texts/:id
orderPartTextsRouter.patch('/:id', asyncHandler(async (req, res) => {
  const id = idSchema('Order part text id').parse(req.params.id);
  const input = updateOrderPartTextInputSchema.parse(req.body);
  const text = await orderPartTextService.update(id, input);
  sendData(req, res, text);
}));
