import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandling.js';
import { sendData } from '../lib/apiResponse.js';
import { OrderService } from '../services/index.js';
import {
  idSchema,
  paginationQuerySchema,
  createOrganizationInputSchema,
  updateOrganizationInputSchema,
} from '../validation/schemas.js';

export const organizationsRouter = Router();
const orderService = new OrderService();

organizationsRouter.get('/', asyncHandler(async (req, res) => {
  const pagination = paginationQuerySchema.parse(req.query);
  const organizations = await orderService.getAllOrganizations(pagination);
  sendData(req, res, organizations, { pagination });
}));

organizationsRouter.get('/:id', asyncHandler(async (req, res) => {
  const id = idSchema('Organization id').parse(req.params.id);
  sendData(req, res, await orderService.getOrganizationById(id));
}));

organizationsRouter.post('/', asyncHandler(async (req, res) => {
  const input = createOrganizationInputSchema.parse(req.body);
  sendData(req, res, await orderService.createOrganization(input), { status: 201 });
}));

organizationsRouter.patch('/:id', asyncHandler(async (req, res) => {
  const id = idSchema('Organization id').parse(req.params.id);
  const input = updateOrganizationInputSchema.parse(req.body);
  sendData(req, res, await orderService.updateOrganization(id, input));
}));
