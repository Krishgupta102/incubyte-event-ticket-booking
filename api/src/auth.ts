import type { PrismaClient, Role } from '@prisma/client';
import { Router, type RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { HttpError } from './http.js';
import { hashPassword, matchesPassword } from './password.js';

export const credentials = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  password: z.string().min(12).max(128),
});
const publicFields = { id: true, email: true, role: true } as const;

declare global {
  namespace Express {
    interface Request {
      user: { id: string; role: Role };
    }
  }
}

export function authRoutes(db: PrismaClient, secret: string) {
  const router = Router();
  router.post('/register', async (req, res) => {
    const { email, password } = credentials.parse(req.body);
    const user = await db.user.create({
      data: { email, passwordHash: await hashPassword(password) }, select: publicFields,
    });
    res.status(201).json(user);
  });
  router.post('/login', async (req, res) => {
    const { email, password } = credentials.parse(req.body);
    const user = await db.user.findUnique({ where: { email } });
    if (!await matchesPassword(password, user?.passwordHash) || !user) {
      throw new HttpError(401, 'Invalid email or password');
    }
    const token = jwt.sign({}, secret, { subject: user.id, expiresIn: '2h', algorithm: 'HS256' });
    res.json({ token, user: { id: user.id, email: user.email, role: user.role } });
  });
  return router;
}

export function authenticate(db: PrismaClient, secret: string): RequestHandler {
  return async (req, _res, next) => {
    const token = /^Bearer (\S+)$/i.exec(req.get('authorization') ?? '')?.[1];
    if (!token) throw new HttpError(401, 'Bearer token required');
    let subject: string | undefined;
    try {
      const claims = jwt.verify(token, secret, { algorithms: ['HS256'] });
      if (typeof claims !== 'string') subject = claims.sub;
    } catch {
      throw new HttpError(401, 'Invalid or expired token');
    }
    if (!z.uuid().safeParse(subject).success) throw new HttpError(401, 'Invalid token subject');
    const user = await db.user.findUnique({ where: { id: subject }, select: publicFields });
    if (!user) throw new HttpError(401, 'Account no longer exists');
    req.user = user;
    next();
  };
}

export const adminOnly: RequestHandler = (req, _res, next) => {
  if (req.user.role !== 'ADMIN') throw new HttpError(403, 'Administrator access required');
  next();
};
