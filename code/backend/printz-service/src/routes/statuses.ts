import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandling.js';
import { sendData } from '../lib/apiResponse.js';
import { OrderService } from '../services/index.js';

export const statusesRouter = Router();
const orderService = new OrderService();

statusesRouter.get('/', asyncHandler(async (req, res) => {
  sendData(req, res, await orderService.getAllStatuses());
}));
