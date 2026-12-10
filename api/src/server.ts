import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { createApp } from './app.js';

const config = z.object({
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  API_HOST: z.string().default('127.0.0.1'),
}).parse(process.env);

const db = new PrismaClient();
await db.$connect();
const server = createApp(db, config.JWT_SECRET).listen(config.PORT, config.API_HOST, () => {
  console.log('API listening on http://' + config.API_HOST + ':' + config.PORT);
});

function shutdown() {
  server.close(() => { void db.$disconnect(); });
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
