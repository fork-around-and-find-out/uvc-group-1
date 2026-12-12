import { Router } from 'express';
import { purchaseOrderService } from '../services/index.js';
import { asyncHandler } from '../middleware/errorHandling.js';
import { sendData } from '../lib/apiResponse.js';
import { idSchema } from '../validation/schemas.js';

export const purchaseOrdersRouter = Router();

// POST /purchase-orders/:id/receive
// The purchase orders themselves are in the Control Tower (GET /control-tower/purchase-orders)
purchaseOrdersRouter.post('/:id/receive', asyncHandler(async (req, res) => {
  const id = idSchema('Purchase order id').parse(req.params.id);
  const reception = await purchaseOrderService.confirmReception(id);
  sendData(req, res, reception);
}));