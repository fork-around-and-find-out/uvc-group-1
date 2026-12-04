import { Router } from 'express';
import { z } from 'zod';
import { productService } from '../services/index.js';
import { asyncHandler } from '../middleware/errorHandling.js';
import { sendData } from '../lib/apiResponse.js';
import {
  createImageInputSchema,
  createOrderInputSchema,
  createOrderPartInputSchema,
  paginationQuerySchema,
} from '../validation/schemas.js';

const skuSchema = createOrderPartInputSchema.shape.sku;

const productListQuerySchema = paginationQuerySchema.extend({
  type: z.enum(['customizable', 'pre-made'], {
    errorMap: () => ({ message: 'Type must be one of: customizable, pre-made' }),
  }).optional(),
});

// The delivery time depends on how many are ordered
const productQuerySchema = z.object({
  quantity: z.coerce.number().int('Quantity must be a whole number').min(1, 'Quantity must be at least 1').default(1),
});

const createProductInputSchema = z.object({
  sku: skuSchema,
  // NFR9 and NFR10: what the webshop shows per product
  title: z.string().trim().min(1, 'Title is mandatory').max(50, 'Title can be at most 50 characters'),
  summary: z.string().trim().min(1, 'Summary is mandatory').max(100, 'Summary can be at most 100 characters'),
  priceCents: createOrderInputSchema.shape.priceCents,
  imagePath: createImageInputSchema.shape.path,
  // false for pre-made products (FR57), which can't be given a text or image
  customizable: z.boolean({
    required_error: 'Customizable is mandatory',
    invalid_type_error: 'Customizable must be true or false',
  }),
});

// The SKU is the product's id, so it can't change
const updateProductInputSchema = createProductInputSchema.omit({ sku: true }).partial();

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

// POST /products
productsRouter.post('/', asyncHandler(async (req, res) => {
  const input = createProductInputSchema.parse(req.body);
  const product = await productService.create(input);
  sendData(req, res, product, { status: 201 });
}));

// PATCH /products/:sku
productsRouter.patch('/:sku', asyncHandler(async (req, res) => {
  const sku = skuSchema.parse(req.params.sku);
  const input = updateProductInputSchema.parse(req.body);
  const product = await productService.update(sku, input);
  sendData(req, res, product);
}));
