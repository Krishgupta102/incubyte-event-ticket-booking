import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, beforeEach } from 'vitest';
import { createApp } from '../src/app.js';

const url = process.env.TEST_DATABASE_URL;
if (!url || new URL(url).pathname !== '/ticket_test') {
  throw new Error('TEST_DATABASE_URL must point to an isolated ticket_test database');
}
export const db = new PrismaClient({ datasourceUrl: url });
export const app = createApp(db, 'random-test-only-key-at-least-32-characters');

beforeAll(async () => { await db.$connect(); });
beforeEach(async () => {
  await db.$transaction([db.booking.deleteMany(), db.event.deleteMany(), db.user.deleteMany()]);
});
afterAll(async () => { await db.$disconnect(); });
