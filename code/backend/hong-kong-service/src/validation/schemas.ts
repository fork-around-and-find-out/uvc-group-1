import { z } from 'zod';

// Path ids,idSchema('Order id').parse(req.params.id)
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

export const orderFilterQuerySchema = z.object({
  gfuOrderId: idSchema('GFU order id').optional(),
});

// Order validation schemas
export const createOrderInputSchema = z.object({
  gfuOrderId: z.number().int().min(1, "GFU order id is mandatory"),
  sku: z.string().trim().min(1, "SKU is mandatory"),
  quantity: z.number().int().min(1, "Quantity must be at least 1"),
  requestedDate: z.string().refine((val) => !isNaN(Date.parse(val)), {
    message: "Invalid date format for requested date"
  }),
  statusId: z.number().int().min(1, "Selecting a status is mandatory"),
});

// At most a year: more is a typing error, and a date that far away can't be calculated or shown
const MAX_DELAY_DAYS = 365;
const TOO_MANY_DAYS = `Delay can be at most ${MAX_DELAY_DAYS} days`;

// The status is the only thing that can change on an order, POST /orders/:id/status.
// A delay is reported with the status change: delayDays is added to the delay already reported
export const updateOrderInputSchema = z.object({
  statusId: z.number().int().min(1, "Selecting a status is mandatory"),
  delayDays: z.number().int().min(1, "Delay must be at least 1 day").max(MAX_DELAY_DAYS, TOO_MANY_DAYS).optional(),
});

const EXCEPTION_TYPES = ['Out of stock', 'Unable to fulfil', 'Incident'];

// Hong Kong reports an exception on an order, POST /orders/:id/exceptions
export const orderExceptionInputSchema = z.object({
  type: z.string().refine((value) => EXCEPTION_TYPES.includes(value), {
    message: "Type must be Out of stock, Unable to fulfil or Incident"
  }),
  description: z.string().trim().min(1, "Description is mandatory"),
  delayDays: z.number().int().min(0, "Delay cannot be negative").max(MAX_DELAY_DAYS, TOO_MANY_DAYS),
});

// Order status validation schemas
export const createOrderStatusInputSchema = z.object({
  label: z.string().trim().min(1, "Label is mandatory"),
  description: z.string().trim().min(1, "Description is mandatory"),
  delay: z.number().int().min(0, "Delay cannot be negative"),
});

export const updateOrderStatusInputSchema = z.object({
  label: z.string().trim().min(1).optional(),
  description: z.string().trim().min(1).optional(),
  delay: z.number().int().min(0).optional(),
});

// Stock validation schemas
export const createStockInputSchema = z.object({
  sku: z.string().trim().min(1, "SKU is mandatory"),
  quantity: z.number().int().min(0, "Quantity cannot be negative"),
  fragile: z.boolean({ invalid_type_error: "Fragile must be true or false" }).default(false),
});

export const updateStockInputSchema = z.object({
  quantity: z.number().int().min(0, "Quantity cannot be negative").optional(),
  fragile: z.boolean({ invalid_type_error: "Fragile must be true or false" }).optional(),
});

// export
export type CreateOrderInput = z.infer<typeof createOrderInputSchema>;
export type UpdateOrderInput = z.infer<typeof updateOrderInputSchema>;
export type CreateOrderStatusInput = z.infer<typeof createOrderStatusInputSchema>;
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusInputSchema>;
export type CreateStockInput = z.infer<typeof createStockInputSchema>;
export type UpdateStockInput = z.infer<typeof updateStockInputSchema>;
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
export type OrderFilterQuery = z.infer<typeof orderFilterQuerySchema>;
export type OrderExceptionInput = z.infer<typeof orderExceptionInputSchema>;
