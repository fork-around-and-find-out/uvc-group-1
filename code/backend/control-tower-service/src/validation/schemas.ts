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

// Control Tower Staff validation schemas
export const createControlTowerStaffInputSchema = z.object({
  username: z.string().trim().min(1, "Username is mandatory"),
  password: z.string().trim().min(8, "Password must be at least 8 characters long"),
  role: z.string().trim().min(1, "Role is mandatory"),
});

export const updateControlTowerStaffInputSchema = z.object({
  username: z.string().trim().min(1).optional(),
  password: z.string().trim().min(8).optional(),
  role: z.string().trim().min(1).optional(),
});

// Order validation schemas
export const createOrderInputSchema = z.object({
  // The webshop sends its own order id, so the order has the same id in every service
  id: z.number().int().min(1, "Order id must be a positive whole number").optional(),
  customer: z.number().int().min(1, "Customer ID is mandatory"),
  // Without a currentOwner the order starts at the Webshop
  currentOwner: z.number().int().min(1, "Current owner must be a positive whole number").optional(),
  status: z.string().trim().min(1, "Status is mandatory"),
  estimatedDeliveryTime: z.string().refine((val) => !isNaN(Date.parse(val)), {
    message: "Invalid date format for estimated delivery time"
  }),
});

export const updateOrderInputSchema = z.object({
  customer: z.number().int().min(1).optional(),
  currentOwner: z.number().int().min(1).optional(),
  estimatedDeliveryTime: z.string().refine((val) => !isNaN(Date.parse(val))).optional(),
});

// Task validation schemas
export const createTaskInputSchema = z.object({
  orderId: z.number().int().min(1, "Selecting an Order is mandatory"),
  description: z.string().trim().min(1, "Description is mandatory"),
  action: z.string().trim().min(1, "Action is mandatory"),
});

export const updateTaskInputSchema = z.object({
  orderId: z.number().int().min(1).optional(),
  description: z.string().trim().min(1).optional(),
  action: z.string().trim().min(1).optional(),
});

// The days a service reports with a status or an exception. At most a year: more is a typing error, and a date that far
// away can't be calculated or shown
const MAX_DELAY_DAYS = 365;
const delayDaysSchema = z.number().int()
  .min(0, "Delay cannot be negative")
  .max(MAX_DELAY_DAYS, `Delay can be at most ${MAX_DELAY_DAYS} days`);

// Status Change validation schemas
// author is the sending organization's name, exactly as stored in the control tower (e.g. "DHL")
export const createStatusChangeInputSchema = z.object({
  orderId: z.number().int().min(1, "Selecting an Order is mandatory"),
  author: z.string({
    required_error: "Author organization name is mandatory",
    invalid_type_error: "Author must be an organization name",
  }).trim().min(1, "Author organization name is mandatory"),
  lastStatus: z.string().trim().min(1, "Last status is mandatory"),
  newStatus: z.string().trim().min(1, "New status is mandatory"),
  delayDays: delayDaysSchema.optional(),
  // Sent with the last status: the customer has the order, so the tasks about its delays are done
  withCustomer: z.boolean().optional(),
  // What staff need to know about the change, e.g. the reason and products of a return; it goes into the task
  note: z.string().trim().max(500, "Note can be at most 500 characters").optional(),
});

export const updateStatusChangeInputSchema = z.object({
  orderId: z.number().int().min(1).optional(),
  author: z.string({ invalid_type_error: "Author must be an organization name" }).trim().min(1).optional(),
  lastStatus: z.string().trim().min(1).optional(),
  newStatus: z.string().trim().min(1).optional(),
});

// Organization validation schemas
export const createOrganizationInputSchema = z.object({
  name: z.string().trim().min(1, "Organization name is mandatory"),
});

export const updateOrganizationInputSchema = z.object({
  name: z.string().trim().min(1).optional(),
});

// Purchase order validation schema
export const createPurchaseOrderInputSchema = z.object({
  sku: z.string().trim().min(1, "SKU is mandatory"),
  quantity: z.number().int().min(1, "Quantity must be at least 1"),
  // The customer order that waits for this stock; left out when it only refills the stock
  orderId: z.number().int().min(1, "Order id must be at least 1").optional(),
  // How many the warehouse is short for that order, shown in its task (US-026)
  shortfall: z.number().int().min(1, "Shortfall must be at least 1").optional(),
});

