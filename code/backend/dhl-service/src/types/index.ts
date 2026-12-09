export interface Order {
  id: number;
  gfuOrderId: number;
  route: string;
  statusId: number;
  weightGrams: number;
  heightMillimeters: number;
  widthMillimeters: number;
  depthMillimeters: number;
  printzOrderId: number | null;
  expectedDeliveryDate: Date | null;
  reportedDelayDays: number;
  delayReason: string | null;
  deliveredAt: Date | null;
}

export interface Status {
  id: number;
  label: string;
  description: string;
  delayDays: number;
}
