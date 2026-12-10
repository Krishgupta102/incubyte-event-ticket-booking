import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import App from './App';

const event = {
  id: 'event', code: 'JAZZ', name: 'After Hours Jazz', venue: 'The Blue Room',
  category: 'Music', startsAt: '2099-01-01T18:30:00Z', price: '28', availableSeats: 3,
};
const session = { token: 'example', user: { email: 'customer@example.test', role: 'USER' } };
const respond = (data: unknown, status = 200) => Response.json(data, { status });

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

it('registers, signs in, filters events, books two tickets and cancels from My bookings', async () => {
  let seats = 3;
  let cancelled = false;
  const fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
    if (url.endsWith('/register')) return respond(session.user, 201);
    if (url.endsWith('/login')) return respond(session);
    if (url.endsWith('/book')) {
      expect(JSON.parse(String(options?.body))).toEqual({ tickets: 2 });
      seats -= 2;
      return respond({}, 201);
    }
    if (url.endsWith('/cancel')) { cancelled = true; seats += 2; return respond({}); }
    if (url.endsWith('/me')) return respond([{
      id: 'order', tickets: 2, total: '56', status: cancelled ? 'CANCELLED' : 'CONFIRMED', event,
    }]);
    return respond([{ ...event, availableSeats: seats }]);
  });
  vi.stubGlobal('fetch', fetchMock);
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole('button', { name: 'Create account' }));
  await user.type(screen.getByLabelText('Email'), session.user.email);
  await user.type(screen.getByLabelText('Password'), 'example-strong-password');
  await user.click(screen.getByRole('button', { name: 'Register' }));
  await screen.findByRole('heading', { name: 'After Hours Jazz' });
  await user.type(screen.getByLabelText('Event name'), 'Jazz');
  await user.click(screen.getByRole('button', { name: 'Apply filters' }));
  expect(fetchMock.mock.calls.some(([url]) => url.includes('/search?name=Jazz'))).toBe(true);
  const card = within(screen.getByRole('article', { name: 'After Hours Jazz' }));
  await user.click(card.getByRole('button', { name: 'Book' }));
  await user.selectOptions(card.getByLabelText('Tickets'), '2');
  await user.click(card.getByRole('button', { name: 'Confirm booking' }));
  await screen.findByText('1 seat available');
  await user.click(screen.getByRole('button', { name: 'My bookings' }));
  await screen.findByText('Confirmed');
  await user.click(screen.getByRole('button', { name: 'Cancel booking' }));
  await screen.findByText('Cancelled');
  expect(screen.queryByRole('button', { name: 'Cancel booking' })).toBeNull();
});

it('surfaces an inventory conflict and refreshes to a disabled sold-out action', async () => {
  sessionStorage.setItem('outpost-session', JSON.stringify(session));
  let soldOut = false;
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.endsWith('/book')) {
      soldOut = true;
      return respond({ message: 'Not enough seats available' }, 409);
    }
    return respond([{ ...event, availableSeats: soldOut ? 0 : 3 }]);
  }));
  const user = userEvent.setup();
  render(<App />);
  await user.click(await screen.findByRole('button', { name: 'Book' }));
  await user.click(screen.getByRole('button', { name: 'Confirm booking' }));
  expect((await screen.findByRole('alert')).textContent).toContain('Not enough seats available');
  expect((await screen.findByRole('button', { name: 'Sold out' }) as HTMLButtonElement).disabled).toBe(true);
});
