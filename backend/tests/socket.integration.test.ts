import http from 'node:http';
import type { AddressInfo } from 'node:net';
import mongoose from 'mongoose';
import { io as createClient, type Socket as ClientSocket } from 'socket.io-client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/app';
import { connectDatabase } from '../src/config/database';
import { Activity } from '../src/models/Activity';
import { Invitation } from '../src/models/Invitation';
import { Project } from '../src/models/Project';
import { Task } from '../src/models/Task';
import { User } from '../src/models/User';
import { Workspace } from '../src/models/Workspace';
import { closeSocketServer, initSocketServer, type JoinWorkspaceAck } from '../src/socket';

interface TestUser {
  id: string;
  email: string;
  token: string;
}

const registerAndLogin = async (
  baseUrl: string,
  name: string,
  email: string
): Promise<TestUser> => {
  await request(baseUrl).post('/api/auth/register').send({
    name,
    email,
    password: 'Password123',
  });

  const loginRes = await request(baseUrl).post('/api/auth/login').send({
    email,
    password: 'Password123',
  });

  expect(loginRes.status).toBe(200);
  return {
    id: loginRes.body.data.user.id,
    email,
    token: loginRes.body.data.accessToken,
  };
};

const connectSocketClient = (baseUrl: string, token?: string): Promise<ClientSocket> => {
  return new Promise((resolve, reject) => {
    const client = createClient(baseUrl, {
      auth: token ? { token } : undefined,
      transports: ['websocket'],
      reconnection: false,
      timeout: 5000,
    });

    client.once('connect', () => resolve(client));
    client.once('connect_error', (err) => {
      client.disconnect();
      reject(err);
    });
  });
};

