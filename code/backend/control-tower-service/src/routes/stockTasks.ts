import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandling.js';
import { sendData } from '../lib/apiResponse.js';
import { StockTaskService } from '../services/index.js';
import { createStockTaskInputSchema, idSchema, paginationQuerySchema } from '../validation/schemas.js';

export const stockTasksRouter = Router();
const stockTaskService = new StockTaskService();

stockTasksRouter.get('/', asyncHandler(async (req, res) => {
  const pagination = paginationQuerySchema.parse(req.query);
  sendData(req, res, await stockTaskService.getAll(pagination), { pagination });
}));

// The warehouse reports a product whose stock went to or below its threshold: 201 with the new task, or 200 with the
// task the product already has
stockTasksRouter.post('/', asyncHandler(async (req, res) => {
  const input = createStockTaskInputSchema.parse(req.body);
  const { task, created } = await stockTaskService.create(input);
  sendData(req, res, task, { status: created ? 201 : 200 });
}));

stockTasksRouter.delete('/:id', asyncHandler(async (req, res) => {
  const id = idSchema('Stock task id').parse(req.params.id);
  sendData(req, res, await stockTaskService.delete(id));
}));