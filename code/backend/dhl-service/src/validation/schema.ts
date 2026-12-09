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

// GET /orders filters, e.g. ?route=warehouse - PRINTZ&printzOrderId=3 for the blank items of one production order
export const orderFilterQuerySchema = z.object({
  route: z.string().trim().min(1, 'Route cannot be empty').optional(),
  printzOrderId: idSchema('PRINTZ order id').optional(),
});

// Order validation schemas
// New orders always start at the initial status, so no status is given
export const createOrderInputSchema = z.object({
  gfuOrderId: z.number().int().min(1, "Setting the GFU order ID is mandatory"),
  route: z.string().min(1, "Setting the route is mandatory"),
  weightGrams: z.number().int("Weight must be a whole number of grams").min(1, "Setting the weight is mandatory"),
  heightMillimeters: z.number().int("Height must be a whole number of millimeters").min(1, "Setting the height is mandatory"),
  widthMillimeters: z.number().int("Width must be a whole number of millimeters").min(1, "Setting the width is mandatory"),
  depthMillimeters: z.number().int("Depth must be a whole number of millimeters").min(1, "Setting the depth is mandatory"),
  // Only for blank items going to PRINTZ: the production order they are for
  printzOrderId: z.number().int("PRINTZ order id must be a whole number").min(1, "PRINTZ order id must be a positive whole number").optional(),
  // ISO date, e.g. "2026-12-20"
  expectedDeliveryDate: z.coerce.date({ invalid_type_error: "Expected delivery date must be a valid date" }).optional(),
});

// Body of POST /orders/:id/delay: DHL reports that the delivery will be this many days later
export const reportDelayInputSchema = z.object({
  delayDays: z.number({ required_error: "Setting the delay is mandatory" }).int("Delay must be a whole number of days").min(1, "Delay must be at least 1 day"),
  reason: z.string().trim().min(1, "Reason cannot be empty").optional(),
});

// Body of POST /orders/:id/status
export const changeOrderStatusInputSchema = z.object({
  statusId: z.number({ required_error: "Selecting a status is mandatory" }).int().min(1, "Selecting a status is mandatory"),
});

export const updateOrderInputSchema = z.object({
  route: z.string().min(1).optional(),
  statusId: z.number().int().min(1).optional(),
  weightGrams: z.number().int().min(1).optional(),
  heightMillimeters: z.number().int().min(1).optional(),
  widthMillimeters: z.number().int().min(1).optional(),
  depthMillimeters: z.number().int().min(1).optional(),
});

export const createStatusInputSchema = z.object({
  label: z.string().min(1, "Setting the label is mandatory"),
  description: z.string().min(1, "Setting the description is mandatory"),
  delayDays: z.number().int("Delay must be a whole number of days").min(0, "Setting the delay is mandatory"),
});

export const updateStatusInputSchema = z.object({
  label: z.string().min(1).optional(),
  description: z.string().min(1).optional(),
  delayDays: z.number().int().min(0).optional(),
});

// export
export type CreateOrderInput = z.infer<typeof createOrderInputSchema>;
export type UpdateOrderInput = z.infer<typeof updateOrderInputSchema>;
export type CreateStatusInput = z.infer<typeof createStatusInputSchema>;
export type UpdateStatusInput = z.infer<typeof updateStatusInputSchema>;
export type ChangeOrderStatusInput = z.infer<typeof changeOrderStatusInputSchema>;
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
export type OrderFilterQuery = z.infer<typeof orderFilterQuerySchema>;
export type ReportDelayInput = z.infer<typeof reportDelayInputSchema>;