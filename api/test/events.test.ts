import request from 'supertest';
import { expect, it } from 'vitest';
import { app, db } from './setup.js';
import { account, eventData } from './fixtures.js';

it('lets only admins create events, rejects duplicates and lists upcoming events', async () => {
  const [admin, customer] = await Promise.all([account('admin@example.test', true), account()]);
  await request(app).get('/api/events').expect(401);
  await request(app).post('/api/events').set(customer).send(eventData()).expect(403);
  await request(app).post('/api/events').set(admin).send(eventData({ availableSeats: -1 })).expect(400);
  const { body } = await request(app).post('/api/events').set(admin).send(eventData()).expect(201);
  await request(app).post('/api/events').set(admin).send(eventData()).expect(409);
  await db.event.create({ data: eventData({ code: 'PAST', startsAt: new Date(0) }) });
  const list = await request(app).get('/api/events').set(customer).expect(200);
  expect(list.body.map((event: { id: string }) => event.id)).toEqual([body.id]);
});

it('protects updates, deletion and seat additions and preserves inventory during event edits', async () => {
  const [admin, customer] = await Promise.all([account('admin@example.test', true), account()]);
  const first = await db.event.create({ data: eventData() });
  await db.event.create({ data: eventData({ code: 'OTHER' }) });
  const url = '/api/events/' + first.id;
  await request(app).put(url).set(customer).send({ name: 'New name' }).expect(403);
  await request(app).delete(url).set(customer).expect(403);
  await request(app).post(url + '/add-seats').set(customer).send({ seats: 1 }).expect(403);
  await request(app).put(url).set(admin).send({ code: 'OTHER' }).expect(409);
  await request(app).put(url).set(admin).send({ availableSeats: 2 }).expect(400);
  await request(app).post(url + '/add-seats').set(admin).send({ seats: 0 }).expect(400);
  await Promise.all([
    request(app).put(url).set(admin).send({ name: 'New name' }).expect(200),
    request(app).post(url + '/add-seats').set(admin).send({ seats: 2 }).expect(200),
  ]);
  expect(await db.event.findUnique({ where: { id: first.id } })).toMatchObject({ name: 'New name', availableSeats: 10 });
  await request(app).delete(url).set(admin).expect(204);
  expect((await db.event.findUniqueOrThrow({ where: { id: first.id } })).deletedAt).toBeInstanceOf(Date);
  await request(app).put(url).set(admin).send({ name: 'Deleted' }).expect(404);
  await request(app).post(url + '/add-seats').set(admin).send({ seats: 1 }).expect(404);
});
