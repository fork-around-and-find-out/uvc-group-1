import { Router } from 'express';
import { salesTrendService } from '../services/index.js';
import { asyncHandler } from '../middleware/errorHandling.js';
import { sendData } from '../lib/apiResponse.js';

export const reportsRouter = Router();

// GET /reports/sales-trends: per product the units sold in the last 4 weeks, 3 months and 12 months
reportsRouter.get('/sales-trends', asyncHandler(async (req, res) => {
  sendData(req, res, await salesTrendService.get());
}));
