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

// Allowed values for columns the database stores as plain strings
export const CUSTOMER_TYPES = ['B2B', 'B2C'] as const;
export const PAYMENT_METHODS = ['bank-transfer', 'credit-card', 'wero'] as const;

// Shared field schemas, so create and update report the same messages
const customerTypeSchema = z.enum(CUSTOMER_TYPES, {
  errorMap: () => ({ message: `Customer type must be one of: ${CUSTOMER_TYPES.join(', ')}` }),
});
const paymentMethodSchema = z.enum(PAYMENT_METHODS, {
  errorMap: () => ({ message: `Payment method must be one of: ${PAYMENT_METHODS.join(', ')}` }),
});
const emailSchema = z.string().trim().toLowerCase().email('Email is invalid');
// Digits with an optional leading +, e.g. +310613371337
const phoneSchema = z.string().trim().regex(/^\+?\d{6,15}$/, 'Phone number must be 6 to 15 digits, optionally starting with +');
// Only the bcrypt hash is stored (password_hash); bcrypt ignores everything past 72 bytes
const passwordSchema = z.string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password can be at most 72 characters');
// Product number, size, color initial and variant, e.g. 02-L-W-00
export const skuSchema =z.string().trim().toUpperCase().regex(/^\d{2}-[A-Z]+-[A-Z]+-\d{2}$/, 'SKU must look like 02-L-W-00');
// Accepts ISO strings and timestamps
const estimatedDeliverySchema = z.coerce.date({
  errorMap: () => ({ message: 'Estimated delivery must be a valid date' }),
});

// Customer validation schemas
export const createCustomerInputSchema = z.object({
  username: z.string().trim().min(1, 'Username is mandatory'),
  password: passwordSchema,
  email: emailSchema,
  phone: phoneSchema,
  type: customerTypeSchema,
});

export const updateCustomerInputSchema = z.object({
  username: z.string().trim().min(1).optional(),
  password: passwordSchema.optional(),
  email: emailSchema.optional(),
  phone: phoneSchema.optional(),
  type: customerTypeSchema.optional(),
});

// No length rules on login, so existing passwords keep working if the rules change
export const loginInputSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is mandatory'),
});

// Order status validation schemas; delay is the days the status adds to the expected delivery
const statusDelaySchema = z.number().int('Delay must be a whole number of days').min(0, 'Delay cannot be negative');

export const createOrderStatusInputSchema = z.object({
  label: z.string().trim().min(1, 'Label is mandatory'),
  description: z.string().trim().min(1, 'Description is mandatory'),
  delay: statusDelaySchema.default(0),
});

export const updateOrderStatusInputSchema = z.object({
  label: z.string().trim().min(1).optional(),
  description: z.string().trim().min(1).optional(),
  delay: statusDelaySchema.optional(),
});

// Body of POST /orders/:id/status
export const changeOrderStatusInputSchema = z.object({
  statusId: z.number({ required_error: 'Selecting a status is mandatory' }).int().min(1, 'Selecting a status is mandatory'),
});

// Order validation schemas; created_at and updated_at are set by the database
export const createOrderInputSchema = z.object({
  customerId: z.number().int().min(1, 'Setting the customer is mandatory'),
  statusId: z.number().int().min(1, 'Setting the status is mandatory'),
  paymentMethod: paymentMethodSchema,
  priceCents: z.number().int('Price must be a whole number of cents').min(0, 'Price cannot be negative'),
  estimatedDelivery: estimatedDeliverySchema.optional(),
});

export const updateOrderInputSchema = z.object({
  statusId: z.number().int().min(1).optional(),
  paymentMethod: paymentMethodSchema.optional(),
  priceCents: z.number().int().min(0).optional(),
  // null clears an estimate that was set before
  estimatedDelivery: estimatedDeliverySchema.nullable().optional(),
});

// Moving estimatedDelivery later is a delay: the reason is emailed to the customer
export const updateOrderWithDelayInputSchema = updateOrderInputSchema.extend({
  delayReason: z.string().trim().min(1, 'Delay reason cannot be empty').optional(),
});

// Order part validation schemas
export const createOrderPartInputSchema = z.object({
  orderId: z.number().int().min(1, 'Selecting an order is mandatory'),
  sku: skuSchema,
  quantity: z.number().int().min(1, 'Quantity must be at least 1'),
});

export const updateOrderPartInputSchema = z.object({
  sku: skuSchema.optional(),
  quantity: z.number().int().min(1).optional(),
});

// Order part text validation schemas (one text per order part)
export const createOrderPartTextInputSchema = z.object({
  orderPartId: z.number().int().min(1, 'Selecting an order part is mandatory'),
  color: z.string().trim().min(1, 'Color is mandatory'),
  size: z.string().trim().min(1, 'Size is mandatory'),
  text: z.string().trim().min(1, 'Text is mandatory'),
});

export const updateOrderPartTextInputSchema = z.object({
  color: z.string().trim().min(1).optional(),
  size: z.string().trim().min(1).optional(),
  text: z.string().trim().min(1).optional(),
});

// Image validation schemas (one image per order part)
export const createImageInputSchema = z.object({
  orderPartId: z.number().int().min(1, 'Selecting an order part is mandatory'),
  path: z.string().trim().min(1, 'Image path is mandatory'),
});

