import { Prisma } from '@prisma/client';
import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
  // Express identifies error middleware by its four arguments.
  void _next;
  if (error instanceof HttpError) {
    res.status(error.status).json({ message: error.message });
  } else if (error instanceof ZodError) {
    res.status(400).json({ message: 'Invalid input', issues: error.issues });
  } else if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    const field = Array.isArray(error.meta?.target) ? error.meta.target[0] : null;
    res.status(409).json({ message: field === 'email' ? 'Email is already registered' : 'Event code already exists' });
  } else if (error.status === 400 && error.type === 'entity.parse.failed') {
    res.status(400).json({ message: 'Invalid JSON' });
  } else if (error.status === 413) {
    res.status(413).json({ message: 'Request body is too large' });
  } else {
    console.error(error);
    res.status(500).json({ message: 'Internal server error' });
  }
};
