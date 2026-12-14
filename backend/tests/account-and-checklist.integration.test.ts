import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/app';
import { connectDatabase } from '../src/config/database';
import { Project } from '../src/models/Project';
import { Task } from '../src/models/Task';
import { User } from '../src/models/User';
import { Activity } from '../src/models/Activity';
import { Workspace } from '../src/models/Workspace';

describe('Account management and task labels/checklist', () => {
  const email = `acct.${Date.now()}@example.com`;
  let token = '';
  let workspaceId = '';

  beforeAll(async () => {
    await connectDatabase();
    await request(app).post('/api/auth/register').send({ name: 'Acct User', email, password: 'Password123' });
    const login = await request(app).post('/api/auth/login').send({ email, password: 'Password123' });
    token = login.body.data.accessToken;
  });

  afterAll(async () => {
    if (workspaceId) {
      await Promise.all([
        Task.deleteMany({ workspace: workspaceId }),
        Project.deleteMany({ workspace: workspaceId }),
        Activity.deleteMany({ workspace: workspaceId }),
        Workspace.deleteMany({ _id: workspaceId }),
      ]);
    }
    await User.deleteMany({ email });
    await mongoose.disconnect();
  });

  it('updates the profile name and validates input', async () => {
    const bad = await request(app).patch('/api/auth/me').set('Authorization', `Bearer ${token}`).send({ name: 'x' });
    expect(bad.status).toBe(400);

    const ok = await request(app).patch('/api/auth/me').set('Authorization', `Bearer ${token}`).send({ name: 'Renamed User' });
    expect(ok.status).toBe(200);
    expect(ok.body.data.user.name).toBe('Renamed User');
  });

  it('changes the password only with the correct current password', async () => {
    const wrong = await request(app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'WrongPass123', newPassword: 'NewPassword456' });
    expect(wrong.status).toBe(400);

    const ok = await request(app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'Password123', newPassword: 'NewPassword456' });
    expect(ok.status).toBe(200);

    const oldLogin = await request(app).post('/api/auth/login').send({ email, password: 'Password123' });
    expect(oldLogin.status).toBe(401);
    const newLogin = await request(app).post('/api/auth/login').send({ email, password: 'NewPassword456' });
    expect(newLogin.status).toBe(200);
  });

  it('stores normalized labels and a checklist on tasks', async () => {
    const auth = { Authorization: `Bearer ${token}` };
    const ws = await request(app).post('/api/workspaces').set(auth).send({ name: 'Checklist WS' });
    workspaceId = ws.body.data.workspace.id;
    const proj = await request(app).post(`/api/workspaces/${workspaceId}/projects`).set(auth).send({ name: 'Proj' });
    const projectId = proj.body.data.project.id;

    const created = await request(app)
      .post(`/api/projects/${projectId}/tasks`)
      .set(auth)
      .send({ title: 'Ship it', labels: ['Bug', 'bug', 'Frontend'], checklist: [{ text: 'Write code' }] });
    expect(created.status).toBe(201);
    expect(created.body.data.task.labels).toEqual(['bug', 'frontend']);
    expect(created.body.data.task.checklist[0]).toMatchObject({ text: 'Write code', done: false });

    const taskId = created.body.data.task.id;
    const itemId = created.body.data.task.checklist[0].id;
    const updated = await request(app)
      .patch(`/api/tasks/${taskId}`)
      .set(auth)
      .send({ checklist: [{ id: itemId, text: 'Write code', done: true }, { text: 'Review', done: false }] });
    expect(updated.status).toBe(200);
    expect(updated.body.data.task.checklist).toHaveLength(2);
    expect(updated.body.data.task.checklist[0].id).toBe(itemId);
    expect(updated.body.data.task.checklist[0].done).toBe(true);

    const tooMany = await request(app)
      .patch(`/api/tasks/${taskId}`)
      .set(auth)
      .send({ labels: Array.from({ length: 11 }, (_, i) => `l${i}`) });
    expect(tooMany.status).toBe(400);
  });
});
