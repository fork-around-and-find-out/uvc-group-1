export interface OrderStatus {
  id: number;
  label: string;
  description: string;
  delay: number;
}

export interface Order {
  id: number;
  statusId: number;
}

export interface OrderPart {
  id: number;
  orderId: number;
  sku: string;
  quantity: number;
}

export interface Stock {
  sku: string;
  quantity: number;
  threshold: number | null;
}
