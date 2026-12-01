export type LanguageLabel = 'English' | 'Dutch';

export interface Language {
  id: number;
  label: LanguageLabel;
}

export interface Meta {
  messageId: string;
  originalRequestUri: string;
  apiVersionNo: number;
  limit: number;
  offset: number;
  languageId: number;
}

export interface OrderStatus {
  id: number;
  label: string;
  description: string;
  delay: number;
}

export interface Order {
  id: number;
  gfuOrderId: number;
  statusId: number;
}

export interface Stock {
  sku: string;
  quantity: number;
}
