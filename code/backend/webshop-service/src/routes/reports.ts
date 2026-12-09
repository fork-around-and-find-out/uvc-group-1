import { Router } from 'express';
import { salesTrendService } from '../services/index.js';
import { asyncHandler } from '../middleware/errorHandling.js';
import { sendData } from '../lib/apiResponse.js';
import { salesTrendsQuerySchema } from '../validation/schemas.js';

export const reportsRouter = Router();

// GET /reports/sales-trends?period=4w|3m|12m
reportsRouter.get('/sales-trends', asyncHandler(async (req, res) => {
  const { period } = salesTrendsQuerySchema.parse(req.query);
  const trends = await salesTrendService.get(period);
  sendData(req, res, trends);
}));