const waitForEvent = <T>(
  socket: ClientSocket,
  event: string,
  timeoutMs = 5000
): Promise<T> => {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timed out waiting for socket event "${event}"`));
    }, timeoutMs);

    const handler = (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    };

    socket.once(event, handler);
  });
};

const emitWithAck = <T>(socket: ClientSocket, event: string, payload: unknown): Promise<T> => {
  return new Promise((resolve) => {
    socket.emit(event, payload, (ack: T) => resolve(ack));
  });
};

describe('Socket.IO Real-Time Collaboration', () => {
  const runSuffix = Date.now();
  const ownerEmail = `rt.owner.${runSuffix}@example.com`;
  const memberEmail = `rt.member.${runSuffix}@example.com`;
  const outsiderEmail = `rt.outsider.${runSuffix}@example.com`;

  let httpServer: http.Server;
  let baseUrl = '';
  let owner: TestUser;
  let member: TestUser;
  let outsider: TestUser;
  let workspace1Id = '';
  let workspace2Id = '';
  let project1Id = '';
  let project2Id = '';

  const openClients: ClientSocket[] = [];
  const createdWorkspaceIds: string[] = [];

  beforeAll(async () => {
    await connectDatabase();
    await User.deleteMany({ email: { $in: [ownerEmail, memberEmail, outsiderEmail] } });

    httpServer = http.createServer(app);
    initSocketServer(httpServer);

    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = httpServer.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    owner = await registerAndLogin(baseUrl, 'RT Owner', ownerEmail);
    member = await registerAndLogin(baseUrl, 'RT Member', memberEmail);
    outsider = await registerAndLogin(baseUrl, 'RT Outsider', outsiderEmail);

    const ws1Res = await request(baseUrl)
      .post('/api/workspaces')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Realtime Workspace 1' });
    expect(ws1Res.status).toBe(201);
    workspace1Id = ws1Res.body.data.workspace.id;
    createdWorkspaceIds.push(workspace1Id);

    const invRes = await request(baseUrl)
      .post(`/api/workspaces/${workspace1Id}/invitations`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: memberEmail, role: 'member' });
    expect(invRes.status).toBe(201);

    const acceptRes = await request(baseUrl)
      .post(`/api/invitations/id/${invRes.body.data.invitation.id}/accept`)
      .set('Authorization', `Bearer ${member.token}`);
    expect(acceptRes.status).toBe(200);

    const ws2Res = await request(baseUrl)
      .post('/api/workspaces')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Realtime Workspace 2' });
    expect(ws2Res.status).toBe(201);
    workspace2Id = ws2Res.body.data.workspace.id;
    createdWorkspaceIds.push(workspace2Id);

    const inv2Res = await request(baseUrl)
      .post(`/api/workspaces/${workspace2Id}/invitations`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: memberEmail, role: 'member' });
    expect(inv2Res.status).toBe(201);

    const accept2Res = await request(baseUrl)
      .post(`/api/invitations/id/${inv2Res.body.data.invitation.id}/accept`)
      .set('Authorization', `Bearer ${member.token}`);
    expect(accept2Res.status).toBe(200);

    const [p1Res, p2Res] = await Promise.all([
      request(baseUrl)
        .post(`/api/workspaces/${workspace1Id}/projects`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ name: 'Realtime Project 1' }),
      request(baseUrl)
        .post(`/api/workspaces/${workspace2Id}/projects`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ name: 'Realtime Project 2' }),
    ]);
    expect(p1Res.status).toBe(201);
    expect(p2Res.status).toBe(201);
    project1Id = p1Res.body.data.project.id;
    project2Id = p2Res.body.data.project.id;
  });

  afterAll(async () => {
    for (const c of openClients) {
      c.disconnect();
    }
    await closeSocketServer();
    await new Promise<void>((resolve) => {
      httpServer.close(() => resolve());
    });

    if (createdWorkspaceIds.length > 0) {
      await Promise.all([
        Task.deleteMany({ workspace: { $in: createdWorkspaceIds } }),
        Project.deleteMany({ workspace: { $in: createdWorkspaceIds } }),
        Invitation.deleteMany({ workspace: { $in: createdWorkspaceIds } }),
        Activity.deleteMany({ workspace: { $in: createdWorkspaceIds } }),
        Workspace.deleteMany({ _id: { $in: createdWorkspaceIds } }),
      ]);
    }
    await User.deleteMany({ email: { $in: [ownerEmail, memberEmail, outsiderEmail] } });
    await mongoose.disconnect();
  });

  it('rejects unauthenticated or invalid-JWT socket connections', async () => {
    await expect(connectSocketClient(baseUrl)).rejects.toThrow(/Authentication required/);
    await expect(connectSocketClient(baseUrl, 'invalid.jwt.token')).rejects.toThrow(
      /Invalid or expired token/
    );
  });

  it('enforces workspace membership on join and broadcasts task/board/activity events across authorized clients', async () => {
    const [ownerSocket, memberSocket, outsiderSocket] = await Promise.all([
      connectSocketClient(baseUrl, owner.token),
      connectSocketClient(baseUrl, member.token),
      connectSocketClient(baseUrl, outsider.token),
    ]);
    openClients.push(ownerSocket, memberSocket, outsiderSocket);

    const [ownerJoinAck, memberJoinAck, outsiderJoinAck] = await Promise.all([
      emitWithAck<JoinWorkspaceAck>(ownerSocket, 'workspace:join', workspace1Id),
      emitWithAck<JoinWorkspaceAck>(memberSocket, 'workspace:join', workspace1Id),
      emitWithAck<JoinWorkspaceAck>(outsiderSocket, 'workspace:join', workspace1Id),
    ]);

    expect(ownerJoinAck.ok).toBe(true);
    expect(memberJoinAck.ok).toBe(true);
    expect(outsiderJoinAck.ok).toBe(false);

    let outsiderReceivedAnyEvent = false;
    outsiderSocket.onAny(() => {
      outsiderReceivedAnyEvent = true;
    });

    // 1. Task created
    const taskCreatedPromise = waitForEvent<{
      workspaceId: string;
      projectId: string;
      task: { id: string; title: string };
    }>(memberSocket, 'task:created');
    const activityPromise = waitForEvent<{
      workspaceId: string;
      activity: { action: string };
    }>(memberSocket, 'activity:created');

    const createTaskRes = await request(baseUrl)
      .post(`/api/projects/${project1Id}/tasks`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ title: 'Live Kanban Task', priority: 'high', assignedTo: member.id });
    expect(createTaskRes.status).toBe(201);
    const createdTaskId: string = createTaskRes.body.data.task.id;

    const [createdEvt, activityEvt] = await Promise.all([taskCreatedPromise, activityPromise]);
    expect(createdEvt.workspaceId).toBe(workspace1Id);
    expect(createdEvt.task.id).toBe(createdTaskId);
    expect(createdEvt.task.title).toBe('Live Kanban Task');
    expect(activityEvt.activity.action).toBe('task.created');

    // 2. Task updated (member updates permitted implementation notes)
    const taskUpdatedPromise = waitForEvent<{
      task: { id: string; implementationNotes: string };
    }>(ownerSocket, 'task:updated');
    const updateRes = await request(baseUrl)
      .patch(`/api/tasks/${createdTaskId}`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({ implementationNotes: 'Live note added by member' });
    expect(updateRes.status).toBe(200);
    const updatedEvt = await taskUpdatedPromise;
    expect(updatedEvt.task.implementationNotes).toBe('Live note added by member');

    // 3. Task moved (Kanban column move + reorder)
    const taskMovedPromise = waitForEvent<{
      task: { id: string; status: string };
      previousStatus: string;
    }>(ownerSocket, 'task:moved');
    const moveRes = await request(baseUrl)
      .patch(`/api/tasks/${createdTaskId}/status`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({ status: 'in_progress', position: 0 });
    expect(moveRes.status).toBe(200);
    const movedEvt = await taskMovedPromise;
    expect(movedEvt.previousStatus).toBe('todo');
    expect(movedEvt.task.status).toBe('in_progress');

    // 4. Task deleted
    const taskDeletedPromise = waitForEvent<{ taskId: string }>(memberSocket, 'task:deleted');
    const deleteRes = await request(baseUrl)
      .delete(`/api/tasks/${createdTaskId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(deleteRes.status).toBe(200);
    const deletedEvt = await taskDeletedPromise;
    expect(deletedEvt.taskId).toBe(createdTaskId);

    // 5. Workspace switching: member leaves ws1, joins ws2 -> stops receiving ws1, receives ws2
    await emitWithAck(memberSocket, 'workspace:leave', workspace1Id);
    const joinWs2Ack = await emitWithAck<JoinWorkspaceAck>(
      memberSocket,
      'workspace:join',
      workspace2Id
    );
    expect(joinWs2Ack.ok).toBe(true);

    let memberReceivedWs1AfterLeave = false;
    const ws1Listener = (evt: { workspaceId: string }) => {
      if (evt.workspaceId === workspace1Id) {
        memberReceivedWs1AfterLeave = true;
      }
    };
    memberSocket.on('task:created', ws1Listener);

    await request(baseUrl)
      .post(`/api/projects/${project1Id}/tasks`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ title: 'Should Not Reach WS2 Room' });

    const ws2TaskPromise = waitForEvent<{ workspaceId: string; task: { title: string } }>(
      memberSocket,
      'task:created'
    );
    await request(baseUrl)
      .post(`/api/projects/${project2Id}/tasks`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ title: 'WS2 Live Task' });

    const ws2Evt = await ws2TaskPromise;
    expect(ws2Evt.workspaceId).toBe(workspace2Id);
    expect(ws2Evt.task.title).toBe('WS2 Live Task');
    expect(memberReceivedWs1AfterLeave).toBe(false);
    expect(outsiderReceivedAnyEvent).toBe(false);
    memberSocket.off('task:created', ws1Listener);

    // 6. Reconnection restores room subscription
    memberSocket.disconnect();
    const reconnectedClient = await connectSocketClient(baseUrl, member.token);
    openClients.push(reconnectedClient);
    const rejoinAck = await emitWithAck<JoinWorkspaceAck>(
      reconnectedClient,
      'workspace:join',
      workspace2Id
    );
    expect(rejoinAck.ok).toBe(true);

    const postReconnectPromise = waitForEvent<{ task: { title: string } }>(
      reconnectedClient,
      'task:created'
    );
    await request(baseUrl)
      .post(`/api/projects/${project2Id}/tasks`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ title: 'Post-Reconnect Task' });

    const postReconnectEvt = await postReconnectPromise;
    expect(postReconnectEvt.task.title).toBe('Post-Reconnect Task');
  });
});
