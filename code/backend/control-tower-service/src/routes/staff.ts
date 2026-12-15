import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandling.js';
import { sendData } from '../lib/apiResponse.js';
import { StaffService } from '../services/index.js';
import {
  idSchema,
  paginationQuerySchema,
  createControlTowerStaffInputSchema,
  updateControlTowerStaffInputSchema,
} from '../validation/schemas.js';

export const staffRouter = Router();
const staffService = new StaffService();

staffRouter.get('/', asyncHandler(async (req, res) => {
  const pagination = paginationQuerySchema.parse(req.query);
  const staff = await staffService.getAll(pagination);
  sendData(req, res, staff, { pagination });
}));

staffRouter.get('/:id', asyncHandler(async (req, res) => {
  const id = idSchema('Staff id').parse(req.params.id);
  sendData(req, res, await staffService.getById(id));
}));

staffRouter.post('/', asyncHandler(async (req, res) => {
  const input = createControlTowerStaffInputSchema.parse(req.body);
  sendData(req, res, await staffService.create(input), { status: 201 });
}));

staffRouter.patch('/:id', asyncHandler(async (req, res) => {
  const id = idSchema('Staff id').parse(req.params.id);
  const input = updateControlTowerStaffInputSchema.parse(req.body);
  sendData(req, res, await staffService.update(id, input));
}));
