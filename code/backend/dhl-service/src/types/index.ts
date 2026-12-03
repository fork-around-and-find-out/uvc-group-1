export interface Order {
  id: string;
  gfuOrderId: number;
  route: string;
  status: number;
  weight: number;
  height: number;
  width: number;
  depth: number;
}

export interface Status {
  id: number;
  label: string;
  description: string;
  delay: number;
}
