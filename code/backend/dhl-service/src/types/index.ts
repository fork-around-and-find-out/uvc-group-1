export interface Order {
  id: number;
  gfuOrderId: number;
  route: string;
  statusId: number;
  weightGrams: number;
  heightMillimeters: number;
  widthMillimeters: number;
  depthMillimeters: number;
  pickupDate: Date | null;
  // Not stored: calculated on every read (src/lib/expectedDelivery.ts)
  expectedDeliveryDate: Date | null;
  fragile: boolean;
  deliveryAddress: string | null;
}

export interface Status {
  id: number;
  label: string;
  description: string;
  delayDays: number;
}
