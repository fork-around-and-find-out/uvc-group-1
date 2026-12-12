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

export const TIME_ZONE = 'Europe/Amsterdam';

// The calendar date it is in CET at this moment, as midnight UTC of that date. Counting days on these dates
// keeps the clock and summer time out of it, and doesn't depend on the customer's own time zone.
function calendarDateInCet(moment: Date): Date {
	const parts = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(moment);
	const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)!.value);
	return new Date(Date.UTC(part('year'), part('month') - 1, part('day')));
}

const addDays = (date: Date, days: number) =>
	new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + days));

// Easter Sunday of a year (the anonymous Gregorian algorithm), as midnight UTC
function easterSunday(year: number): Date {
	const a = year % 19;
	const b = Math.floor(year / 100);
	const c = year % 100;
	const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
	const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
	const m = Math.floor((a + 11 * h + 22 * l) / 451);
	const n = h + l - 7 * m + 114;
	return new Date(Date.UTC(year, Math.floor(n / 31) - 1, (n % 31) + 1));
}

// US-040: the Dutch public holidays of a year that can fall on a weekday, as YYYY-MM-DD: the ones the
// Algemene termijnenwet lists (Easter Sunday and Whit Sunday are always Sundays). The same list as the webshop-service.
const holidaysByYear = new Map<number, Set<string>>();
export function publicHolidays(year: number): Set<string> {
	let holidays = holidaysByYear.get(year);
	if (!holidays) {
		const easter = easterSunday(year);
		const fromEaster = (days: number) => addDays(easter, days).toISOString().slice(0, 10);
		// King's Day is 27 April, or the 26th when the 27th is a Sunday
		const kingsDay = new Date(Date.UTC(year, 3, 27)).getUTCDay() === 0 ? '04-26' : '04-27';
		holidays = new Set([
			`${year}-01-01`, // New Year's Day
			fromEaster(1), // Easter Monday
			`${year}-${kingsDay}`, // King's Day
			`${year}-05-05`, // Liberation Day
			fromEaster(39), // Ascension Day
			fromEaster(50), // Whit Monday
			`${year}-12-25`, // Christmas Day
			`${year}-12-26` // Boxing Day
		]);
		holidaysByYear.set(year, holidays);
	}
	return holidays;
}

// Working days are Monday to Friday, except public holidays
function isWorkingDay(date: Date): boolean {
	const weekday = date.getUTCDay();
	return weekday !== 0 && weekday !== 6 && !publicHolidays(date.getUTCFullYear()).has(date.toISOString().slice(0, 10));
}

function addWorkingDays(date: Date, days: number): Date {
	let result = date;
	for (let added = 0; added < days; ) {
		result = addDays(result, 1);
		if (isWorkingDay(result)) added++;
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

// US-006: an order arrives when its slowest product does, so its delivery is the latest of its products' estimates
// (as the webshop-service decides it when the order is placed). null for an empty cart.
export function orderDelivery(estimates: DeliveryEstimate[]): Date | null {
	if (estimates.length === 0) return null;
	return new Date(Math.max(...estimates.map(({ date }) => date.getTime())));
}

// "Wednesday, 16 December 2026": in English (NFR8) and CET (NFR7)
export function formatDeliveryDate(date: Date) {
	return new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: TIME_ZONE }).format(date);
}
