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
const skuSchema = z.string().trim().toUpperCase().regex(/^\d{2}-[A-Z]+-[A-Z]+-\d{2}$/, 'SKU must look like 02-L-W-00');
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

// Order status validation schemas
export const createOrderStatusInputSchema = z.object({
  label: z.string().trim().min(1, 'Label is mandatory'),
  description: z.string().trim().min(1, 'Description is mandatory'),
});

export const updateOrderStatusInputSchema = z.object({
  label: z.string().trim().min(1).optional(),
  description: z.string().trim().min(1).optional(),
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

// export
export type CreateCustomerInput = z.infer<typeof createCustomerInputSchema>;
export type UpdateCustomerInput = z.infer<typeof updateCustomerInputSchema>;
export type LoginInput = z.infer<typeof loginInputSchema>;
export type CreateOrderStatusInput = z.infer<typeof createOrderStatusInputSchema>;
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusInputSchema>;
export type CreateOrderInput = z.infer<typeof createOrderInputSchema>;
export type UpdateOrderInput = z.infer<typeof updateOrderInputSchema>;
export type CreateOrderPartInput = z.infer<typeof createOrderPartInputSchema>;
export type UpdateOrderPartInput = z.infer<typeof updateOrderPartInputSchema>;
export type CreateOrderPartTextInput = z.infer<typeof createOrderPartTextInputSchema>;
export type UpdateOrderPartTextInput = z.infer<typeof updateOrderPartTextInputSchema>;
export type CreateImageInput = z.infer<typeof createImageInputSchema>;
export type UpdateImageInput = z.infer<typeof updateImageInputSchema>;
export type CreateOrderDefectInput = z.infer<typeof createOrderDefectInputSchema>;
export type UpdateOrderDefectInput = z.infer<typeof updateOrderDefectInputSchema>;
export type CreateOrderReportInput = z.infer<typeof createOrderReportInputSchema>;
export type UpdateOrderReportInput = z.infer<typeof updateOrderReportInputSchema>;
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
