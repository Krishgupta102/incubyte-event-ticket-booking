import request from 'supertest';
import { app, db } from './setup.js';

export function eventData(overrides = {}) {
  return {
    code: 'JAZZ-01', name: 'Midnight Jazz', venue: 'Harbour Hall', category: 'Music',
    startsAt: new Date(Date.now() + 86_400_000).toISOString(), price: '19.95', availableSeats: 8,
    ...overrides,
  };
}

export async function account(email = 'customer@example.test', admin = false) {
  const credentials = { email, password: 'realistic-test-password' };
  await request(app).post('/api/auth/register').send(credentials).expect(201);
  if (admin) await db.user.update({ where: { email }, data: { role: 'ADMIN' } });
  const { body } = await request(app).post('/api/auth/login').send(credentials).expect(200);
  return { Authorization: 'Bearer ' + body.token };
}
