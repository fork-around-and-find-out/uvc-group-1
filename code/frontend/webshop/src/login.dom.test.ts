// Logging in as a customer or as staff on the login page, clicking and typing like they do. A .dom.test.ts file runs
// in jsdom (see vite.config.ts).
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { goto, page } = vi.hoisted(() => ({ goto: vi.fn(), page: { url: new URL('http://localhost/login') } }));
vi.mock('$app/navigation', () => ({ goto }));
vi.mock('$app/state', () => ({ page }));

import { API_URL } from '#lib/api.ts';
import { endSession, endStaffSession, session } from '#lib/session.svelte.ts';
import Login from './routes/login/+page.svelte';
import { answerWith, fakeGateway } from './gateway.fixture.ts';
import { customer } from './orders.fixture.ts';

const authAnswer = (role: string) => () => Response.json({ token: 'a-token', user: { id: 2, email: 'staff@example.com', role } });

// The login page at this address, with a fake gateway behind it, ready to log in
function openLogin(search = '', answers: Parameters<typeof fakeGateway>[0] = {}) {
	page.url = new URL(`http://localhost/login${search}`);
	const gateway = fakeGateway({ '/webshop/customers/login': answerWith(customer), '/auth/login': authAnswer('STAFF'), ...answers });
	vi.stubGlobal('fetch', gateway);
	const user = userEvent.setup();
	render(Login);
	const option = (name: string) => screen.getByRole('radio', { name }) as HTMLInputElement;
	const logIn = async () => {
		await user.type(screen.getByLabelText('Email'), 'someone@example.com');
		await user.type(screen.getByLabelText('Password'), 'supersecret1');
		await user.click(screen.getByRole('button', { name: 'Log in' }));
	};
	const asked = () => gateway.mock.calls.map(([url]) => String(url).slice(API_URL.length));
	return { user, option, logIn, asked };
}

beforeEach(() => {
	endSession();
	endStaffSession();
	goto.mockClear();
});
afterEach(() => vi.unstubAllGlobals());

describe('The login page', () => {
	it('logs in as a customer unless staff is chosen, and goes back to the page that asked for it', async () => {
		const { option, logIn, asked } = openLogin('?next=/checkout');
		expect(option('Customer').checked).toBe(true);
		expect(screen.getByRole('link', { name: 'Register' }).getAttribute('href')).toBe('/register?next=/checkout');
		await logIn();
		expect(asked()).toEqual(['/webshop/customers/login']);
		expect(session.customer).toEqual(customer);
		expect(session.staff).toBeNull();
		expect(goto).toHaveBeenCalledWith('/checkout');
	});

	it('logs in as staff once that is chosen, at the auth-service, and goes to the staff page', async () => {
		const { user, option, logIn, asked } = openLogin();
		await user.click(option('Staff'));
		// Staff can't register themselves
		expect(screen.queryByRole('link', { name: 'Register' })).toBeNull();
		await logIn();
		expect(asked()).toEqual(['/auth/login']);
		expect(session.staff).toEqual({ email: 'staff@example.com', token: 'a-token' });
		expect(session.customer).toBeNull();
		expect(goto).toHaveBeenCalledWith('/staff');
	});

	it('opens with staff chosen for someone the staff page sent here', () => {
		const { option } = openLogin('?as=staff');
		expect(option('Staff').checked).toBe(true);
		expect(option('Customer').checked).toBe(false);
	});

	it('refuses an account that is not staff, until the customer option is chosen', async () => {
		const { user, option, logIn } = openLogin('?as=staff', { '/auth/login': authAnswer('USER') });
		await logIn();
		expect(screen.getByRole('alert').textContent).toBe('This account is not a staff account');
		expect(session.staff).toBeNull();
		expect(goto).not.toHaveBeenCalled();

		await user.click(option('Customer'));
		expect(screen.queryByRole('alert')).toBeNull();
	});
});
