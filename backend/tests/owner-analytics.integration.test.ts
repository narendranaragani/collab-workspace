import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/app';
import { connectDatabase } from '../src/config/database';
import { Task } from '../src/models/Task';
import { User } from '../src/models/User';

interface TestUser {
  id: string;
  token: string;
}

const DAY = 86_400_000;
const iso = (offsetDays: number) => new Date(Date.now() + offsetDays * DAY).toISOString();

const register = async (name: string, email: string): Promise<TestUser> => {
  await request(app).post('/api/auth/register').send({ name, email, password: 'Password123' });
  const res = await request(app).post('/api/auth/login').send({ email, password: 'Password123' });
  expect(res.status).toBe(200);
  return { id: res.body.data.user.id, token: res.body.data.accessToken };
};

const api = (u: TestUser) => ({
  get: (url: string) => request(app).get(`/api${url}`).set('Authorization', `Bearer ${u.token}`),
  post: (url: string) => request(app).post(`/api${url}`).set('Authorization', `Bearer ${u.token}`),
  patch: (url: string) => request(app).patch(`/api${url}`).set('Authorization', `Bearer ${u.token}`),
  delete: (url: string) => request(app).delete(`/api${url}`).set('Authorization', `Bearer ${u.token}`),
});

describe('Global owner analytics', () => {
  const suffix = Date.now();
  const emails = {
    owner: `an.owner.${suffix}@example.com`,
    admin: `an.admin.${suffix}@example.com`,
    member: `an.member.${suffix}@example.com`,
    other: `an.other.${suffix}@example.com`,
  };
  let owner: TestUser;
  let admin: TestUser;
  let member: TestUser;
  let other: TestUser;
  let ws1 = '';
  let ws2 = '';
  let ws3 = '';
  let p1 = '';
  let p2 = '';
  let p3 = '';
  let p4Other = '';
  const taskIds: Record<string, string> = {};

  const mkTask = async (
    user: TestUser,
    key: string,
    projectId: string,
    body: Record<string, unknown>
  ) => {
    const res = await api(user).post(`/projects/${projectId}/tasks`).send({ title: `Task ${key}`, ...body });
    expect(res.status).toBe(201);
    taskIds[key] = res.body.data.task.id;
  };

  const overview = (u: TestUser, qs = '') => api(u).get(`/analytics/owner${qs}`);

  beforeAll(async () => {
    await connectDatabase();
    await User.deleteMany({ email: { $in: Object.values(emails) } });
    owner = await register('An Owner', emails.owner);
    admin = await register('An Admin', emails.admin);
    member = await register('An Member', emails.member);
    other = await register('An Other', emails.other);

    ws1 = (await api(owner).post('/workspaces').send({ name: 'Alpha' })).body.data.workspace.id;
    ws2 = (await api(owner).post('/workspaces').send({ name: 'Beta' })).body.data.workspace.id;
    ws3 = (await api(other).post('/workspaces').send({ name: 'Foreign' })).body.data.workspace.id;

    for (const [user, email, role] of [
      [admin, emails.admin, 'admin'],
      [member, emails.member, 'member'],
    ] as const) {
      const inv = await api(owner).post(`/workspaces/${ws1}/invitations`).send({ email, role });
      await api(user).post(`/invitations/id/${inv.body.data.invitation.id}/accept`);
    }

    p1 = (await api(owner).post(`/workspaces/${ws1}/projects`).send({ name: 'P1' })).body.data.project.id;
    p2 = (await api(owner).post(`/workspaces/${ws1}/projects`).send({ name: 'P2' })).body.data.project.id;
    p3 = (await api(owner).post(`/workspaces/${ws2}/projects`).send({ name: 'P3' })).body.data.project.id;
    p4Other = (await api(other).post(`/workspaces/${ws3}/projects`).send({ name: 'Foreign P' })).body.data
      .project.id;
    await api(other).post(`/projects/${p4Other}/tasks`).send({ title: 'Foreign task' });

    // P1: done(A), in_progress(A), todo overdue(M), todo upcoming (unassigned)
    await mkTask(owner, 't1', p1, { assignedTo: admin.id, status: 'done' });
    await mkTask(owner, 't2', p1, { assignedTo: admin.id, status: 'in_progress' });
    await mkTask(owner, 't3', p1, { assignedTo: member.id, dueDate: iso(-1) });
    await mkTask(owner, 't4', p1, { dueDate: iso(3) });
    // P2: done(M) [backdated 40 days later], review(M)
    await mkTask(owner, 't5', p2, { assignedTo: member.id, status: 'done' });
    await mkTask(owner, 't6', p2, { assignedTo: member.id, status: 'review' });
    // P3 (workspace 2): todo overdue(owner), done(owner)
    await mkTask(owner, 't7', p3, { assignedTo: owner.id, dueDate: iso(-2) });
    await mkTask(owner, 't8', p3, { assignedTo: owner.id, status: 'done' });

    // Make t5 an old task: created and completed 40 days ago.
    await Task.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(taskIds.t5) },
      { $set: { createdAt: new Date(Date.now() - 40 * DAY), completedAt: new Date(Date.now() - 40 * DAY) } }
    );
  });

  afterAll(async () => {
    await api(owner).delete(`/workspaces/${ws1}`);
    await api(owner).delete(`/workspaces/${ws2}`);
    await api(other).delete(`/workspaces/${ws3}`);
    await User.deleteMany({ email: { $in: Object.values(emails) } });
    await mongoose.disconnect();
  });

  it('records completedAt when tasks enter and leave done', async () => {
    const created = await Task.findById(taskIds.t1).lean();
    expect(created?.completedAt).toBeTruthy();
    await api(owner).patch(`/tasks/${taskIds.t4}/status`).send({ status: 'done' });
    expect((await Task.findById(taskIds.t4).lean())?.completedAt).toBeTruthy();
    await api(owner).patch(`/tasks/${taskIds.t4}/status`).send({ status: 'todo' });
    expect((await Task.findById(taskIds.t4).lean())?.completedAt).toBeNull();
  });

  it('requires authentication and restricts access to workspace owners', async () => {
    expect((await request(app).get('/api/analytics/owner')).status).toBe(401);
    // Admins/members of someone else's workspace own nothing.
    expect((await overview(admin)).status).toBe(403);
    expect((await overview(member)).status).toBe(403);
  });

  it('computes KPIs across all owned workspaces from real data', async () => {
    const res = await overview(owner);
    expect(res.status).toBe(200);
    const { kpis } = res.body.data;
    expect(kpis).toEqual({
      workspaces: 2,
      projects: 3,
      members: 3, // owner, admin, member (owner counted once across both workspaces)
      tasks: 8,
      completed: 3, // t1, t5, t8
      inProgress: 2, // t2 + t6 (review)
      pending: 3, // t3, t4, t7 (todo)
      overdue: 2, // t3, t7
      completionPercent: 38, // 3/8 = 37.5% rounded
    });
    expect(res.body.data.statusDistribution).toEqual([
      { status: 'todo', count: 3 },
      { status: 'in_progress', count: 2 },
      { status: 'done', count: 3 },
    ]);
  });

  it('breaks results down per project and per workspace, never leaking foreign data', async () => {
    const { data } = (await overview(owner)).body;
    const byName = Object.fromEntries(data.projects.map((p: { name: string }) => [p.name, p]));
    expect(byName.P1).toMatchObject({ total: 4, done: 1, inProgress: 1, pending: 2, overdue: 1, completionPercent: 25 });
    expect(byName.P2).toMatchObject({ total: 2, done: 1, inProgress: 1, pending: 0, overdue: 0, completionPercent: 50 });
    expect(byName.P3).toMatchObject({ total: 2, done: 1, pending: 1, overdue: 1, completionPercent: 50 });
    expect(byName['Foreign P']).toBeUndefined();

    const ws = Object.fromEntries(data.workspaces.map((w: { name: string }) => [w.name, w]));
    expect(ws.Alpha).toMatchObject({ projects: 2, members: 3, total: 6, done: 2, completionPercent: 33 });
    expect(ws.Beta).toMatchObject({ projects: 1, members: 1, total: 2, done: 1, completionPercent: 50 });
    expect(ws.Foreign).toBeUndefined();
    expect(data.filters.workspaceOptions.map((w: { name: string }) => w.name).sort()).toEqual(['Alpha', 'Beta']);
  });

  it('reports team workload with roles, including members with no tasks', async () => {
    const { team } = (await overview(owner)).body.data;
    const byName = Object.fromEntries(team.map((t: { name: string }) => [t.name, t]));
    expect(byName['An Admin']).toMatchObject({ assigned: 2, completed: 1, pending: 1, overdue: 0, completionPercent: 50 });
    expect(byName['An Member']).toMatchObject({ assigned: 3, completed: 1, pending: 1 + 1, overdue: 1 });
    expect(byName['An Owner']).toMatchObject({ assigned: 2, completed: 1, overdue: 1 });
    expect(byName['An Admin'].roles).toEqual([{ workspaceId: ws1, workspaceName: 'Alpha', role: 'admin' }]);
    expect(byName['An Owner'].roles).toHaveLength(2);
    expect(JSON.stringify(team)).not.toContain('Foreign');
  });

  it('lists deadlines, overdue work, attention items and recent activity', async () => {
    const { data } = (await overview(owner)).body;
    expect(data.overdueTasks.map((t: { title: string }) => t.title)).toEqual(['Task t7', 'Task t3']);
    expect(data.overdueTasks[0]).toMatchObject({ workspaceName: 'Beta', projectName: 'P3', assignee: { name: 'An Owner' } });
    expect(data.upcomingDeadlines.map((t: { title: string }) => t.title)).toEqual(['Task t4']);
    const flagged = data.attention.projects.map((p: { name: string }) => p.name).sort();
    expect(flagged).toEqual(['P1', 'P3']);
    expect(data.attention.projects[0].reasons[0]).toMatch(/overdue task/);
    expect(data.recentActivity.length).toBeGreaterThan(0);
    expect(data.recentActivity.length).toBeLessThanOrEqual(15);
    expect(data.recentActivity.every((a: { workspaceId: string }) => [ws1, ws2].includes(a.workspaceId))).toBe(true);
  });

  it('builds a zero-filled completion timeline from real completion dates', async () => {
    const all = (await overview(owner)).body.data;
    const sum = (key: 'completed' | 'created') =>
      all.timeline.reduce((n: number, p: Record<string, number>) => n + p[key], 0);
    expect(sum('completed')).toBe(3);
    expect(sum('created')).toBe(8);
    // Gap weeks between the 40-day-old completion and today are present with zeros.
    expect(all.timeline.length).toBeGreaterThanOrEqual(6);
    expect(all.timeline.some((p: { completed: number; created: number }) => p.completed === 0 && p.created === 0)).toBe(true);
    // Buckets are Mondays.
    expect(new Date(all.timeline[0].date + 'T00:00:00Z').getUTCDay()).toBe(1);

    const monthly = (await overview(owner, '?granularity=month')).body.data;
    expect(monthly.filters.granularity).toBe('month');
    expect(monthly.timeline.every((p: { date: string }) => p.date.endsWith('-01'))).toBe(true);
  });

  it('applies date ranges: 7d, 30d and custom', async () => {
    const d7 = (await overview(owner, '?range=7d')).body.data;
    expect(d7.kpis.tasks).toBe(7); // t5 was created 40 days ago
    expect(d7.kpis.completed).toBe(2);
    expect(d7.timeline.reduce((n: number, p: { completed: number }) => n + p.completed, 0)).toBe(2);

    const d30 = (await overview(owner, '?range=30d')).body.data;
    expect(d30.kpis.tasks).toBe(7);

    const day = (offset: number) => iso(offset).slice(0, 10);
    const custom = (await overview(owner, `?range=custom&from=${day(-45)}&to=${day(-35)}`)).body.data;
    expect(custom.kpis).toMatchObject({ tasks: 1, completed: 1, completionPercent: 100 });
    expect(custom.timeline.reduce((n: number, p: { completed: number }) => n + p.completed, 0)).toBe(1);

    const empty = (await overview(owner, `?range=custom&from=${day(-300)}&to=${day(-200)}`)).body.data;
    expect(empty.kpis).toMatchObject({ tasks: 0, completed: 0, overdue: 0, completionPercent: 0 });
    expect(empty.team.every((t: { assigned: number }) => t.assigned === 0)).toBe(true);
    expect(empty.upcomingDeadlines).toEqual([]);
  });

  it('filters by workspace and project, and refuses foreign or inconsistent selections', async () => {
    const w2 = (await overview(owner, `?workspaceId=${ws2}`)).body.data;
    expect(w2.kpis).toMatchObject({ workspaces: 1, projects: 1, tasks: 2, completed: 1, members: 1 });
    expect(w2.filters.projectOptions).toHaveLength(3); // options stay complete

    const proj = (await overview(owner, `?projectId=${p1}`)).body.data;
    expect(proj.kpis).toMatchObject({ projects: 1, tasks: 4, completed: 1, overdue: 1 });

    const both = await overview(owner, `?workspaceId=${ws1}&projectId=${p3}`);
    expect(both.status).toBe(400);

    expect((await overview(owner, `?workspaceId=${ws3}`)).status).toBe(403);
    expect((await overview(owner, `?projectId=${p4Other}`)).status).toBe(404);
    expect((await overview(owner, '?workspaceId=nope')).status).toBe(400);
    expect((await overview(owner, '?range=custom&from=2025-02-01&to=2025-01-01')).status).toBe(400);
    expect((await overview(owner, '?range=custom&from=bad&to=2025-01-01')).status).toBe(400);
    expect((await overview(owner, '?range=yesterday')).status).toBe(400);
  });

  it("isolates owners: another owner sees only their own workspace and handles empty data", async () => {
    const res = await overview(other);
    expect(res.status).toBe(200);
    expect(res.body.data.kpis).toMatchObject({ workspaces: 1, projects: 1, tasks: 1, members: 1 });
    expect(JSON.stringify(res.body.data)).not.toContain('Alpha');

    // Owner of a brand-new empty workspace: all zeros, no crashes.
    const fresh = await register('An Fresh', `an.fresh.${suffix}@example.com`);
    const wsFresh = (await api(fresh).post('/workspaces').send({ name: 'Empty' })).body.data.workspace.id;
    const empty = await overview(fresh);
    expect(empty.status).toBe(200);
    expect(empty.body.data.kpis).toMatchObject({ workspaces: 1, projects: 0, tasks: 0, completionPercent: 0 });
    expect(empty.body.data.projects).toEqual([]);
    expect(empty.body.data.team).toHaveLength(1);
    await api(fresh).delete(`/workspaces/${wsFresh}`);
    await User.deleteMany({ email: `an.fresh.${suffix}@example.com` });
  });
});
