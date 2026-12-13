import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandling.js';
import { sendData } from '../lib/apiResponse.js';
import { DelayService } from '../services/index.js';
import { paginationQuerySchema } from '../validation/schemas.js';

export const delaysRouter = Router();
const delayService = new DelayService();

// Delays are only added by the services' reports: POST /status-changes and the purchase order routes
delaysRouter.get('/', asyncHandler(async (req, res) => {
  const pagination = paginationQuerySchema.parse(req.query);
  sendData(req, res, await delayService.getAll(pagination), { pagination });
}));
