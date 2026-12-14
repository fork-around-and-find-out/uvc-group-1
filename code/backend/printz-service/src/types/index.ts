export interface PrintzStatus {
  id: number;
  label: string;
  description: string;
  delay: number;
}

export interface PrintzOrder {
  id: number;
  // Order id in the webshop service
  gfuOrderId: number;
  sku: string;
  // US-014: B2B orders are produced before B2C orders with the same status, then by order date
  customerType: 'B2B' | 'B2C';
  orderedAt: string;
  statusId: number;
}

export interface PrintzStatusChange {
  id: number;
  orderId: number;
  lastStatus: string;
  newStatus: string;
  // ISO 8601 in CET (Europe/Amsterdam), e.g. 2026-12-10T15:03:00+01:00
  changedAt: string;
}
