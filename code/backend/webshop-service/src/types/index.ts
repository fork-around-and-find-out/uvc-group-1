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
  createdAt: Date;
  updatedAt: Date;
  customer?: Customer;
  status?: OrderStatus;
  orderParts?: OrderPart[];
}

export interface OrderPart {
  id: number;
  orderId: number;
  sku: string;
  quantity: number;
  order?: Order;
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
}
