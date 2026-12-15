import { Router } from 'express';
import { imageService } from '../services/index.js';
import { asyncHandler } from '../middleware/errorHandling.js';
import { sendData } from '../lib/apiResponse.js';
import { createImageInputSchema, idSchema, updateImageInputSchema } from '../validation/schemas.js';

export const imagesRouter = Router();

// GET /images/:id
imagesRouter.get('/:id', asyncHandler(async (req, res) => {
  const id = idSchema('Image id').parse(req.params.id);
  const image = await imageService.getById(id);
  sendData(req, res, image);
}));

// POST /images
imagesRouter.post('/', asyncHandler(async (req, res) => {
  const input = createImageInputSchema.parse(req.body);
  const image = await imageService.create(input);
  sendData(req, res, image, { status: 201 });
}));

// PATCH /images/:id
imagesRouter.patch('/:id', asyncHandler(async (req, res) => {
  const id = idSchema('Image id').parse(req.params.id);
  const input = updateImageInputSchema.parse(req.body);
  const image = await imageService.update(id, input);
  sendData(req, res, image);
}));
