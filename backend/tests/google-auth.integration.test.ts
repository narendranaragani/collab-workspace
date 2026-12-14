import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  process.env.GOOGLE_CLIENT_ID = 'test-client-id.apps.googleusercontent.com';
  return { verifyIdToken: vi.fn() };
});

vi.mock('google-auth-library', () => ({
  OAuth2Client: class {
    verifyIdToken = mocks.verifyIdToken;
  },
}));

import app from '../src/app';
import { connectDatabase } from '../src/config/database';
import { User } from '../src/models/User';

const claims = (overrides: Record<string, unknown> = {}) => ({
  getPayload: () => ({
    sub: `sub-${runId}`,
    email: googleEmail,
    email_verified: true,
    name: 'Grace Hopper',
    picture: 'https://example.com/a.png',
    ...overrides,
  }),
});

const runId = Date.now();
const googleEmail = `google.user.${runId}@example.com`;
const linkEmail = `link.user.${runId}@example.com`;
const fakeCredential = 'x'.repeat(40);

describe('Google sign-in', () => {
  beforeAll(async () => {
    await connectDatabase();
  });

  beforeEach(() => {
    mocks.verifyIdToken.mockReset();
  });

  afterAll(async () => {
    await User.deleteMany({ email: { $in: [googleEmail, linkEmail] } });
    await mongoose.disconnect();
  });

  it('rejects an invalid credential', async () => {
    mocks.verifyIdToken.mockRejectedValue(new Error('bad token'));
    const res = await request(app).post('/api/auth/google').send({ credential: fakeCredential });
    expect(res.status).toBe(401);
  });

  it('rejects an unverified Google email', async () => {
    mocks.verifyIdToken.mockResolvedValue(claims({ email_verified: false }));
    const res = await request(app).post('/api/auth/google').send({ credential: fakeCredential });
    expect(res.status).toBe(403);
  });

  it('creates a user on first sign-in and reuses it afterwards', async () => {
    mocks.verifyIdToken.mockResolvedValue(claims());
    const first = await request(app).post('/api/auth/google').send({ credential: fakeCredential });
    expect(first.status).toBe(200);
    expect(first.body.data.user).toMatchObject({ email: googleEmail, name: 'Grace Hopper', hasPassword: false });
    expect(first.body.data.accessToken).toBeTruthy();

    const second = await request(app).post('/api/auth/google').send({ credential: fakeCredential });
    expect(second.body.data.user.id).toBe(first.body.data.user.id);
    expect(await User.countDocuments({ email: googleEmail })).toBe(1);

    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${first.body.data.accessToken}`);
    expect(me.status).toBe(200);

    // Google-only accounts cannot use the password endpoints
    const pw = await request(app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${first.body.data.accessToken}`)
      .send({ currentPassword: 'whatever1', newPassword: 'another-pass1' });
    expect(pw.status).toBe(400);
    const login = await request(app).post('/api/auth/login').send({ email: googleEmail, password: 'whatever1' });
    expect(login.status).toBe(400);

    // Profile edits still work for Google-only users
    const rename = await request(app)
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${first.body.data.accessToken}`)
      .send({ name: 'Grace H.' });
    expect(rename.status).toBe(200);
  });

  it('links Google to an existing email/password account', async () => {
    await request(app).post('/api/auth/register').send({ name: 'Linker', email: linkEmail, password: 'Password123' });
    mocks.verifyIdToken.mockResolvedValue(claims({ sub: `link-${runId}`, email: linkEmail }));
    const res = await request(app).post('/api/auth/google').send({ credential: fakeCredential });
    expect(res.status).toBe(200);
    expect(res.body.data.user.hasPassword).toBe(true);
    expect(await User.countDocuments({ email: linkEmail })).toBe(1);

    const stillWorks = await request(app).post('/api/auth/login').send({ email: linkEmail, password: 'Password123' });
    expect(stillWorks.status).toBe(200);
  });
});
