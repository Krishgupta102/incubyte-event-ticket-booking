import request from 'supertest';
import { expect, it } from 'vitest';
import { account, eventData } from './fixtures.js';
import { app, db } from './setup.js';

async function purchase() {
  const owner = await account();
  const event = await db.event.create({ data: eventData() });
  const { body } = await request(app).post('/api/events/' + event.id + '/book').set(owner).send({ tickets: 2 }).expect(201);
  return { owner, event, id: body.id as string, url: '/api/bookings/' + body.id + '/cancel' };
}

it('rejects cancellation by another account and after the event begins', async () => {
  const { owner, event, id, url } = await purchase();
  const stranger = await account('stranger@example.test');
  await request(app).post(url).set(stranger).expect(403);
  await db.event.update({ where: { id: event.id }, data: { startsAt: new Date() } });
  await request(app).post(url).set(owner).expect(409);
  expect(await db.booking.findUnique({ where: { id } })).toMatchObject({ status: 'CONFIRMED' });
  expect(await db.event.findUnique({ where: { id: event.id } })).toMatchObject({ availableSeats: 6 });
});

it('restores seats exactly once under concurrent cancellation and rejects subsequent attempts', async () => {
  const { owner, event, id, url } = await purchase();
  const cancel = () => request(app).post(url).set(owner);
  const results = await Promise.all([cancel(), cancel()]);
  expect(results.map(response => response.status).sort()).toEqual([200, 409]);
  await cancel().expect(409);
  const records = await db.booking.findMany({ where: { eventId: event.id } });
  expect(records).toMatchObject([{ id, tickets: 2, status: 'CANCELLED' }]);
  expect(await db.event.findUnique({ where: { id: event.id } })).toMatchObject({ availableSeats: 8 });
});

it('preserves history and allows timely cancellation after soft deletion', async () => {
  const { owner, event, id, url } = await purchase();
  const admin = await account('admin@example.test', true);
  await request(app).delete('/api/events/' + event.id).set(admin).expect(204);
  await request(app).get('/api/events').set(owner).expect(200, []);
  await request(app).post('/api/events/' + event.id + '/book').set(owner).send({ tickets: 1 }).expect(404);
  await request(app).post(url).set(owner).expect(200);
  const { body } = await request(app).get('/api/bookings/me').set(owner).expect(200);
  expect(body).toMatchObject([{ id, status: 'CANCELLED', event: { id: event.id, availableSeats: 8 } }]);
});

it('reserves capacity for tickets that could be restored by cancellation', async () => {
  const { owner, event, url } = await purchase();
  const admin = await account('admin@example.test', true);
  await request(app).post('/api/events/' + event.id + '/add-seats')
    .set(admin).send({ seats: 2_147_483_641 }).expect(409);
  await request(app).post(url).set(owner).expect(200);
  expect(await db.event.findUnique({ where: { id: event.id } })).toMatchObject({ availableSeats: 8 });
});
