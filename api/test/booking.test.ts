import request from 'supertest';
import { expect, it } from 'vitest';
import { account, eventData } from './fixtures.js';
import { app, db } from './setup.js';

it('validates quantities and refuses sold-out, started and deleted events without changing seats', async () => {
  const auth = await account();
  const event = await db.event.create({ data: eventData({ availableSeats: 2 }) });
  const book = (tickets: unknown) => request(app).post('/api/events/' + event.id + '/book').set(auth).send({ tickets });
  for (const tickets of [0, -1, 1.5, '1', undefined]) await book(tickets).expect(400);
  await book(3).expect(409);
  await db.event.update({ where: { id: event.id }, data: { startsAt: new Date() } });
  await book(1).expect(409);
  await db.event.update({ where: { id: event.id }, data: { deletedAt: new Date() } });
  await book(1).expect(404);
  expect(await db.booking.count()).toBe(0);
  expect((await db.event.findUniqueOrThrow({ where: { id: event.id } })).availableSeats).toBe(2);
});

it('persists exact totals after price edits and shows bookings only to their owner', async () => {
  const [owner, stranger, admin] = await Promise.all([account(), account('other@example.test'), account('admin@example.test', true)]);
  const event = await db.event.create({ data: eventData({ price: '0.10' }) });
  const { body } = await request(app).post('/api/events/' + event.id + '/book').set(owner).send({ tickets: 3 }).expect(201);
  expect(body).toMatchObject({ tickets: 3, total: '0.3', status: 'CONFIRMED' });
  expect(body.bookedAt).toEqual(expect.any(String));
  await request(app).put('/api/events/' + event.id).set(admin).send({ price: '20.05' }).expect(200);
  const listing = await request(app).get('/api/bookings/me').set(owner).expect(200);
  expect(listing.body).toMatchObject([{ id: body.id, total: '0.3', event: { name: event.name, price: '20.05' } }]);
  await request(app).get('/api/bookings/me').set(stranger).expect(200, []);
  expect((await db.event.findUniqueOrThrow({ where: { id: event.id } })).availableSeats).toBe(5);
});

it('allows only one of two simultaneous requests for the last seats', async () => {
  const [first, second] = await Promise.all([account(), account('other@example.test')]);
  const event = await db.event.create({ data: eventData({ availableSeats: 2 }) });
  const responses = await Promise.all([first, second].map(auth =>
    request(app).post('/api/events/' + event.id + '/book').set(auth).send({ tickets: 2 })));
  expect(responses.map(response => response.status).sort()).toEqual([201, 409]);
  expect(await db.booking.findMany({ where: { eventId: event.id } })).toMatchObject([{ tickets: 2, status: 'CONFIRMED' }]);
  expect((await db.event.findUniqueOrThrow({ where: { id: event.id } })).availableSeats).toBe(0);
  const soldOut = await request(app).post('/api/events/' + event.id + '/book').set(first).send({ tickets: 1 });
  expect(soldOut.body.message).toBe('Not enough seats available');
});

it('rolls inventory back if the insert fails', async () => {
  const auth = await account();
  const event = await db.event.create({ data: eventData() });
  await db.$executeRawUnsafe('ALTER TABLE "Booking" ADD CONSTRAINT "test_reject_insert" CHECK (false)');
  try {
    await request(app).post('/api/events/' + event.id + '/book').set(auth).send({ tickets: 1 }).expect(500);
    expect((await db.event.findUniqueOrThrow({ where: { id: event.id } })).availableSeats).toBe(8);
    expect(await db.booking.count()).toBe(0);
  } finally {
    await db.$executeRawUnsafe('ALTER TABLE "Booking" DROP CONSTRAINT "test_reject_insert"');
  }
});
