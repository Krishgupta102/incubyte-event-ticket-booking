import type { PrismaClient } from '@prisma/client';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { HttpError } from './http.js';
import { databaseTime, lockEvent } from './inventory.js';

const quantity = z.strictObject({ tickets: z.number().int().min(1).max(2_147_483_647) });

export function bookTickets(db: PrismaClient): RequestHandler {
  return async (req, res) => {
    const eventId = z.uuid().parse(req.params.id);
    const { tickets } = quantity.parse(req.body);
    const booking = await db.$transaction(async tx => {
      const event = await lockEvent(tx, eventId);
      if (!event || event.deletedAt) throw new HttpError(404, 'Event not found');
      const bookedAt = await databaseTime(tx);
      if (event.startsAt <= bookedAt) throw new HttpError(409, 'Event has already started');
      if (event.availableSeats < tickets) throw new HttpError(409, 'Not enough seats available');
      await tx.event.update({ where: { id: eventId }, data: { availableSeats: { decrement: tickets } } });
      return tx.booking.create({
        data: { userId: req.user.id, eventId, tickets, total: event.price.times(tickets), bookedAt },
      });
    });
    res.status(201).json(booking);
  };
}

export function bookingRoutes(db: PrismaClient) {
  const router = Router();
  router.get('/me', async (req, res) => {
    res.json(await db.booking.findMany({
      where: { userId: req.user.id }, include: { event: true },
      orderBy: [{ bookedAt: 'desc' }, { id: 'asc' }],
    }));
  });
  router.post('/:id/cancel', async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    const booking = await db.$transaction(async tx => {
      const original = await tx.booking.findUnique({ where: { id } });
      if (!original) throw new HttpError(404, 'Booking not found');
      if (original.userId !== req.user.id) throw new HttpError(403, 'Only the booking owner can cancel');
      // Inventory changes acquire the event lock first, including cancellation.
      const event = await lockEvent(tx, original.eventId);
      if (event.startsAt <= await databaseTime(tx)) throw new HttpError(409, 'Event has already started');
      const { count } = await tx.booking.updateMany({
        where: { id, status: 'CONFIRMED' }, data: { status: 'CANCELLED' },
      });
      if (!count) throw new HttpError(409, 'Booking is already cancelled');
      await tx.event.update({
        where: { id: event.id }, data: { availableSeats: { increment: original.tickets } },
      });
      return tx.booking.findUniqueOrThrow({ where: { id }, include: { event: true } });
    });
    res.json(booking);
  });
  return router;
}
