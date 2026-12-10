import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { adminOnly } from './auth.js';
import { HttpError } from './http.js';

export const maxSeats = 2_147_483_647;
export const timestamp = z.iso.datetime({ offset: true }).transform(value => new Date(value));
export const money = z.union([z.string(), z.number()]).transform(String)
  .pipe(z.string().regex(/^\d{1,10}(\.\d{1,2})?$/, 'Use a nonnegative price with up to two decimal places'));
const label = z.string().trim().min(1).max(120);
const details = z.strictObject({
  code: z.string().trim().min(1).max(40).toUpperCase(),
  name: label, venue: label, category: label, startsAt: timestamp, price: money,
});
const create = details.extend({ availableSeats: z.number().int().min(0).max(maxSeats) });
const update = details.partial().refine(value => Object.keys(value).length > 0, 'Supply at least one field');
const add = z.strictObject({ seats: z.number().int().min(1).max(maxSeats) });

export function eventRoutes(db: PrismaClient) {
  const router = Router();
  router.get('/', async (_req, res) => {
    res.json(await db.event.findMany({
      where: { deletedAt: null, startsAt: { gt: new Date() } },
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
    }));
  });
  router.post('/', adminOnly, async (req, res) => {
    res.status(201).json(await db.event.create({ data: create.parse(req.body) }));
  });
  router.put('/:id', adminOnly, async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    const events = await db.event.updateManyAndReturn({
      where: { id, deletedAt: null }, data: update.parse(req.body),
    });
    if (!events.length) throw new HttpError(404, 'Event not found');
    res.json(events[0]);
  });
  router.delete('/:id', adminOnly, async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    const { count } = await db.event.updateMany({
      where: { id, deletedAt: null }, data: { deletedAt: new Date() },
    });
    if (!count) throw new HttpError(404, 'Event not found');
    res.sendStatus(204);
  });
  router.post('/:id/add-seats', adminOnly, async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    const { seats } = add.parse(req.body);
    const events = await db.event.updateManyAndReturn({
      where: { id, deletedAt: null, availableSeats: { lte: maxSeats - seats } },
      data: { availableSeats: { increment: seats } },
    });
    if (!events.length) {
      if (await db.event.findFirst({ where: { id, deletedAt: null } })) {
        throw new HttpError(409, 'Seat limit exceeded');
      }
      throw new HttpError(404, 'Event not found');
    }
    res.json(events[0]);
  });
  return router;
}
