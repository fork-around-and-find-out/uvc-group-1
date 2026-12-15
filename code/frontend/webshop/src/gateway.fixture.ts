// For the tests: a fake API gateway, so the pages' loads can be tested without the backend
import { vi } from 'vitest';
import { API_URL } from '#lib/api.ts';

// A fake fetch that stands in for the API gateway: each path (e.g. '/warehouse/stock') gets its own answer,
// any other path a 404, like the services give for something they don't have
export function fakeGateway(answers: Record<string, (init?: RequestInit) => Response | Promise<Response>>) {
	return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
		const answer = answers[String(input).slice(API_URL.length)];
		return answer ? answer(init) : Response.json({ error: { code: 'NOT_FOUND' } }, { status: 404 });
	});
}

export const answerWith = (data: unknown) => () => Response.json({ meta: {}, data });
export const answerStatus = (status: number) => () => Response.json({ error: { message: 'Failed' } }, { status });
export const unreachable = () => {
	throw new TypeError('Failed to fetch');
};
// Never answers; like a real fetch it gives up when the request is cancelled (e.g. by its time limit)
export const noAnswer = (init?: RequestInit) =>
	new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal?.reason)));

// Stands in for the warehouse requests' time limit (AbortSignal.timeout), so a test can make it run out
// straight away instead of waiting for it; fake timers don't reach AbortSignal.timeout
export function fakeStockTimeLimit() {
	const controller = new AbortController();
	const timeLimit = { ms: 0, runOut: () => controller.abort(new DOMException('The operation timed out', 'TimeoutError')) };
	vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
		timeLimit.ms = ms;
		return controller.signal;
	});
	return timeLimit;
}
