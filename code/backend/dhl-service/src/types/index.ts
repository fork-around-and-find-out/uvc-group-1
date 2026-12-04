export interface Order {
  id: number;
  gfuOrderId: number;
  route: string;
  status: number;
  weightGrams: number;
  heightMillimeters: number;
  widthMillimeters: number;
  depthMillimeters: number;
}

export interface Status {
  id: number;
  label: string;
  description: string;
  delay: number;
}
