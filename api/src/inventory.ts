import type { Event, Prisma } from '@prisma/client';

export async function lockEvent(tx: Prisma.TransactionClient, id: string) {
  const [event] = await tx.$queryRaw<Event[]>`
    SELECT * FROM "Event" WHERE id = ${id}::uuid FOR UPDATE
  `;
  return event;
}

export async function databaseTime(tx: Prisma.TransactionClient) {
  const [row] = await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`;
  return row.now;
}
