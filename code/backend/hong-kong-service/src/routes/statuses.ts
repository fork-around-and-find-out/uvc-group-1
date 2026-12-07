import { Router } from 'express';
import { orderService } from '../services/index.js';
import { asyncHandler } from '../middleware/errorHandling.js';
import { sendData } from '../lib/apiResponse.js';

export const statusesRouter = Router();

// GET /statuses
statusesRouter.get('/', asyncHandler(async (req, res) => {
  const statuses = await orderService.getStatuses();
  sendData(req, res, statuses);
}));
