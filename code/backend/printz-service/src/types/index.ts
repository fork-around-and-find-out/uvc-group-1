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
  // The product this production order prints
  sku: string;
  statusId: number;
}
