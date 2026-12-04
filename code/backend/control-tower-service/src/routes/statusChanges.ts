import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandling.js';
import { sendData } from '../lib/apiResponse.js';
import { OrderService } from '../services/index.js';
import {
  idSchema,
  paginationQuerySchema,
  createStatusChangeInputSchema,
  updateStatusChangeInputSchema,
} from '../validation/schemas.js';

export const statusChangesRouter = Router();
const orderService = new OrderService();

statusChangesRouter.get('/', asyncHandler(async (req, res) => {
  const pagination = paginationQuerySchema.parse(req.query);
  const statusChanges = await orderService.getAllStatusChanges(pagination);
  sendData(req, res, statusChanges, { pagination });
}));

statusChangesRouter.get('/:id', asyncHandler(async (req, res) => {
  const id = idSchema('Status change id').parse(req.params.id);
  sendData(req, res, await orderService.getStatusChangeById(id));
}));

statusChangesRouter.post('/', asyncHandler(async (req, res) => {
  const input = createStatusChangeInputSchema.parse(req.body);
  sendData(req, res, await orderService.createStatusChange(input), { status: 201 });
}));

statusChangesRouter.patch('/:id', asyncHandler(async (req, res) => {
  const id = idSchema('Status change id').parse(req.params.id);
  const input = updateStatusChangeInputSchema.parse(req.body);
  sendData(req, res, await orderService.updateStatusChange(id, input));
}));
