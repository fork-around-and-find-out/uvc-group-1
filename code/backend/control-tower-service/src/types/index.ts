export interface ControlTowerStaff {
  id: number;
  username: string;
  password: string;
  role: string;
}

export interface Order {
  id: number;
  customer: number;
  currentOwner: number;
  status: string;
  estimatedDeliveryTime: Date;
}

export interface Task {
  id: number;
  orderId: number;
  description: string;
  action: string;
}

export interface StatusChange {
  id: number;
  orderId: number;
  author: number;
  lastStatus: string;
  newStatus: string;
  changedAt: Date;
}

export interface Organization {
  id: number;
  name: string;
}
