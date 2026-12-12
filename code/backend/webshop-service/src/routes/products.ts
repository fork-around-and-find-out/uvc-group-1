import { Router } from 'express';
import { productService } from '../services/index.js';
import { asyncHandler } from '../middleware/errorHandling.js';
import { requireStaff } from '../middleware/requireStaff.js';
import { sendData } from '../lib/apiResponse.js';
import {
  createProductInputSchema,
  productListQuerySchema,
  productQuerySchema,
  skuSchema,
  updateProductInputSchema,
} from '../validation/schemas.js';

export const productsRouter = Router();

// GET /products
productsRouter.get('/', asyncHandler(async (req, res) => {
  const { type, ...pagination } = productListQuerySchema.parse(req.query);
  const products = await productService.getAll({ ...pagination, type });
  sendData(req, res, products, { pagination });
}));

// GET /products/:sku
productsRouter.get('/:sku', asyncHandler(async (req, res) => {
  const sku = skuSchema.parse(req.params.sku);
  const { quantity } = productQuerySchema.parse(req.query);
  const product = await productService.getBySku(sku, quantity);
  sendData(req, res, product);
}));

// POST /products (staff only)
productsRouter.post('/', requireStaff, asyncHandler(async (req, res) => {
  const input = createProductInputSchema.parse(req.body);
  const product = await productService.create(input);
  sendData(req, res, product, { status: 201 });
}));

// PATCH /products/:sku (staff only)
productsRouter.patch('/:sku', requireStaff, asyncHandler(async (req, res) => {
  const sku = skuSchema.parse(req.params.sku);
  const input = updateProductInputSchema.parse(req.body);
  const product = await productService.update(sku, input);
  sendData(req, res, product);
}));