// The first three come from Hong Kong, the next eight from DHL, which brings the purchase order to the warehouse,
// and Received from the warehouse once it has it
const PURCHASE_ORDER_STATUSES = [
  'Confirmed', 'Preparing', 'Ready for pickup',
  'Pickup planned', 'Picked up', 'Processing', 'In transit', 'Staff shortage', 'Road accident', 'Stuck in customs', 'Delivered',
  'Received',
];

export const purchaseOrderStatusInputSchema = z.object({
  author: z.string().trim().min(1, "Author organization name is mandatory"),
  status: z.string().refine((value) => PURCHASE_ORDER_STATUSES.includes(value), {
    message: `Status must be one of: ${PURCHASE_ORDER_STATUSES.join(', ')}`
  }),
  changedAt: z.string().refine((val) => !isNaN(Date.parse(val)), {
    message: "Invalid date format for changed at"
  }),
  delayDays: delayDaysSchema,
  // Hong Kong's expected arrival, with its delays in it; null for orders Hong Kong had before it started calculating it.
  // DHL leaves it out: then the delay is added to the expected arrival the purchase order has
  expectedArrival: z.string().nullable().optional(),
});

const EXCEPTION_TYPES = ['Out of stock', 'Unable to fulfil', 'Incident'];

// Hong Kong reports an exception on a purchase order, POST /purchase-orders/:id/exceptions
export const purchaseOrderExceptionInputSchema = z.object({
  type: z.string().refine((value) => EXCEPTION_TYPES.includes(value), {
    message: "Type must be Out of stock, Unable to fulfil or Incident"
  }),
  description: z.string().trim().min(1, "Description is mandatory"),
  delayDays: delayDaysSchema,
  reportedAt: z.string().refine((val) => !isNaN(Date.parse(val)), {
    message: "Invalid date format for reported at"
  }),
  // The expected arrival with this delay included
  expectedArrival: z.string().nullable(),
});


// Body of PATCH /stock/:sku: the re-order threshold the CEO sets for a product
export const stockThresholdInputSchema = z.object({
  threshold: z
    .number({ required_error: 'Threshold is mandatory', invalid_type_error: 'Threshold must be a whole number' })
    .int('Threshold must be a whole number')
    .min(0, 'Threshold cannot be negative'),
});

// Body of POST /stock-tasks: the warehouse reports a product whose stock went to or below its threshold
export const createStockTaskInputSchema = z.object({
  sku: z.string().trim().min(1, "SKU is mandatory"),
  quantity: z.number().int().min(0, "Quantity cannot be negative"),
  threshold: z.number().int().min(0, "Threshold cannot be negative"),
});

// export
export type CreateControlTowerStaffInput = z.infer<typeof createControlTowerStaffInputSchema>;
export type UpdateControlTowerStaffInput = z.infer<typeof updateControlTowerStaffInputSchema>;
export type CreateOrderInput = z.infer<typeof createOrderInputSchema>;
export type UpdateOrderInput = z.infer<typeof updateOrderInputSchema>;
export type CreateTaskInput = z.infer<typeof createTaskInputSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskInputSchema>;
export type CreateStatusChangeInput = z.infer<typeof createStatusChangeInputSchema>;
export type UpdateStatusChangeInput = z.infer<typeof updateStatusChangeInputSchema>;
export type CreateOrganizationInput = z.infer<typeof createOrganizationInputSchema>;
export type UpdateOrganizationInput = z.infer<typeof updateOrganizationInputSchema>;
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
export type CreatePurchaseOrderInput = z.infer<typeof createPurchaseOrderInputSchema>;
export type PurchaseOrderStatusInput = z.infer<typeof purchaseOrderStatusInputSchema>;
export type PurchaseOrderExceptionInput = z.infer<typeof purchaseOrderExceptionInputSchema>;
export type StockThresholdInput = z.infer<typeof stockThresholdInputSchema>;
export type CreateStockTaskInput = z.infer<typeof createStockTaskInputSchema>;
