// The estimated delivery time of a product at checkout (FR23, US-007), from how many are ordered and how many
// the warehouse has. The same rules as the webshop-service's DeliveryService
// (code/backend/webshop-service/src/services/DeliveryService.ts), without its busy periods.
import { shortageOf } from './stock.ts';

// NFR3: the standard legs, from order to delivery, take 5 working days
export const STANDARD_WORKING_DAYS = 5;
// FR32: restocking from Hong Kong takes 14 days plus 1 day processing in Hong Kong
export const RESTOCK_DAYS = 15;

export interface DeliveryEstimate {
	// The day the order should arrive, as a calendar date in CET (NFR7)
	date: Date;
	// True when the warehouse has too few (or its stock is unknown), so Hong Kong restocks it first
	includesRestock: boolean;
}

const TIME_ZONE = 'Europe/Amsterdam';

// The calendar date it is in CET at this moment, as midnight UTC of that date. Counting days on these dates
// keeps the clock and summer time out of it, and doesn't depend on the customer's own time zone.
function calendarDateInCet(moment: Date): Date {
	const parts = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(moment);
	const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)!.value);
	return new Date(Date.UTC(part('year'), part('month') - 1, part('day')));
}

const addDays = (date: Date, days: number) =>
	new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + days));

// Working days are Monday to Friday; whether public holidays count is not decided yet (US-040)
function addWorkingDays(date: Date, days: number): Date {
	let result = date;
	for (let added = 0; added < days; ) {
		result = addDays(result, 1);
		const weekday = result.getUTCDay();
		if (weekday !== 0 && weekday !== 6) added++;
	}
	return result;
}

// When `ordered` of a product arrive when ordered `now`, with `inStock` in the warehouse. Too few is decided like on the
// product page (shortageOf), but unknown stock (null) counts as too few here, so the webshop never promises a date it
// can't keep (US-007).
export function estimateDelivery(ordered: number, inStock: number | null, now = new Date()): DeliveryEstimate {
	const includesRestock = inStock === null || shortageOf(inStock, ordered) !== null;
	const orderDate = calendarDateInCet(now);
	const legsStart = includesRestock ? addDays(orderDate, RESTOCK_DAYS) : orderDate;
	return { date: addWorkingDays(legsStart, STANDARD_WORKING_DAYS), includesRestock };
}

// "Wednesday, 16 December 2026": in English (NFR8) and CET (NFR7)
export function formatDeliveryDate(date: Date) {
	return new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: TIME_ZONE }).format(date);
}
