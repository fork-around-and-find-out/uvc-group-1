export interface OrderStatus {
  id: number;
  label: string;
  description: string;
  delay: number;
}

export interface Order {
  id: number;
  gfuOrderId: number;
  sku: string;
  quantity: number;
  statusId: number;
}

export interface Stock {
  sku: string;
  quantity: number;
}
