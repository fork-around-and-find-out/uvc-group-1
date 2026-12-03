import { z } from 'zod';

// Path ids, e.g. idSchema('Car id').parse(req.params.id)
export const idSchema = (name: string) => {
  const message = `${name} must be a positive whole number`;
  return z.coerce.number({ invalid_type_error: message }).int(message).min(1, message);
};

// ?limit=&offset= on list endpoints; without a limit everything from offset on is returned
export const MAX_LIMIT = 100;
export const paginationQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(MAX_LIMIT, `Limit can be at most ${MAX_LIMIT}`).optional(),
  offset: z.coerce.number().int().min(0, 'Offset cannot be negative').default(0),
});

// Order validation schemas
export const createOrderInputSchema = z.object({
  gfuOrderId: z.number().int().min(1, "Setting the GFU order ID is mandatory"),
  route: z.string().min(1, "Setting the route is mandatory"),
  status: z.number().int().min(1, "Setting the status is mandatory"),
  weight: z.number().min(0.1, "Setting the weight is mandatory"),
  height: z.number().int().min(1, "Setting the height is mandatory"),
  width: z.number().int().min(1, "Setting the width is mandatory"),
  depth: z.number().int().min(1, "Setting the depth is mandatory"),
});

export const updateOrderInputSchema = z.object({
  route: z.string().min(1).optional(),
  status: z.number().int().min(1).optional(),
  weight: z.number().min(0.1).optional(),
  height: z.number().int().min(1).optional(),
  width: z.number().int().min(1).optional(),
  depth: z.number().int().min(1).optional(),
});

export const createStatusInputSchema = z.object({
  label: z.string().min(1, "Setting the label is mandatory"),
  description: z.string().min(1, "Setting the description is mandatory"),
  delay: z.number().int().min(0, "Setting the delay is mandatory"),
});

export const updateStatusInputSchema = z.object({
  label: z.string().min(1).optional(),
  description: z.string().min(1).optional(),
  delay: z.number().int().min(0).optional(),
});

// export
export type CreateOrderInput = z.infer<typeof createOrderInputSchema>;
export type UpdateOrderInput = z.infer<typeof updateOrderInputSchema>;
export type CreateStatusInput = z.infer<typeof createStatusInputSchema>;
export type UpdateStatusInput = z.infer<typeof updateStatusInputSchema>;