export const updateImageInputSchema = z.object({
  path: z.string().trim().min(1).optional(),
});

// Placing an order: the order with all its parts in one request (FR27), so the warehouse gets the whole order at once.
// A customized part (FR19) needs its color, size and text and can have an image; a pre-made part (FR57) has neither.
// The status, price and estimated delivery are set by the webshop, not the customer.
// The delivery address is stored with the order: a gift can go to someone other than the customer.
export const placeOrderInputSchema = z.object({
  customerId: createOrderInputSchema.shape.customerId,
  deliveryAddress: z.string({ required_error: 'Delivery address is mandatory' }).trim().min(1, 'Delivery address is mandatory'),
  paymentMethod: paymentMethodSchema,
  parts: z.array(z.object({
    sku: skuSchema,
    quantity: createOrderPartInputSchema.shape.quantity,
    customization: createOrderPartTextInputSchema.omit({ orderPartId: true }).optional(),
    imagePath: createImageInputSchema.shape.path.optional(),
  })).min(1, 'An order needs at least one product'),
});

// Order defect validation schemas
export const createOrderDefectInputSchema = z.object({
  label: z.string().trim().min(1, 'Label is mandatory'),
});

export const updateOrderDefectInputSchema = z.object({
  label: z.string().trim().min(1).optional(),
});

// Order report validation schemas; a report is identified by its order part and defect together
export const createOrderReportInputSchema = z.object({
  orderPartId: z.number().int().min(1, 'Selecting an order part is mandatory'),
  orderDefectId: z.number().int().min(1, 'Selecting a defect is mandatory'),
  additionalInfo: z.string().trim().min(1).optional(),
});

export const updateOrderReportInputSchema = z.object({
  // null clears the additional info
  additionalInfo: z.string().trim().min(1).nullable().optional(),
});

// Order return validation schema; reuses the order part and report fields, so it's declared after them
export const returnOrderInputSchema = z.object({
  reason: z.string().trim().min(1, 'Reason is mandatory'),
  // Without parts, every product in the order is returned in full
  parts: z.array(z.object({
    orderPartId: createOrderReportInputSchema.shape.orderPartId,
    quantity: createOrderPartInputSchema.shape.quantity,
  })).min(1, 'Select at least one product to return').optional(),
});

// Product validation schemas
export const productListQuerySchema = paginationQuerySchema.extend({
  type: z.enum(['customizable', 'pre-made'], {
    errorMap: () => ({ message: 'Type must be one of: customizable, pre-made' }),
  }).optional(),
});

// The delivery time depends on how many are ordered
export const productQuerySchema = z.object({
  quantity: z.coerce.number().int('Quantity must be a whole number').min(1, 'Quantity must be at least 1').default(1),
});

export const createProductInputSchema = z.object({
  sku: skuSchema,
  // NFR9 and NFR10: what the webshop shows per product
  title: z.string().trim().min(1, 'Title is mandatory').max(50, 'Title can be at most 50 characters'),
  summary: z.string().trim().min(1, 'Summary is mandatory').max(100, 'Summary can be at most 100 characters'),
  priceCents: createOrderInputSchema.shape.priceCents,
  imagePath: createImageInputSchema.shape.path,
  // false for pre-made products (FR57), which can't be given a text or image
  customizable: z.boolean({
    required_error: 'Customizable is mandatory',
    invalid_type_error: 'Customizable must be true or false',
  }),
});

// The SKU is the product's id, so it can't change
export const updateProductInputSchema = createProductInputSchema.omit({ sku: true }).partial();

// export
export type CreateCustomerInput = z.infer<typeof createCustomerInputSchema>;
export type UpdateCustomerInput = z.infer<typeof updateCustomerInputSchema>;
export type LoginInput = z.infer<typeof loginInputSchema>;
export type CreateOrderStatusInput = z.infer<typeof createOrderStatusInputSchema>;
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusInputSchema>;
export type ChangeOrderStatusInput = z.infer<typeof changeOrderStatusInputSchema>;
export type CreateOrderInput = z.infer<typeof createOrderInputSchema>;
export type UpdateOrderInput = z.infer<typeof updateOrderInputSchema>;
export type CreateOrderPartInput = z.infer<typeof createOrderPartInputSchema>;
export type UpdateOrderPartInput = z.infer<typeof updateOrderPartInputSchema>;
export type CreateOrderPartTextInput = z.infer<typeof createOrderPartTextInputSchema>;
export type UpdateOrderPartTextInput = z.infer<typeof updateOrderPartTextInputSchema>;
export type CreateImageInput = z.infer<typeof createImageInputSchema>;
export type UpdateImageInput = z.infer<typeof updateImageInputSchema>;
export type PlaceOrderInput = z.infer<typeof placeOrderInputSchema>;
export type CreateOrderDefectInput = z.infer<typeof createOrderDefectInputSchema>;
export type UpdateOrderDefectInput = z.infer<typeof updateOrderDefectInputSchema>;
export type CreateOrderReportInput = z.infer<typeof createOrderReportInputSchema>;
export type UpdateOrderReportInput = z.infer<typeof updateOrderReportInputSchema>;
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
