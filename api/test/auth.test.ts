import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app, db } from './setup.js';

const credentials = { email: 'customer@example.test', password: 'correct-horse-battery' };

describe('authentication', () => {
  it('registers only regular users, stores a hash and rejects duplicate emails', async () => {
    const response = await request(app).post('/api/auth/register').send({ ...credentials, role: 'ADMIN' });
    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ email: credentials.email, role: 'USER' });
    expect(response.body).not.toHaveProperty('passwordHash');
    const user = await db.user.findUniqueOrThrow({ where: { email: credentials.email } });
    expect(user.passwordHash).not.toBe(credentials.password);
    expect((await request(app).post('/api/auth/register').send(credentials)).status).toBe(409);
  });

  it('validates registration and rejects wrong passwords', async () => {
    expect((await request(app).post('/api/auth/register').send({ email: 'bad', password: 'x' })).status).toBe(400);
    await request(app).post('/api/auth/register').send(credentials).expect(201);
    await request(app).post('/api/auth/login').send({ ...credentials, password: 'incorrect-password' }).expect(401);
    const response = await request(app).post('/api/auth/login').send(credentials).expect(200);
    expect(response.body.token).toEqual(expect.any(String));
    await request(app).get('/api/unregistered-route').expect(401);
    await request(app).get('/api/unregistered-route').set('Authorization', 'Bearer invalid').expect(401);
    await request(app).get('/api/unregistered-route').set('Authorization', 'Bearer ' + response.body.token).expect(404);
  });
});
