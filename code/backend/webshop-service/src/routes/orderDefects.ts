import { Router } from 'express';
import { orderDefectService } from '../services/index.js';
import { asyncHandler } from '../middleware/errorHandling.js';
import { requireStaff } from '../middleware/requireStaff.js';
import { sendData } from '../lib/apiResponse.js';
import { createOrderDefectInputSchema, idSchema, updateOrderDefectInputSchema } from '../validation/schemas.js';

export const orderDefectsRouter = Router();

// GET /order-defects
orderDefectsRouter.get('/', asyncHandler(async (req, res) => {
  const defects = await orderDefectService.getAll();
  sendData(req, res, defects);
}));

// GET /order-defects/:id
orderDefectsRouter.get('/:id', asyncHandler(async (req, res) => {
  const id = idSchema('Order defect id').parse(req.params.id);
  const defect = await orderDefectService.getById(id);
  sendData(req, res, defect);
}));

// POST /order-defects (staff only)
orderDefectsRouter.post('/', requireStaff, asyncHandler(async (req, res) => {
  const input = createOrderDefectInputSchema.parse(req.body);
  const defect = await orderDefectService.create(input);
  sendData(req, res, defect, { status: 201 });
}));

// PATCH /order-defects/:id (staff only)
orderDefectsRouter.patch('/:id', requireStaff, asyncHandler(async (req, res) => {
  const id = idSchema('Order defect id').parse(req.params.id);
  const input = updateOrderDefectInputSchema.parse(req.body);
  const defect = await orderDefectService.update(id, input);
  sendData(req, res, defect);
}));
