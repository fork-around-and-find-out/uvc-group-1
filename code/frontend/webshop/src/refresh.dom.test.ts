// An open order page or My orders asks the webshop-service again now and then, so DHL picking the order up or
// delivering it shows without a reload. A .dom.test.ts file runs in jsdom (see vite.config.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { REFRESH_MS, isNewer, keepFresh } from '#lib/refresh.ts';

let visibility: DocumentVisibilityState = 'visible';
const switchTab = (state: DocumentVisibilityState) => {
	visibility = state;
	document.dispatchEvent(new Event('visibilitychange'));
};

beforeEach(() => {
	vi.useFakeTimers();
	visibility = 'visible';
	vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
});

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe('Keeping an open page up to date', () => {
	it('asks again every 10 seconds until the page closes', async () => {
		const refresh = vi.fn().mockResolvedValue(undefined);
		const stop = keepFresh(refresh);
		expect(REFRESH_MS).toBe(10_000);
		await vi.advanceTimersByTimeAsync(REFRESH_MS * 2);
		expect(refresh).toHaveBeenCalledTimes(2);

		stop();
		await vi.advanceTimersByTimeAsync(REFRESH_MS * 2);
		switchTab('visible');
		expect(refresh).toHaveBeenCalledTimes(2);
	});

	it('waits while the tab is hidden, and asks straight away when the customer comes back', async () => {
		const refresh = vi.fn().mockResolvedValue(undefined);
		const stop = keepFresh(refresh);
		switchTab('hidden');
		await vi.advanceTimersByTimeAsync(REFRESH_MS * 3);
		expect(refresh).not.toHaveBeenCalled();

		switchTab('visible');
		expect(refresh).toHaveBeenCalledTimes(1);
		stop();
	});

	it('keeps going after a refresh fails, and never runs two at once', async () => {
		let finish: () => void = () => {};
		const refresh = vi
			.fn()
			.mockRejectedValueOnce(new Error('The webshop-service could not be reached'))
			.mockImplementationOnce(() => new Promise<void>((resolve) => (finish = resolve)))
			.mockResolvedValue(undefined);
		const stop = keepFresh(refresh);
		await vi.advanceTimersByTimeAsync(REFRESH_MS); // fails
		await vi.advanceTimersByTimeAsync(REFRESH_MS); // starts and hangs
		await vi.advanceTimersByTimeAsync(REFRESH_MS * 2); // skipped while the one before still runs
		expect(refresh).toHaveBeenCalledTimes(2);

		finish();
		await vi.advanceTimersByTimeAsync(REFRESH_MS);
		expect(refresh).toHaveBeenCalledTimes(3);
		stop();
	});

	it('only takes an order that is at least as new as the one shown', () => {
		const shown = { updatedAt: '2026-12-14T10:00:05.000Z' };
		expect(isNewer({ updatedAt: '2026-12-14T10:00:05.000Z' }, shown)).toBe(true);
		expect(isNewer({ updatedAt: '2026-12-14T10:03:00.000Z' }, shown)).toBe(true);
		expect(isNewer({ updatedAt: '2026-12-14T09:59:00.000Z' }, shown)).toBe(false);
	});
});
