import { Router } from 'express';
import { orderReportService } from '../services/index.js';
import { asyncHandler } from '../middleware/errorHandling.js';
import { sendData } from '../lib/apiResponse.js';
import {
  createOrderReportInputSchema,
  idSchema,
  paginationQuerySchema,
  updateOrderReportInputSchema,
} from '../validation/schemas.js';

export const orderReportsRouter = Router();

// A report has no id of its own: it is identified by its order part and defect together
const parseReportKey = (params: { orderPartId?: string; orderDefectId?: string }) => ({
  orderPartId: idSchema('Order part id').parse(params.orderPartId),
  orderDefectId: idSchema('Order defect id').parse(params.orderDefectId),
});

// GET /order-reports (B2B first)
orderReportsRouter.get('/', asyncHandler(async (req, res) => {
  const pagination = paginationQuerySchema.parse(req.query);
  const reports = await orderReportService.getAll(pagination);
  sendData(req, res, reports, { pagination });
}));

// GET /order-reports/:orderPartId/:orderDefectId
orderReportsRouter.get('/:orderPartId/:orderDefectId', asyncHandler(async (req, res) => {
  const { orderPartId, orderDefectId } = parseReportKey(req.params);
  const report = await orderReportService.getByKey(orderPartId, orderDefectId);
  sendData(req, res, report);
}));

// POST /order-reports
orderReportsRouter.post('/', asyncHandler(async (req, res) => {
  const input = createOrderReportInputSchema.parse(req.body);
  const report = await orderReportService.create(input);
  sendData(req, res, report, { status: 201 });
}));

// PATCH /order-reports/:orderPartId/:orderDefectId
orderReportsRouter.patch('/:orderPartId/:orderDefectId', asyncHandler(async (req, res) => {
  const { orderPartId, orderDefectId } = parseReportKey(req.params);
  const input = updateOrderReportInputSchema.parse(req.body);
  const report = await orderReportService.update(orderPartId, orderDefectId, input);
  sendData(req, res, report);
}));
