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

// Status validation schemas
export const createStatusInputSchema = z.object({
  label: z.string().trim().min(1, 'Label is mandatory'),
  description: z.string().trim().min(1, 'Description is mandatory'),
  delay: z.number().int().min(0, 'Delay cannot be negative'),
});

export const updateStatusInputSchema = z.object({
  label: z.string().trim().min(1).optional(),
  description: z.string().trim().min(1).optional(),
  delay: z.number().int().min(0, 'Delay cannot be negative').optional(),
});

export const orderFilterQuerySchema = z.object({
  gfuOrderId: idSchema('GFU order id').optional(),
});

// Order validation schemas
// US-014: the webshop says whether the customer is a business (B2B) or a consumer (B2C), and when they ordered
export const CUSTOMER_TYPES = ['B2B', 'B2C'] as const;

// New orders always start at the initial status, so only the webshop order, the product and its customer are given.
// Without a customer type the order counts as B2C, and without an order date it is ordered now.
export const createOrderInputSchema = z.object({
  gfuOrderId: z.number().int().min(1, 'Setting the webshop order is mandatory'),
  sku: z.string().trim().min(1, 'Setting the SKU is mandatory'),
  customerType: z.enum(CUSTOMER_TYPES, { errorMap: () => ({ message: 'Customer type must be B2B or B2C' }) }).optional(),
  orderedAt: z.coerce.date({ invalid_type_error: 'Order date must be a date' }).optional(),
});

// Body of POST /orders/:id/status
export const changeOrderStatusInputSchema = z.object({
  statusId: z.number({ required_error: 'Selecting a status is mandatory' }).int().min(1, 'Selecting a status is mandatory'),
});

// Body of PATCH /orders/:id. The status is changed with POST /orders/:id/status, which keeps its history.
export const updateOrderInputSchema = z.object({
  fragile: z.boolean({ required_error: 'Fragile is mandatory', invalid_type_error: 'Fragile must be true or false' }),
});

// export
export type CreateStatusInput = z.infer<typeof createStatusInputSchema>;
export type UpdateStatusInput = z.infer<typeof updateStatusInputSchema>;
export type CreateOrderInput = z.infer<typeof createOrderInputSchema>;
export type UpdateOrderInput = z.infer<typeof updateOrderInputSchema>;
export type ChangeOrderStatusInput = z.infer<typeof changeOrderStatusInputSchema>;
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
export type OrderFilterQuery = z.infer<typeof orderFilterQuerySchema>;
