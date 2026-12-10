import express from 'express';
import type { PrismaClient } from '@prisma/client';
import { authenticate, authRoutes } from './auth.js';
import { handleError } from './http.js';
import { eventRoutes } from './events.js';

export function createApp(db: PrismaClient, jwtSecret: string) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));
  app.use('/api/auth', authRoutes(db, jwtSecret));
  app.use('/api', authenticate(db, jwtSecret));
  app.use('/api/events', eventRoutes(db));
  app.use((_req, res) => { res.status(404).json({ message: 'Route not found' }); });
  app.use(handleError);
  return app;
}
