import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandling.js';
import { sendData } from '../lib/apiResponse.js';
import { shipmentService } from '../services/index.js';

export const incomingShipmentsRouter = Router();

// Blank items on their way from the warehouse, each with its production order, latest DHL status and expected delivery date
incomingShipmentsRouter.get('/', asyncHandler(async (req, res) => {
  sendData(req, res, await shipmentService.getAllIncomingShipments());
}));
