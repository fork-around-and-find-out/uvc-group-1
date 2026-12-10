import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandling.js';
import { sendData } from '../lib/apiResponse.js';
import { TaskService } from '../services/index.js';
import {
  idSchema,
  paginationQuerySchema,
  createTaskInputSchema,
  updateTaskInputSchema,
} from '../validation/schemas.js';

export const tasksRouter = Router();
const taskService = new TaskService();

tasksRouter.get('/', asyncHandler(async (req, res) => {
  const pagination = paginationQuerySchema.parse(req.query);
  const tasks = await taskService.getAll(pagination);
  sendData(req, res, tasks, { pagination });
}));

tasksRouter.get('/:id', asyncHandler(async (req, res) => {
  const id = idSchema('Task id').parse(req.params.id);
  sendData(req, res, await taskService.getById(id));
}));

tasksRouter.post('/', asyncHandler(async (req, res) => {
  const input = createTaskInputSchema.parse(req.body);
  sendData(req, res, await taskService.create(input), { status: 201 });
}));

tasksRouter.patch('/:id', asyncHandler(async (req, res) => {
  const id = idSchema('Task id').parse(req.params.id);
  const input = updateTaskInputSchema.parse(req.body);
  sendData(req, res, await taskService.update(id, input));
}));

tasksRouter.delete('/:id', asyncHandler(async (req, res) => {
  const id = idSchema('Task id').parse(req.params.id);
  sendData(req, res, await taskService.delete(id));
}));
