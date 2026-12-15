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

// GET /orders filters, e.g. ?route=warehouse - PRINTZ&gfuOrderId=3 for the blank items on their way to PRINTZ for GFU order 3
export const orderFilterQuerySchema = z.object({
  route: z.string().trim().min(1, 'Route cannot be empty').optional(),
  gfuOrderId: idSchema('GFU order id').optional(),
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
  // Only when DHL already picked the order up; otherwise it is set on the first move to 'in transit'. ISO date, e.g. "2026-12-20"
  pickupDate: z.coerce.date({ invalid_type_error: "Pickup date must be a valid date" }).optional(),
  // Optional, so callers that don't know about it (e.g. the warehouse) keep working; not fragile by default
  fragile: z.boolean({ invalid_type_error: "Fragile must be true or false" }).optional(),
  // Only orders to the customer have one; the other routes end at a service, not an address
  deliveryAddress: z.string({ invalid_type_error: "Delivery address must be text" }).trim().min(1, "Delivery address cannot be empty").optional(),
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
  fragile: z.boolean().optional(),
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