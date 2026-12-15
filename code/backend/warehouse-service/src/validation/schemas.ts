import { z } from 'zod';

// Path ids, e.g. idSchema('Order id').parse(req.params.id)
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
// The id is the GFU order id; new orders always start at the 'Received' status, so no status is given
// Every product in the webshop order is a part, with the webshop's order part id
// US-014: the webshop says whether the customer is a business (B2B) or a consumer (B2C); without it the order is B2C
export const CUSTOMER_TYPES = ['B2B', 'B2C'] as const;

export const createOrderInputSchema = z.object({
  id: z.number().int().min(1, 'The GFU order id is mandatory'),
  customerType: z.enum(CUSTOMER_TYPES, { errorMap: () => ({ message: 'Customer type must be B2B or B2C' }) }).optional(),
  parts: z.array(z.object({
    id: z.number().int().min(1, 'The order part id is mandatory'),
    sku: z.string().trim().min(1, 'SKU is mandatory'),
    quantity: z.number().int().min(1, 'Quantity must be at least 1'),
  })).min(1, 'An order needs at least one part'),
});

// The status is the only thing that can change on an order, POST /orders/:id/status
// The delay comes from the status itself
export const updateOrderInputSchema = z.object({
  statusId: z.number().int().min(1, 'Selecting a status is mandatory'),
});

// Order status validation schemas
export const createOrderStatusInputSchema = z.object({
  label: z.string().trim().min(1, 'Label is mandatory'),
  description: z.string().trim().min(1, 'Description is mandatory'),
  delay: z.number().int().min(0, 'Delay cannot be negative'),
});

export const updateOrderStatusInputSchema = z.object({
  label: z.string().trim().min(1).optional(),
  description: z.string().trim().min(1).optional(),
  delay: z.number().int().min(0).optional(),
});

// Stock validation schemas
export const createStockInputSchema = z.object({
  sku: z.string().trim().min(1, 'SKU is mandatory'),
  quantity: z.number().int().min(0, 'Quantity cannot be negative'),
  threshold: z.number().int().min(0, 'Threshold cannot be negative').optional(),
});

export const updateStockInputSchema = z.object({
  quantity: z.number().int().min(0).optional(),
  threshold: z.number().int().min(0).optional(),
});

// Body of PATCH /stock/:sku: the re-order threshold the CEO sets in the Control Tower
export const stockThresholdInputSchema = z.object({
  threshold: z
    .number({ required_error: 'Threshold is mandatory', invalid_type_error: 'Threshold must be a whole number' })
    .int('Threshold must be a whole number')
    .min(0, 'Threshold cannot be negative'),
});

// export
export type CreateOrderInput = z.infer<typeof createOrderInputSchema>;
export type UpdateOrderInput = z.infer<typeof updateOrderInputSchema>;
export type CreateOrderStatusInput = z.infer<typeof createOrderStatusInputSchema>;
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusInputSchema>;
export type CreateStockInput = z.infer<typeof createStockInputSchema>;
export type UpdateStockInput = z.infer<typeof updateStockInputSchema>;
export type StockThresholdInput = z.infer<typeof stockThresholdInputSchema>;
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;