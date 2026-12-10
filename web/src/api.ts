export interface TicketEvent {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  price: string;
  availableSeats: number;
  deletedAt: string | null;
}

export interface Booking {
  id: string;
  tickets: number;
  total: string;
  status: 'CONFIRMED' | 'CANCELLED';
  event: TicketEvent;
}

export interface Session {
  token: string;
  user: { email: string; role: 'USER' | 'ADMIN' };
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export async function api<T>(path: string, options: {
  token?: string; method?: string; data?: object; signal?: AbortSignal;
} = {}): Promise<T> {
  const response = await fetch('/api' + path, {
    method: options.method ?? 'GET',
    headers: {
      ...(options.token && { Authorization: 'Bearer ' + options.token }),
      ...(options.data && { 'Content-Type': 'application/json' }),
    },
    body: options.data && JSON.stringify(options.data),
    signal: options.signal,
  });
  if (response.status === 204) return undefined as T;
  const body = await response.json();
  if (!response.ok) {
    const issue = body.issues?.[0];
    const message = issue ? [issue.path.join(' '), issue.message].filter(Boolean).join(' · ') : body.message;
    throw new ApiError(message ?? 'The request failed', response.status);
  }
  return body as T;
}

export function errorMessage(error: unknown) {
  return error instanceof ApiError ? error.message : 'Unable to connect. Please try again.';
}

export function formatPrice(price: string) {
  // Keep decimal strings exact even when a booking total exceeds Number precision.
  const [whole, fraction = ''] = price.split('.');
  return '$' + BigInt(whole).toLocaleString('en-US') + '.' + fraction.padEnd(2, '0');
}

export const formatDate = (date: string) => new Intl.DateTimeFormat('en', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC',
}).format(new Date(date)) + ' UTC';
