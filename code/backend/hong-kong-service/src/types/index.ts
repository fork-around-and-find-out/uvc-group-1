export interface OrderStatus {
  id: number;
  label: string;
  description: string;
  delay: number;
  received: boolean;
}

export interface Order {
  id: number;
  gfuOrderId: number;
  sku: string;
  quantity: number;
  expectedArrival: Date;
  statusId: number;
  // Not stored: worked out on every read (see src/lib/late.ts)
  late: boolean;
}

export interface Stock {
  sku: string;
  quantity: number;
}
