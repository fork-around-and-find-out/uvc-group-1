// A delay a service reported on an order, as the Control Tower saved it
export interface ReportedDelay {
  // As the Control Tower names it, e.g. 'DHL'
  organization: string;
  days: number;
  // Why, e.g. 'stuck in customs'; null when the service didn't say
  reason: string | null;
  reportedAt: Date;
}

// Who reported it, as the customer knows them. The same names as on the order pages (code/frontend/webshop/src/lib/orders.ts)
const ORGANIZATION_NAMES: Record<string, string> = {
  Webshop: 'GIFTS-4-U',
  Warehouse: 'Our warehouse',
  'Hong Kong': 'Our supplier in Hong Kong',
};

// 'DHL reported a delay of 1 day (stuck in customs)'
export const delayText = ({ organization, days, reason }: ReportedDelay) =>
  `${ORGANIZATION_NAMES[organization] ?? organization} reported a delay of ${days} ${days === 1 ? 'day' : 'days'}${reason ? ` (${reason})` : ''}`;

// The delays behind a change of date: the newest ones, until they add up to the days the date moved.
// delays are in the order they were reported. Empty when it wasn't a delay that moved the date.
export function delaysBehind(delays: ReportedDelay[], daysMoved: number): ReportedDelay[] {
  const behind: ReportedDelay[] = [];
  let days = 0;
  for (const delay of [...delays].reverse()) {
    if (days >= daysMoved) break;
    behind.unshift(delay);
    days += delay.days;
  }
  return behind;
}
