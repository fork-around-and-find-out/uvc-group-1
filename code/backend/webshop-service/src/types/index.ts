// Shapes of the records the API returns.
// Relation fields are only present when the query includes them.

export type CustomerType = 'B2B' | 'B2C';
export type PaymentMethod = 'bank-transfer' | 'credit-card' | 'wero';

// passwordHash is left out on purpose: it should never leave the server
export interface Customer {
  id: number;
  username: string;
  email: string;
  phone: string;
  type: CustomerType;
  orders?: Order[];
}

export interface OrderStatus {
  id: number;
  label: string;
  description: string;
  orders?: Order[];
}

export interface Order {
  id: number;
  customerId: number;
  paymentMethod: PaymentMethod;
  priceCents: number;
  statusId: number;
  estimatedDelivery: Date | null;
  // Empty for orders from before the address was stored
  deliveryAddress: string | null;
  createdAt: Date;
  updatedAt: Date;
  customer?: Customer;
  status?: OrderStatus;
  orderParts?: OrderPart[];
}

export type StockStatus = 'in stock' | 'low stock' | 'out of stock' | 'unknown';

// Stock comes from the warehouse-service
export interface ProductStock {
  // null when the warehouse-service can't be reached or doesn't know the SKU
  quantity: number | null;
  // 'low stock' is at or below the warehouse's reorder threshold
  status: StockStatus;
}

export interface ProductDelivery {
  // How many the estimate is for
  quantity: number;
  estimatedDelivery: Date;
  // True when there is too little stock (or it is unknown), so restocking comes first
  includesRestock: boolean;
  busyPeriod: string | null;
}

// One product per SKU; customizable is false for pre-made products.
// stock and delivery are only on /products responses.
export interface Product {
  sku: string;
  title: string;
  summary: string;
  priceCents: number;
  imagePath: string;
  customizable: boolean;
  orderParts?: OrderPart[];
  stock?: ProductStock;
  delivery?: ProductDelivery;
}

export interface OrderPart {
  id: number;
  orderId: number;
  sku: string;
  quantity: number;
  order?: Order;
  product?: Product;
  image?: Image | null;
  orderPartText?: OrderPartText | null;
  orderReports?: OrderReport[];
}

export interface Image {
  id: number;
  orderPartId: number;
  path: string;
  orderPart?: OrderPart;
}

export interface OrderPartText {
  id: number;
  orderPartId: number;
  color: string;
  size: string;
  text: string;
  orderPart?: OrderPart;
}

export interface OrderDefect {
  id: number;
  label: string;
  orderReports?: OrderReport[];
}

// Identified by orderPartId + orderDefectId together
export interface OrderReport {
  orderPartId: number;
  orderDefectId: number;
  additionalInfo: string | null;
  orderPart?: OrderPart;
  orderDefect?: OrderDefect;
  // Only on /order-reports responses: true for reports on B2B orders, which are handled first
  priority?: boolean;
}
