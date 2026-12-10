import { Prisma, type PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { adminOnly } from './auth.js';
import { HttpError } from './http.js';
import { lockEvent } from './inventory.js';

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

const filters = z.strictObject({
  name: label.optional(), venue: label.optional(), category: label.optional(),
  from: timestamp.optional(), to: timestamp.optional(),
  minPrice: money.optional(), maxPrice: money.optional(),
}).refine(query => !query.from || !query.to || query.from <= query.to, 'Invalid date range')
  .refine(query => !query.minPrice || !query.maxPrice ||
    new Prisma.Decimal(query.minPrice).lte(query.maxPrice), 'Invalid price range');

function textFilter(contains?: string): Prisma.StringFilter | undefined {
  if (!contains) return undefined;
  const escaped = contains.replace(/[\\%_]/g, character => '\\' + character);
  return { contains: escaped, mode: 'insensitive' };
}

function upcomingWhere(query: z.infer<typeof filters> = {}): Prisma.EventWhereInput {
  return {
    deletedAt: null,
    startsAt: { gt: new Date(), gte: query.from, lte: query.to },
    name: textFilter(query.name), venue: textFilter(query.venue),
    category: textFilter(query.category),
    price: { gte: query.minPrice, lte: query.maxPrice },
  };
}

export function eventRoutes(db: PrismaClient) {
  const router = Router();
  const list = (query?: z.infer<typeof filters>) => db.event.findMany({
    where: upcomingWhere(query), orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
  });
  router.get('/', async (_req, res) => { res.json(await list()); });
  router.get('/search', async (req, res) => { res.json(await list(filters.parse(req.query))); });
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
    const updated = await db.$transaction(async tx => {
      const event = await lockEvent(tx, id);
      if (!event || event.deletedAt) throw new HttpError(404, 'Event not found');
      const confirmed = await tx.booking.aggregate({
        where: { eventId: id, status: 'CONFIRMED' }, _sum: { tickets: true },
      });
      if (event.availableSeats + (confirmed._sum.tickets ?? 0) + seats > maxSeats) {
        throw new HttpError(409, 'Seat limit exceeded');
      }
      return tx.event.update({ where: { id }, data: { availableSeats: { increment: seats } } });
    });
    res.json(updated);
  });
  return router;
}
