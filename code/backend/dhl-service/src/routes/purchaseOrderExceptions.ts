import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandling.js';
import { sendData } from '../lib/apiResponse.js';
import { PurchaseOrderExceptionService } from '../services/index.js';
import { paginationQuerySchema, createPurchaseOrderExceptionInputSchema } from '../validation/schema.js';

export const purchaseOrderExceptionsRouter = Router();
const purchaseOrderExceptionService = new PurchaseOrderExceptionService();

purchaseOrderExceptionsRouter.get('/', asyncHandler(async (req, res) => {
  const pagination = paginationQuerySchema.parse(req.query);
  sendData(req, res, await purchaseOrderExceptionService.getAll(pagination), { pagination });
}));

// Hong Kong sends every exception on a purchase order
purchaseOrderExceptionsRouter.post('/', asyncHandler(async (req, res) => {
  const input = createPurchaseOrderExceptionInputSchema.parse(req.body);
  sendData(req, res, await purchaseOrderExceptionService.create(input), { status: 201 });
}));
