import { Router } from 'express';
import { customerService } from '../services/index.js';
import { asyncHandler } from '../middleware/errorHandling.js';
import { sendData } from '../lib/apiResponse.js';
import {
  createCustomerInputSchema,
  idSchema,
  loginInputSchema,
  paginationQuerySchema,
  updateCustomerInputSchema,
} from '../validation/schemas.js';

export const customersRouter = Router();

// GET /customers
customersRouter.get('/', asyncHandler(async (req, res) => {
  const pagination = paginationQuerySchema.parse(req.query);
  const customers = await customerService.getAll(pagination);
  sendData(req, res, customers, { pagination });
}));

// GET /customers/:id
customersRouter.get('/:id', asyncHandler(async (req, res) => {
  const id = idSchema('Customer id').parse(req.params.id);
  const customer = await customerService.getById(id);
  sendData(req, res, customer);
}));

// GET /customers/:id/orders ("My Orders", newest first)
customersRouter.get('/:id/orders', asyncHandler(async (req, res) => {
  const id = idSchema('Customer id').parse(req.params.id);
  const pagination = paginationQuerySchema.parse(req.query);
  const orders = await customerService.getOrders(id, pagination);
  sendData(req, res, orders, { pagination });
}));

// POST /customers (register as B2C or B2B)
customersRouter.post('/', asyncHandler(async (req, res) => {
  const input = createCustomerInputSchema.parse(req.body);
  const customer = await customerService.register(input);
  sendData(req, res, customer, { status: 201 });
}));

// POST /customers/login
customersRouter.post('/login', asyncHandler(async (req, res) => {
  const input = loginInputSchema.parse(req.body);
  const customer = await customerService.login(input);
  sendData(req, res, customer);
}));

// PATCH /customers/:id
customersRouter.patch('/:id', asyncHandler(async (req, res) => {
  const id = idSchema('Customer id').parse(req.params.id);
  const input = updateCustomerInputSchema.parse(req.body);
  const customer = await customerService.update(id, input);
  sendData(req, res, customer);
}));
