import { PrismaClient } from '@prisma/client';
import { credentials } from '../src/auth.js';
import { hashPassword } from '../src/password.js';

const db = new PrismaClient();
try {
  const { email, password } = credentials.parse({
    email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD,
  });
  const passwordHash = await hashPassword(password);
  await db.user.upsert({
    where: { email }, create: { email, passwordHash, role: 'ADMIN' },
    update: { passwordHash, role: 'ADMIN' },
  });
  const samples = [
    { code: 'BLUE-NOTE', name: 'After Hours Jazz', venue: 'The Blue Room', category: 'Music', price: '28.00', availableSeats: 60 },
    { code: 'DESIGN-DAY', name: 'Design in the City', venue: 'Foundry Studio', category: 'Conference', price: '45.00', availableSeats: 32 },
    { code: 'NIGHT-SHOW', name: 'The Midnight Act', venue: 'Grand Union Theatre', category: 'Theatre', price: '34.50', availableSeats: 24 },
    { code: 'CITY-RUN', name: 'Riverside Relay', venue: 'Southbank Park', category: 'Sports', price: '18.00', availableSeats: 100 },
  ];
  for (const [index, event] of samples.entries()) {
    const startsAt = new Date(Date.now() + (7 + index * 4) * 86_400_000);
    startsAt.setUTCHours(18, 30, 0, 0);
    await db.event.upsert({ where: { code: event.code }, update: {}, create: { ...event, startsAt } });
  }
  console.log('Local administrator and sample events are ready.');
} finally {
  await db.$disconnect();
}
