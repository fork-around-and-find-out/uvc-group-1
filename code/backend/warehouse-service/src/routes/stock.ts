import { Router } from 'express';
import { stockService } from '../services/index.js';
import { asyncHandler } from '../middleware/errorHandling.js';
import { sendData } from '../lib/apiResponse.js';
import { paginationQuerySchema, stockThresholdInputSchema } from '../validation/schemas.js';

export const stockRouter = Router();

// GET /stock
stockRouter.get('/', asyncHandler(async (req, res) => {
  const pagination = paginationQuerySchema.parse(req.query);
  const stock = await stockService.getAll(pagination);
  sendData(req, res, stock, { pagination: pagination });
}));

// GET /stock/:sku
stockRouter.get('/:sku', asyncHandler(async (req, res) => {
  const item = await stockService.getBySku(req.params.sku);
  sendData(req, res, item);
}));

// PATCH /stock/:sku: only the re-order threshold can be changed here; the quantity follows the orders
stockRouter.patch('/:sku', asyncHandler(async (req, res) => {
  const input = stockThresholdInputSchema.parse(req.body);
  sendData(req, res, await stockService.setThreshold(req.params.sku, input));
}));