import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandling.js';
import { sendData } from '../lib/apiResponse.js';
import { shipmentService } from '../services/index.js';
import { idSchema } from '../validation/schemas.js';

export const incomingShipmentsRouter = Router();

// Blank items on their way from the warehouse, each with its production order, latest DHL status and expected delivery date
incomingShipmentsRouter.get('/', asyncHandler(async (req, res) => {
  sendData(req, res, await shipmentService.getAllIncomingShipments());
}));

// PRINTZ confirms the blank items arrived (:id is the DHL order id, dhlOrderId in the list above)
incomingShipmentsRouter.post('/:id/reception', asyncHandler(async (req, res) => {
  const id = idSchema('Shipment id').parse(req.params.id);
  sendData(req, res, await shipmentService.confirmReception(id));
}));
