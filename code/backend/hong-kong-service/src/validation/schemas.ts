import { z } from 'zod';

export const idSchema = (name: string) => {
  const message = `${name} must be a positive whole number`;
  return z.coerce.number({ invalid_type_error: message }).int(message).min(1, message);
};

export const MAX_LIMIT = 100;
export const paginationQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(MAX_LIMIT, `Limit can be at most ${MAX_LIMIT}`).optional(),
  offset: z.coerce.number().int().min(0, 'Offset cannot be negative').default(0),
});

export const languageInputSchema = z.object({
  label: z.enum(['English', 'Dutch']),
});

export const createMetaInputSchema = z.object({
  messageId: z.string().uuid().optional(),
  originalRequestUri: z.string().trim().min(1).max(100),
  apiVersionNo: z.number().finite().positive(),
  limit: z.number().int().min(0),
  offset: z.number().int().min(0),
  languageId: z.number().int().min(1),
});

export const updateMetaInputSchema = z.object({
  originalRequestUri: z.string().trim().min(1).max(100).optional(),
  apiVersionNo: z.number().finite().positive().optional(),
  limit: z.number().int().min(0).optional(),
  offset: z.number().int().min(0).optional(),
  languageId: z.number().int().min(1).optional(),
});

export const createOrderInputSchema = z.object({
  gfuOrderId: z.number().int().min(1),
  statusId: z.number().int().min(1),
});

export const updateOrderInputSchema = z.object({
  statusId: z.number().int().min(1).optional(),
});

export const createOrderStatusInputSchema = z.object({
  label: z.string().trim().min(1),
  description: z.string().trim().min(1),
  delay: z.number().int().min(0),
});

export const updateOrderStatusInputSchema = z.object({
  label: z.string().trim().min(1).optional(),
  description: z.string().trim().min(1).optional(),
  delay: z.number().int().min(0).optional(),
});

export const createStockInputSchema = z.object({
  sku: z.string().trim().min(1),
  quantity: z.number().int().min(0),
});

export const updateStockInputSchema = z.object({
  quantity: z.number().int().min(0),
});

export type LanguageInput = z.infer<typeof languageInputSchema>;
export type CreateMetaInput = z.infer<typeof createMetaInputSchema>;
export type UpdateMetaInput = z.infer<typeof updateMetaInputSchema>;
export type CreateOrderInput = z.infer<typeof createOrderInputSchema>;
export type UpdateOrderInput = z.infer<typeof updateOrderInputSchema>;
export type CreateOrderStatusInput = z.infer<typeof createOrderStatusInputSchema>;
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusInputSchema>;
export type CreateStockInput = z.infer<typeof createStockInputSchema>;
export type UpdateStockInput = z.infer<typeof updateStockInputSchema>;
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
