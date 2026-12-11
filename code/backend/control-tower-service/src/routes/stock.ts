import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandling.js';
import { sendData } from '../lib/apiResponse.js';
import { StockService } from '../services/index.js';
import { stockThresholdInputSchema } from '../validation/schemas.js';

export const stockRouter = Router();
const stockService = new StockService();

// GET /stock: every product's stock level with its re-order threshold, from the warehouse
stockRouter.get('/', asyncHandler(async (req, res) => {
  sendData(req, res, await stockService.getAll());
}));

// PATCH /stock/:sku: the CEO sets the re-order threshold of one product
stockRouter.patch('/:sku', asyncHandler(async (req, res) => {
  const input = stockThresholdInputSchema.parse(req.body);
  sendData(req, res, await stockService.setThreshold(req.params.sku, input));
}));
