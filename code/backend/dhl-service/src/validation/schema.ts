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

export const orderFilterQuerySchema = z.object({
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
  // Optional, so callers that don't know about it (e.g. the warehouse) keep working; not fragile by default
  fragile: z.boolean({ invalid_type_error: "Fragile must be true or false" }).optional(),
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

// The only statuses a purchase order can have at Hong Kong
const PURCHASE_ORDER_STATUSES = ['Confirmed', 'Preparing', 'Ready for pickup'];

// Body of POST /purchase-order-updates, sent by Hong Kong
export const createPurchaseOrderUpdateInputSchema = z.object({
  gfuOrderId: z.number().int().min(1, "GFU order id is mandatory"),
  status: z.string().refine((value) => PURCHASE_ORDER_STATUSES.includes(value), {
    message: "Status must be Confirmed, Preparing or Ready for pickup"
  }),
  changedAt: z.string().refine((val) => !isNaN(Date.parse(val)), {
    message: "Invalid date format for changed at"
  }),
  // Hong Kong's expected arrival; null for orders Hong Kong had before it started calculating it
  expectedArrival: z.string().nullable(),
});

const EXCEPTION_TYPES = ['Out of stock', 'Unable to fulfil', 'Incident'];

// Body of POST /purchase-order-exceptions, sent by Hong Kong
export const createPurchaseOrderExceptionInputSchema = z.object({
  gfuOrderId: z.number().int().min(1, "GFU order id is mandatory"),
  type: z.string().refine((value) => EXCEPTION_TYPES.includes(value), {
    message: "Type must be Out of stock, Unable to fulfil or Incident"
  }),
  description: z.string().trim().min(1, "Description is mandatory"),
  delayDays: z.number().int().min(0, "Delay cannot be negative"),
  reportedAt: z.string().refine((val) => !isNaN(Date.parse(val)), {
    message: "Invalid date format for reported at"
  }),
  // The expected arrival with this delay included
  expectedArrival: z.string().nullable(),
});

// export
export type CreateOrderInput = z.infer<typeof createOrderInputSchema>;
export type UpdateOrderInput = z.infer<typeof updateOrderInputSchema>;
export type CreateStatusInput = z.infer<typeof createStatusInputSchema>;
export type UpdateStatusInput = z.infer<typeof updateStatusInputSchema>;
export type ChangeOrderStatusInput = z.infer<typeof changeOrderStatusInputSchema>;
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
export type OrderFilterQuery = z.infer<typeof orderFilterQuerySchema>;
export type CreatePurchaseOrderUpdateInput = z.infer<typeof createPurchaseOrderUpdateInputSchema>;
export type CreatePurchaseOrderExceptionInput = z.infer<typeof createPurchaseOrderExceptionInputSchema>;
