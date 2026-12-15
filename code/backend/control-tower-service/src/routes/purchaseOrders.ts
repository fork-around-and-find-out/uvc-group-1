import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandling.js';
import { sendData } from '../lib/apiResponse.js';
import { PurchaseOrderService } from '../services/index.js';
import {
  idSchema,
  paginationQuerySchema,
  createPurchaseOrderInputSchema,
  purchaseOrderStatusInputSchema,
  purchaseOrderExceptionInputSchema,
} from '../validation/schemas.js';

export const purchaseOrdersRouter = Router();
const purchaseOrderService = new PurchaseOrderService();

purchaseOrdersRouter.get('/', asyncHandler(async (req, res) => {
  const pagination = paginationQuerySchema.parse(req.query);
  sendData(req, res, await purchaseOrderService.getAll(pagination), { pagination });
}));

purchaseOrdersRouter.get('/:id', asyncHandler(async (req, res) => {
  const id = idSchema('Purchase order id').parse(req.params.id);
  sendData(req, res, await purchaseOrderService.getById(id));
}));

// Starts the Reorder stock flow
purchaseOrdersRouter.post('/', asyncHandler(async (req, res) => {
  const input = createPurchaseOrderInputSchema.parse(req.body);
  sendData(req, res, await purchaseOrderService.create(input), { status: 201 });
}));

purchaseOrdersRouter.post('/:id/resend', asyncHandler(async (req, res) => {
  const id = idSchema('Purchase order id').parse(req.params.id);
  sendData(req, res, await purchaseOrderService.resend(id));
}));

// Hong Kong, DHL or the warehouse reports a status change
purchaseOrdersRouter.post('/:id/status', asyncHandler(async (req, res) => {
  const id = idSchema('Purchase order id').parse(req.params.id);
  const input = purchaseOrderStatusInputSchema.parse(req.body);
  sendData(req, res, await purchaseOrderService.changeStatus(id, input));
}));

// Hong Kong reports an exception
purchaseOrdersRouter.post('/:id/exceptions', asyncHandler(async (req, res) => {
  const id = idSchema('Purchase order id').parse(req.params.id);
  const input = purchaseOrderExceptionInputSchema.parse(req.body);
  sendData(req, res, await purchaseOrderService.addException(id, input), { status: 201 });
}));
