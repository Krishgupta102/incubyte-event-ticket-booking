import express from 'express';
import type { PrismaClient } from '@prisma/client';

export function createApp(_db: PrismaClient, _jwtSecret: string) {
  void _db;
  void _jwtSecret;
  const app = express();
  app.use(express.json());
  app.use((_req, res) => { res.status(404).json({ message: 'Route not found' }); });
  return app;
}
