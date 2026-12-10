import request from 'supertest';
import { expect, it } from 'vitest';
import { account, eventData } from './fixtures.js';
import { app, db } from './setup.js';

it('combines discovery filters, applies inclusive price bounds, and excludes hidden and started events', async () => {
  const auth = await account();
  const data = eventData();
  await db.event.createMany({ data: [
    data,
    { ...data, code: 'A', name: 'Other' },
    { ...data, code: 'B', venue: 'Other' },
    { ...data, code: 'C', category: 'Other' },
    { ...data, code: 'D', price: '19.94' },
    { ...data, code: 'E', startsAt: new Date(Date.now() + 172_800_000) },
    { ...data, code: 'F', startsAt: new Date(0) },
    { ...data, code: 'G', deletedAt: new Date() },
  ] });
  const { body } = await request(app).get('/api/events/search').set(auth).query({
    name: 'JAZZ', venue: 'harbour', category: 'music', from: new Date().toISOString(),
    to: data.startsAt, minPrice: '19.95', maxPrice: '19.95',
  }).expect(200);
  expect(body.map((event: { code: string }) => event.code)).toEqual([data.code]);
});

it('rejects malformed and inverted ranges', async () => {
  const auth = await account();
  const search = () => request(app).get('/api/events/search').set(auth);
  await search().query({ from: 'yesterday' }).expect(400);
  await search().query({ minPrice: '20', maxPrice: '10' }).expect(400);
  await search().query({ from: '2030-01-02T00:00:00Z', to: '2030-01-01T00:00:00Z' }).expect(400);
});
