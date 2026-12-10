import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandling.js';
import { sendData } from '../lib/apiResponse.js';
import { PurchaseOrderUpdateService } from '../services/index.js';
import { paginationQuerySchema, createPurchaseOrderUpdateInputSchema } from '../validation/schema.js';

export const purchaseOrderUpdatesRouter = Router();
const purchaseOrderUpdateService = new PurchaseOrderUpdateService();

purchaseOrderUpdatesRouter.get('/', asyncHandler(async (req, res) => {
  const pagination = paginationQuerySchema.parse(req.query);
  sendData(req, res, await purchaseOrderUpdateService.getAll(pagination), { pagination });
}));

// Hong Kong sends every status change of a purchase order
purchaseOrderUpdatesRouter.post('/', asyncHandler(async (req, res) => {
  const input = createPurchaseOrderUpdateInputSchema.parse(req.body);
  sendData(req, res, await purchaseOrderUpdateService.create(input), { status: 201 });
}));
