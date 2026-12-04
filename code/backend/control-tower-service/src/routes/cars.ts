import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandling.js';

export const carsRouter = Router();

carsRouter.get('/', asyncHandler(async (_req, res) => {
  res.json({ data: [], meta: { count: 0 } });
}));
