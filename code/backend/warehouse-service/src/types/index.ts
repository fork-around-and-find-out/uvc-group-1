export interface OrderStatus {
  id: number;
  label: string;
  description: string;
  delay: number;
}

export interface Order {
  id: number;
  statusId: number;
  gfuOrderId: number;
}

export interface Stock {
  sku: string;
  quantity: number;
  threshold: number | null;
}
