import http from 'node:http';
import type { AddressInfo } from 'node:net';
import mongoose from 'mongoose';
import { io as createClient, type Socket as ClientSocket } from 'socket.io-client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../src/app';
import { connectDatabase } from '../src/config/database';
import { ChatAttachment } from '../src/models/ChatAttachment';
import { Conversation } from '../src/models/Conversation';
import { Message } from '../src/models/Message';
import { Notification } from '../src/models/Notification';
import { User } from '../src/models/User';
import { closeSocketServer, initSocketServer } from '../src/socket';

interface TestUser {
  id: string;
  name: string;
  email: string;
  token: string;
}

/* ------------------------------------------------------------- helpers */

let baseUrl = '';

const registerAndLogin = async (name: string, email: string): Promise<TestUser> => {
  await request(baseUrl).post('/api/auth/register').send({ name, email, password: 'Password123' });
  const loginRes = await request(baseUrl)
    .post('/api/auth/login')
    .send({ email, password: 'Password123' });
  expect(loginRes.status).toBe(200);
  return {
    id: loginRes.body.data.user.id,
    name,
    email,
    token: loginRes.body.data.accessToken,
  };
};

const api = (user: TestUser) => ({
  get: (url: string) => request(baseUrl).get(`/api${url}`).set('Authorization', `Bearer ${user.token}`),
  post: (url: string) =>
    request(baseUrl).post(`/api${url}`).set('Authorization', `Bearer ${user.token}`),
  patch: (url: string) =>
    request(baseUrl).patch(`/api${url}`).set('Authorization', `Bearer ${user.token}`),
  delete: (url: string) =>
    request(baseUrl).delete(`/api${url}`).set('Authorization', `Bearer ${user.token}`),
});

const connectSocket = (token?: string): Promise<ClientSocket> =>
  new Promise((resolve, reject) => {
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

const waitForEvent = <T>(socket: ClientSocket, event: string, timeoutMs = 4000): Promise<T> =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timed out waiting for "${event}"`));
    }, timeoutMs);
    const handler = (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    };
    socket.once(event, handler);
  });

/** Resolves true if the event does NOT arrive within the window. */
const expectNoEvent = (socket: ClientSocket, event: string, windowMs = 700): Promise<boolean> =>
  new Promise((resolve) => {
    const handler = () => {
      clearTimeout(timer);
      resolve(false);
    };
    const timer = setTimeout(() => {
      socket.off(event, handler);
      resolve(true);
    }, windowMs);
    socket.once(event, handler);
  });

const emitAck = <T = { ok: boolean; error?: string }>(
  socket: ClientSocket,
  event: string,
  payload: unknown
): Promise<T> => new Promise((resolve) => socket.emit(event, payload, (ack: T) => resolve(ack)));

// 1x1 transparent PNG
const PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64'
);

/* ---------------------------------------------------------------- suite */

describe('Real-time team communication', () => {
  const suffix = Date.now();
  const emails = {
    owner: `chat.owner.${suffix}@example.com`,
    admin: `chat.admin.${suffix}@example.com`,
    member: `chat.member.${suffix}@example.com`,
    outsider: `chat.outsider.${suffix}@example.com`,
  };

  let httpServer: http.Server;
  let owner: TestUser;
  let admin: TestUser;
  let member: TestUser;
  let outsider: TestUser;

  let workspaceId = '';
  let otherWorkspaceId = '';
  let projectId = '';
  let generalId = '';
  let projectChannelId = '';

  const sockets: ClientSocket[] = [];
  const track = async (token: string): Promise<ClientSocket> => {
    const s = await connectSocket(token);
    sockets.push(s);
    return s;
  };

  beforeAll(async () => {
    await connectDatabase();
    await User.deleteMany({ email: { $in: Object.values(emails) } });

    httpServer = http.createServer(app);
    initSocketServer(httpServer);
    await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', () => resolve()));
    baseUrl = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;

    owner = await registerAndLogin('Chat Owner', emails.owner);
    admin = await registerAndLogin('Chat Admin', emails.admin);
    member = await registerAndLogin('Chat Member', emails.member);
    outsider = await registerAndLogin('Chat Outsider', emails.outsider);

    const ws = await api(owner).post('/workspaces').send({ name: 'Chat Workspace' });
    expect(ws.status).toBe(201);
    workspaceId = ws.body.data.workspace.id;

    for (const [user, role] of [
      [admin, 'admin'],
      [member, 'member'],
    ] as const) {
      const inv = await api(owner)
        .post(`/workspaces/${workspaceId}/invitations`)
        .send({ email: user.email, role });
      expect(inv.status).toBe(201);
      const accepted = await api(user).post(`/invitations/id/${inv.body.data.invitation.id}/accept`);
      expect(accepted.status).toBe(200);
    }

    const other = await api(outsider).post('/workspaces').send({ name: 'Outsider Workspace' });
    otherWorkspaceId = other.body.data.workspace.id;

    const project = await api(owner)
      .post(`/workspaces/${workspaceId}/projects`)
      .send({ name: 'Chat Project' });
    expect(project.status).toBe(201);
    projectId = project.body.data.project.id;
  });

  afterAll(async () => {
    for (const s of sockets) s.disconnect();

    // Deleting through the API also exercises chat data + file cleanup.
    await api(owner).delete(`/workspaces/${workspaceId}`);
    await api(outsider).delete(`/workspaces/${otherWorkspaceId}`);

    await closeSocketServer();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));

    const users = await User.find({ email: { $in: Object.values(emails) } }).select('_id');
    await Notification.deleteMany({ user: { $in: users.map((u) => u._id) } });
    await User.deleteMany({ email: { $in: Object.values(emails) } });
    await mongoose.disconnect();
  });

  /* ============================================ Phase 1: workspace chat */

  describe('Phase 1 - workspace chat', () => {
    it('provisions one general channel per workspace, visible to all roles', async () => {
      for (const user of [owner, admin, member]) {
        const res = await api(user).get(`/workspaces/${workspaceId}/chat/conversations`);
        expect(res.status).toBe(200);
        expect(res.body.data.workspaceChannel.type).toBe('workspace');
        expect(res.body.data.workspaceChannel.name).toBe('general');
        if (!generalId) generalId = res.body.data.workspaceChannel.id;
        expect(res.body.data.workspaceChannel.id).toBe(generalId);
      }
      expect(await Conversation.countDocuments({ workspace: workspaceId, type: 'workspace' })).toBe(1);
    });

    it('rejects unauthenticated and non-member access over REST', async () => {
      const noAuth = await request(baseUrl).get(`/api/chat/conversations/${generalId}/messages`);
      expect(noAuth.status).toBe(401);

      const list = await api(outsider).get(`/workspaces/${workspaceId}/chat/conversations`);
      expect(list.status).toBe(403);
      const history = await api(outsider).get(`/chat/conversations/${generalId}/messages`);
      expect(history.status).toBe(403);
      const send = await api(outsider)
        .post(`/chat/conversations/${generalId}/messages`)
        .send({ text: 'let me in' });
      expect(send.status).toBe(403);
      const detail = await api(outsider).get(`/chat/conversations/${generalId}`);
      expect(detail.status).toBe(403);
      expect(await Message.countDocuments({ conversation: generalId })).toBe(0);
    });

    it('delivers messages instantly to every role over Socket.IO, only after persisting', async () => {
      const [ownerSock, adminSock, memberSock] = await Promise.all([
        track(owner.token),
        track(admin.token),
        track(member.token),
      ]);
      for (const s of [ownerSock, adminSock, memberSock]) {
        const ack = await emitAck(s, 'chat:join', generalId);
        expect(ack.ok).toBe(true);
      }

      // Member posts over REST; Owner and Admin receive it live.
      const ownerGets = waitForEvent<{ message: { id: string; text: string } }>(ownerSock, 'message:new');
      const adminGets = waitForEvent<{ message: { id: string; text: string } }>(adminSock, 'message:new');
      const res = await api(member)
        .post(`/chat/conversations/${generalId}/messages`)
        .send({ text: 'Hello team 👋' });
      expect(res.status).toBe(201);
      expect(res.body.data.message.sender.name).toBe('Chat Member');

      const [ownerMsg, adminMsg] = await Promise.all([ownerGets, adminGets]);
      expect(ownerMsg.message.id).toBe(res.body.data.message.id);
      expect(adminMsg.message.text).toBe('Hello team 👋');
      // Broadcast implies the message already exists in the database.
      expect(await Message.exists({ _id: ownerMsg.message.id })).toBeTruthy();

      // Admin sends via the socket (with ack); Owner and Member receive it.
      const ownerGets2 = waitForEvent<{ message: { text: string } }>(ownerSock, 'message:new');
      const memberGets2 = waitForEvent<{ message: { text: string } }>(memberSock, 'message:new');
      const ack = await emitAck<{ ok: boolean; message?: { id: string } }>(adminSock, 'message:send', {
        conversationId: generalId,
        text: 'Admin here',
      });
      expect(ack.ok).toBe(true);
      expect((await ownerGets2).message.text).toBe('Admin here');
      expect((await memberGets2).message.text).toBe('Admin here');

      const ownerSend = await api(owner)
        .post(`/chat/conversations/${generalId}/messages`)
        .send({ text: 'Owner here' });
      expect(ownerSend.status).toBe(201);
    });

    it('returns history with sender info and paginates with a cursor', async () => {
      for (let i = 1; i <= 7; i += 1) {
        const r = await api(member)
          .post(`/chat/conversations/${generalId}/messages`)
          .send({ text: `bulk ${i}` });
        expect(r.status).toBe(201);
      }

      const page1 = await api(admin).get(`/chat/conversations/${generalId}/messages?limit=5`);
      expect(page1.status).toBe(200);
      expect(page1.body.data.messages).toHaveLength(5);
      expect(page1.body.data.hasMore).toBe(true);
      const texts1 = page1.body.data.messages.map((m: { text: string }) => m.text);
      expect(texts1[texts1.length - 1]).toBe('bulk 7'); // ascending, newest last
      expect(page1.body.data.messages[0].sender.id).toBeTruthy();
      expect(page1.body.data.messages[0].createdAt).toBeTruthy();

      const page2 = await api(admin).get(
        `/chat/conversations/${generalId}/messages?limit=5&before=${page1.body.data.nextCursor}`
      );
      expect(page2.status).toBe(200);
      const seen = new Set([...page1.body.data.messages, ...page2.body.data.messages].map((m: { id: string }) => m.id));
      expect(seen.size).toBe(page1.body.data.messages.length + page2.body.data.messages.length);

      const all = await api(admin).get(`/chat/conversations/${generalId}/messages?limit=100`);
      expect(all.body.data.messages).toHaveLength(10); // 3 earlier + 7 bulk
      expect(all.body.data.hasMore).toBe(false);
    });

    it('validates message input', async () => {
      const empty = await api(member)
        .post(`/chat/conversations/${generalId}/messages`)
        .send({ text: '   ' });
      expect(empty.status).toBe(400);
      const tooLong = await api(member)
        .post(`/chat/conversations/${generalId}/messages`)
        .send({ text: 'x'.repeat(4001) });
      expect(tooLong.status).toBe(400);
      const badId = await api(member).get('/chat/conversations/not-an-id/messages');
      expect(badId.status).toBe(400);
    });

    it('lets users edit only their own messages and delete their own', async () => {
      const created = await api(member)
        .post(`/chat/conversations/${generalId}/messages`)
        .send({ text: 'typo mesage' });
      const id = created.body.data.message.id;

      const ownerEdit = await api(owner).patch(`/chat/messages/${id}`).send({ text: 'hijack' });
      expect(ownerEdit.status).toBe(403);

      const [ownerSock] = [sockets[0]];
      const updated = waitForEvent<{ message: { id: string; text: string; editedAt: string } }>(
        ownerSock,
        'message:updated'
      );
      const edit = await api(member).patch(`/chat/messages/${id}`).send({ text: 'typo message' });
      expect(edit.status).toBe(200);
      expect(edit.body.data.message.editedAt).toBeTruthy();
      expect((await updated).message.text).toBe('typo message');

      const deleted = waitForEvent<{ messageId: string }>(ownerSock, 'message:deleted');
      const del = await api(member).delete(`/chat/messages/${id}`);
      expect(del.status).toBe(200);
      expect((await deleted).messageId).toBe(id);

      const afterEdit = await api(member).patch(`/chat/messages/${id}`).send({ text: 'again' });
      expect(afterEdit.status).toBe(400);

      const history = await api(owner).get(`/chat/conversations/${generalId}/messages?limit=100`);
      const tombstone = history.body.data.messages.find((m: { id: string }) => m.id === id);
      expect(tombstone.deletedAt).toBeTruthy();
      expect(tombstone.text).toBe('');
    });

    it('enforces moderation rules on the backend', async () => {
      const byMember = await api(member)
        .post(`/chat/conversations/${generalId}/messages`)
        .send({ text: 'member message' });
      const byAdmin = await api(admin)
        .post(`/chat/conversations/${generalId}/messages`)
        .send({ text: 'admin message' });
      const byOwner = await api(owner)
        .post(`/chat/conversations/${generalId}/messages`)
        .send({ text: 'owner message' });

      // A plain member cannot moderate anyone else.
      const memberVsAdmin = await api(member).delete(`/chat/messages/${byAdmin.body.data.message.id}`);
      expect(memberVsAdmin.status).toBe(403);

      // An admin cannot delete an owner's message but can delete a member's.
      const adminVsOwner = await api(admin).delete(`/chat/messages/${byOwner.body.data.message.id}`);
      expect(adminVsOwner.status).toBe(403);
      const adminVsMember = await api(admin).delete(`/chat/messages/${byMember.body.data.message.id}`);
      expect(adminVsMember.status).toBe(200);

      // The owner can moderate an admin's message.
      const ownerVsAdmin = await api(owner).delete(`/chat/messages/${byAdmin.body.data.message.id}`);
      expect(ownerVsAdmin.status).toBe(200);

      // Outsiders get nothing at all.
      const outsiderDelete = await api(outsider).delete(`/chat/messages/${byOwner.body.data.message.id}`);
      expect(outsiderDelete.status).toBe(403);
    });

    it('rejects sockets without a valid JWT and refuses room joins for non-members', async () => {
      await expect(connectSocket()).rejects.toThrow(/Authentication required/);
      await expect(connectSocket('bad.token.value')).rejects.toThrow(/Invalid or expired token/);

      const outsiderSock = await track(outsider.token);
      const join = await emitAck(outsiderSock, 'chat:join', generalId);
      expect(join.ok).toBe(false);

      const send = await emitAck(outsiderSock, 'message:send', {
        conversationId: generalId,
        text: 'sneaky',
      });
      expect(send.ok).toBe(false);

      // A non-member never receives channel traffic.
      const silent = expectNoEvent(outsiderSock, 'message:new');
      await api(owner).post(`/chat/conversations/${generalId}/messages`).send({ text: 'private-ish' });
      expect(await silent).toBe(true);
    });

    it('keeps message history after logout and login', async () => {
      const relog = await request(baseUrl)
        .post('/api/auth/login')
        .send({ email: emails.member, password: 'Password123' });
      const fresh = { ...member, token: relog.body.data.accessToken as string };
      const history = await api(fresh).get(`/chat/conversations/${generalId}/messages?limit=100`);
      expect(history.status).toBe(200);
      expect(
        history.body.data.messages.some((m: { text: string }) => m.text === 'Hello team 👋')
      ).toBe(true);
    });
  });

  /* ========================================== Phase 2: project channels */

  describe('Phase 2 - project channels', () => {
    it('auto-provisions a channel per project and links messages to it', async () => {
      const list = await api(member).get(`/workspaces/${workspaceId}/chat/conversations`);
      expect(list.status).toBe(200);
      const channel = list.body.data.projectChannels.find(
        (c: { projectId: string }) => c.projectId === projectId
      );
      expect(channel).toBeTruthy();
      expect(channel.name).toBe('Chat Project');
      projectChannelId = channel.id;

      const byProject = await api(admin).get(`/chat/projects/${projectId}/channel`);
      expect(byProject.status).toBe(200);
      expect(byProject.body.data.conversation.id).toBe(projectChannelId);

      const sent = await api(member)
        .post(`/chat/conversations/${projectChannelId}/messages`)
        .send({ text: 'API contract is ready for review' });
      expect(sent.status).toBe(201);
      expect(sent.body.data.message.projectId).toBe(projectId);
      expect(await Conversation.countDocuments({ project: projectId })).toBe(1);
    });

    it('delivers project messages only to sockets that joined the project channel', async () => {
      const ownerSock = await track(owner.token);
      const memberSock = await track(member.token);
      expect((await emitAck(ownerSock, 'chat:join', projectChannelId)).ok).toBe(true);

      const got = waitForEvent<{ message: { text: string; projectId: string } }>(ownerSock, 'message:new');
      const notInProject = expectNoEvent(memberSock, 'message:new'); // member never joined this room
      await api(admin)
        .post(`/chat/conversations/${projectChannelId}/messages`)
        .send({ text: 'Sprint update: backend done' });
      expect((await got).message.projectId).toBe(projectId);
      expect(await notInProject).toBe(true);
    });

    it('blocks non-members from project channels over REST and sockets', async () => {
      expect((await api(outsider).get(`/chat/projects/${projectId}/channel`)).status).toBe(403);
      expect((await api(outsider).get(`/chat/conversations/${projectChannelId}/messages`)).status).toBe(403);
      expect(
        (await api(outsider).post(`/chat/conversations/${projectChannelId}/messages`).send({ text: 'hi' }))
          .status
      ).toBe(403);
      const outsiderSock = await track(outsider.token);
      expect((await emitAck(outsiderSock, 'chat:join', projectChannelId)).ok).toBe(false);
    });

    it('does not expose a workspace\'s channels through another workspace', async () => {
      // The outsider owns a different workspace; its list must not contain this workspace's data.
      const list = await api(outsider).get(`/workspaces/${otherWorkspaceId}/chat/conversations`);
      expect(list.status).toBe(200);
      const ids = [list.body.data.workspaceChannel, ...list.body.data.projectChannels].map(
        (c: { id: string }) => c.id
      );
      expect(ids).not.toContain(generalId);
      expect(ids).not.toContain(projectChannelId);
    });
  });

  /* ============================================== Phase 3: direct messages */

  describe('Phase 3 - direct messages', () => {
    let dmId = '';

    it('creates one private conversation per pair and is idempotent', async () => {
      const first = await api(member).post(`/workspaces/${workspaceId}/chat/dms`).send({ userId: admin.id });
      expect(first.status).toBe(200);
      dmId = first.body.data.conversation.id;
      expect(first.body.data.conversation.type).toBe('dm');
      expect(first.body.data.conversation.otherUser.id).toBe(admin.id);

      const reverse = await api(admin).post(`/workspaces/${workspaceId}/chat/dms`).send({ userId: member.id });
      expect(reverse.body.data.conversation.id).toBe(dmId);
      expect(await Conversation.countDocuments({ workspace: workspaceId, type: 'dm' })).toBe(1);

      expect(
        (await api(member).post(`/workspaces/${workspaceId}/chat/dms`).send({ userId: member.id })).status
      ).toBe(400);
      expect(
        (await api(member).post(`/workspaces/${workspaceId}/chat/dms`).send({ userId: outsider.id })).status
      ).toBe(404);
    });

    it('keeps DMs private: not even the workspace owner can read them', async () => {
      const sent = await api(member)
        .post(`/chat/conversations/${dmId}/messages`)
        .send({ text: 'secret between member and admin' });
      expect(sent.status).toBe(201);

      for (const stranger of [owner, outsider]) {
        expect((await api(stranger).get(`/chat/conversations/${dmId}/messages`)).status).toBe(403);
        expect((await api(stranger).get(`/chat/conversations/${dmId}`)).status).toBe(403);
        expect(
          (await api(stranger).post(`/chat/conversations/${dmId}/messages`).send({ text: 'x' })).status
        ).toBe(403);
        expect((await api(stranger).delete(`/chat/messages/${sent.body.data.message.id}`)).status).toBe(403);
      }

      // Not listed for the owner, and not searchable by the owner.
      const ownerList = await api(owner).get(`/workspaces/${workspaceId}/chat/conversations`);
      expect(ownerList.body.data.directMessages).toHaveLength(0);
      const ownerSearch = await api(owner).get(`/workspaces/${workspaceId}/chat/search?q=secret`);
      expect(ownerSearch.body.data.results).toHaveLength(0);

      // Sockets: no room join, no events.
      const ownerSock = await track(owner.token);
      expect((await emitAck(ownerSock, 'chat:join', dmId)).ok).toBe(false);
      const silent = expectNoEvent(ownerSock, 'message:new');
      await api(admin).post(`/chat/conversations/${dmId}/messages`).send({ text: 'reply' });
      expect(await silent).toBe(true);
    });

    it('shows unread counts, clears them on read, and emits read receipts', async () => {
      const memberSock = await track(member.token);
      const adminSock = await track(admin.token);
      await emitAck(memberSock, 'chat:join', dmId);
      await emitAck(adminSock, 'chat:join', dmId);

      // Member is told about a new unread message in real time.
      const unreadEvent = waitForEvent<{ conversationId: string; unreadCount: number }>(
        memberSock,
        'unread:update'
      );
      await api(admin).post(`/chat/conversations/${dmId}/messages`).send({ text: 'ping 1' });
      const evt = await unreadEvent;
      expect(evt.conversationId).toBe(dmId);
      expect(evt.unreadCount).toBeGreaterThanOrEqual(1);

      await api(admin).post(`/chat/conversations/${dmId}/messages`).send({ text: 'ping 2' });
      const listBefore = await api(member).get(`/workspaces/${workspaceId}/chat/conversations`);
      const dmBefore = listBefore.body.data.directMessages.find((c: { id: string }) => c.id === dmId);
      expect(dmBefore.unreadCount).toBe(3); // 'reply' + ping 1 + ping 2
      expect(dmBefore.lastMessagePreview).toBe('ping 2');

      // Marking as read clears the count and tells the sender ("Seen").
      const receipt = waitForEvent<{ userId: string; conversationId: string }>(adminSock, 'conversation:read');
      const read = await api(member).post(`/chat/conversations/${dmId}/read`);
      expect(read.status).toBe(200);
      expect((await receipt).userId).toBe(member.id);

      const listAfter = await api(member).get(`/workspaces/${workspaceId}/chat/conversations`);
      const dmAfter = listAfter.body.data.directMessages.find((c: { id: string }) => c.id === dmId);
      expect(dmAfter.unreadCount).toBe(0);

      const adminView = await api(admin).get(`/workspaces/${workspaceId}/chat/conversations`);
      const adminDm = adminView.body.data.directMessages.find((c: { id: string }) => c.id === dmId);
      expect(adminDm.otherLastReadAt).toBeTruthy();
    });

    it('notifies the recipient of a DM but never the sender', async () => {
      const before = await api(member).get('/notifications');
      const adminNotes = await api(admin).get('/notifications');
      const dmNotesForMember = before.body.data.notifications.filter(
        (n: { type: string; conversationId: string }) => n.type === 'dm' && n.conversationId === dmId
      );
      expect(dmNotesForMember.length).toBeGreaterThan(0);
      expect(dmNotesForMember[0].actor.id).toBe(admin.id);
      // admin sent most messages here but only received 'secret between...' once.
      for (const n of adminNotes.body.data.notifications) {
        expect(n.actor.id).not.toBe(admin.id);
      }
    });

    it('stops DM traffic when a participant leaves the workspace', async () => {
      const dm2 = await api(owner).post(`/workspaces/${workspaceId}/chat/dms`).send({ userId: member.id });
      const dm2Id = dm2.body.data.conversation.id;
      await api(owner).post(`/chat/conversations/${dm2Id}/messages`).send({ text: 'before removal' });

      const memberSock = await track(member.token);
      expect((await emitAck(memberSock, 'chat:join', dm2Id)).ok).toBe(true);

      const removeRes = await api(owner).delete(`/workspaces/${workspaceId}/members/${member.id}`);
      expect(removeRes.status).toBe(200);

      expect((await api(member).get(`/chat/conversations/${dm2Id}/messages`)).status).toBe(403);
      expect((await api(member).get(`/chat/conversations/${generalId}/messages`)).status).toBe(403);
      const silent = expectNoEvent(memberSock, 'message:new');
      const ownerSend = await api(owner).post(`/chat/conversations/${dm2Id}/messages`).send({ text: 'after' });
      expect(ownerSend.status).toBe(403); // the other participant is gone
      await api(admin).post(`/chat/conversations/${generalId}/messages`).send({ text: 'after removal' });
      expect(await silent).toBe(true);

      // Re-invite so later phases keep working.
      const inv = await api(owner)
        .post(`/workspaces/${workspaceId}/invitations`)
        .send({ email: emails.member, role: 'member' });
      const accepted = await api(member).post(`/invitations/id/${inv.body.data.invitation.id}/accept`);
      expect(accepted.status).toBe(200);
    });
  });

  /* ========================================= Phase 4: advanced messaging */

  describe('Phase 4 - advanced messaging', () => {
    it('supports replies to a specific message and rejects cross-conversation replies', async () => {
      const original = await api(owner)
        .post(`/chat/conversations/${generalId}/messages`)
        .send({ text: 'Who owns the release notes?' });
      const reply = await api(admin)
        .post(`/chat/conversations/${generalId}/messages`)
        .send({ text: 'I can take them', replyTo: original.body.data.message.id });
      expect(reply.status).toBe(201);
      expect(reply.body.data.message.replyTo).toMatchObject({
        id: original.body.data.message.id,
        senderName: 'Chat Owner',
        text: 'Who owns the release notes?',
      });

      const wrongConversation = await api(admin)
        .post(`/chat/conversations/${projectChannelId}/messages`)
        .send({ text: 'cross reply', replyTo: original.body.data.message.id });
      expect(wrongConversation.status).toBe(404);
    });

    it('toggles emoji reactions, broadcasts them, and rejects non-emoji input', async () => {
      const msg = await api(owner)
        .post(`/chat/conversations/${generalId}/messages`)
        .send({ text: 'ship it?' });
      const id = msg.body.data.message.id;

      const memberSock = await track(member.token);
      await emitAck(memberSock, 'chat:join', generalId);
      const live = waitForEvent<{ messageId: string }>(memberSock, 'message:reaction');
      const add = await api(admin).post(`/chat/messages/${id}/reactions`).send({ emoji: '🚀' });
      expect(add.status).toBe(200);
      expect(add.body.data.reactions).toEqual([{ emoji: '🚀', userIds: [admin.id] }]);
      expect((await live).messageId).toBe(id);

      await api(owner).post(`/chat/messages/${id}/reactions`).send({ emoji: '🚀' });
      const two = await api(member).post(`/chat/messages/${id}/reactions`).send({ emoji: '👍' });
      expect(two.body.data.reactions).toHaveLength(2);

      // Toggling again removes only my reaction; the emoji disappears when nobody has it.
      await api(admin).post(`/chat/messages/${id}/reactions`).send({ emoji: '🚀' });
      const off = await api(owner).post(`/chat/messages/${id}/reactions`).send({ emoji: '🚀' });
      expect(off.body.data.reactions).toEqual([{ emoji: '👍', userIds: [member.id] }]);

      expect(
        (await api(owner).post(`/chat/messages/${id}/reactions`).send({ emoji: '<script>' })).status
      ).toBe(400);
      expect(
        (await api(outsider).post(`/chat/messages/${id}/reactions`).send({ emoji: '🚀' })).status
      ).toBe(403);
    });

    it('creates mention notifications, supports mark-as-read, and never notifies the author', async () => {
      const memberHandle = emails.member.split('@')[0];
      const outsiderHandle = emails.outsider.split('@')[0];
      const ownerHandle = emails.owner.split('@')[0];

      const memberSock = await track(member.token);
      const ownerSock = await track(owner.token);
      const pushed = waitForEvent<{
        notification: { type: string; actor: { id: string } };
        unreadCount: number;
      }>(memberSock, 'notification:new');
      const ownerSilent = expectNoEvent(ownerSock, 'notification:new');

      const sent = await api(owner)
        .post(`/chat/conversations/${generalId}/messages`)
        .send({ text: `@${memberHandle} and @${outsiderHandle} please look. (cc @${ownerHandle})` });
      expect(sent.status).toBe(201);
      // Only the real, eligible member is resolved; outsiders and the author are not.
      expect(sent.body.data.message.mentions.map((m: { id: string }) => m.id)).toEqual([member.id]);

      const evt = await pushed;
      expect(evt.notification.type).toBe('mention');
      expect(evt.notification.actor.id).toBe(owner.id);
      expect(evt.unreadCount).toBeGreaterThan(0);
      expect(await ownerSilent).toBe(true);

      const outsiderNotes = await api(outsider).get('/notifications');
      expect(
        outsiderNotes.body.data.notifications.filter((n: { type: string }) => n.type === 'mention')
      ).toHaveLength(0);

      const list = await api(member).get(`/notifications?workspaceId=${workspaceId}&unread=true`);
      expect(list.status).toBe(200);
      const mention = list.body.data.notifications.find(
        (n: { type: string; messageId: string }) =>
          n.type === 'mention' && n.messageId === sent.body.data.message.id
      );
      expect(mention).toBeTruthy();
      expect(mention.channelName).toBe('general');

      // A user cannot mark someone else's notification as read.
      expect((await api(admin).patch(`/notifications/${mention.id}/read`)).status).toBe(404);

      const countEvt = waitForEvent<{ unreadCount: number }>(memberSock, 'notification:count');
      const marked = await api(member).patch(`/notifications/${mention.id}/read`);
      expect(marked.status).toBe(200);
      expect((await countEvt).unreadCount).toBe(marked.body.data.unreadCount);

      const all = await api(member).post('/notifications/read-all').send({});
      expect(all.body.data.unreadCount).toBe(0);
    });

    it('only notifies newly added mentions when a message is edited', async () => {
      const memberHandle = emails.member.split('@')[0];
      const adminHandle = emails.admin.split('@')[0];
      await api(admin).post('/notifications/read-all').send({});
      await api(member).post('/notifications/read-all').send({});

      const msg = await api(owner)
        .post(`/chat/conversations/${generalId}/messages`)
        .send({ text: `hey @${memberHandle}` });
      await api(owner)
        .patch(`/chat/messages/${msg.body.data.message.id}`)
        .send({ text: `hey @${memberHandle} and @${adminHandle}` });

      const forThisMessage = (res: { body: { data: { notifications: { messageId: string }[] } } }) =>
        res.body.data.notifications.filter((n) => n.messageId === msg.body.data.message.id);
      expect(forThisMessage(await api(member).get('/notifications?unread=true'))).toHaveLength(1);
      expect(forThisMessage(await api(admin).get('/notifications?unread=true'))).toHaveLength(1);
    });

    it('relays typing indicators only within authorised rooms', async () => {
      const ownerSock = await track(owner.token);
      const adminSock = await track(admin.token);
      const outsiderSock = await track(outsider.token);
      await emitAck(ownerSock, 'chat:join', generalId);
      await emitAck(adminSock, 'chat:join', generalId);
      await emitAck(outsiderSock, 'chat:join', generalId); // rejected

      const seen = waitForEvent<{ userId: string; userName: string; isTyping: boolean }>(
        adminSock,
        'typing'
      );
      const outsiderSilent = expectNoEvent(outsiderSock, 'typing');
      ownerSock.emit('typing:start', { conversationId: generalId });
      expect(await seen).toMatchObject({ userId: owner.id, userName: 'Chat Owner', isTyping: true });
      expect(await outsiderSilent).toBe(true);

      // A socket that never joined cannot spoof typing into the room.
      const spoofSilent = expectNoEvent(adminSock, 'typing');
      outsiderSock.emit('typing:start', { conversationId: generalId });
      expect(await spoofSilent).toBe(true);
    });

    it('tracks online/offline presence per workspace', async () => {
      // Presence is per user, not per socket: start from a clean slate with no open sockets.
      for (const s of sockets.splice(0)) s.disconnect();
      await new Promise((r) => setTimeout(r, 500));
      const emptyPresence = await api(owner).get(`/workspaces/${workspaceId}/chat/presence`);
      expect(emptyPresence.body.data.onlineUserIds).toHaveLength(0);

      await track(owner.token);
      await new Promise((r) => setTimeout(r, 300));

      const presence = await api(owner).get(`/workspaces/${workspaceId}/chat/presence`);
      expect(presence.status).toBe(200);
      expect(presence.body.data.onlineUserIds).toContain(owner.id);
      expect(presence.body.data.onlineUserIds).not.toContain(outsider.id);
      expect((await api(outsider).get(`/workspaces/${workspaceId}/chat/presence`)).status).toBe(403);

      // A user connecting is announced; disconnecting is announced once their last socket drops.
      const watcher = await track(owner.token);
      await new Promise((r) => setTimeout(r, 300));
      const online = waitForEvent<{ userId: string; online: boolean }>(watcher, 'presence:update');
      const adminSock = await connectSocket(admin.token);
      expect(await online).toEqual({ userId: admin.id, online: true });

      // A second tab for the same user does not flip presence...
      const adminTab2 = await connectSocket(admin.token);
      adminSock.disconnect();
      expect(await expectNoEvent(watcher, 'presence:update', 600)).toBe(true);

      // ...going offline is announced only when the last socket drops.
      const offline = waitForEvent<{ userId: string; online: boolean }>(watcher, 'presence:update');
      adminTab2.disconnect();
      expect(await offline).toEqual({ userId: admin.id, online: false });
    });

    it('searches only conversations the user can read, escaping regex input', async () => {
      await api(owner)
        .post(`/chat/conversations/${generalId}/messages`)
        .send({ text: 'Deploy window: friday (v2.0)+' });

      const hit = await api(member).get(`/workspaces/${workspaceId}/chat/search?q=deploy%20window`);
      expect(hit.status).toBe(200);
      expect(hit.body.data.results.length).toBeGreaterThan(0);
      expect(hit.body.data.results[0].conversation.name).toBe('general');

      const special = await api(member).get(
        `/workspaces/${workspaceId}/chat/search?q=${encodeURIComponent('(v2.0)+')}`
      );
      expect(special.status).toBe(200);
      expect(special.body.data.results).toHaveLength(1);

      expect((await api(member).get(`/workspaces/${workspaceId}/chat/search?q=a`)).status).toBe(400);
      expect(
        (await api(outsider).get(`/workspaces/${workspaceId}/chat/search?q=deploy`)).status
      ).toBe(403);

      // Deleted messages are not searchable.
      const gone = await api(member)
        .post(`/chat/conversations/${generalId}/messages`)
        .send({ text: 'zebra-unique-token' });
      await api(member).delete(`/chat/messages/${gone.body.data.message.id}`);
      const none = await api(member).get(
        `/workspaces/${workspaceId}/chat/search?q=zebra-unique-token`
      );
      expect(none.body.data.results).toHaveLength(0);
    });

    it('validates uploads by content, enforces limits, and gates downloads by conversation access', async () => {
      const upload = (user: TestUser, convId: string, buf: Buffer, name: string) =>
        api(user)
          .post(`/chat/conversations/${convId}/attachments`)
          .attach('file', buf, { filename: name });

      const ok = await upload(member, generalId, PNG_BYTES, 'pixel.png');
      expect(ok.status).toBe(201);
      expect(ok.body.data.attachment).toMatchObject({
        name: 'pixel.png',
        mimeType: 'image/png',
        isImage: true,
      });

      // Content/extension mismatches and disallowed types are rejected.
      const html = Buffer.from('<script>alert(1)</script>');
      expect((await upload(member, generalId, html, 'evil.html')).status).toBe(415);
      const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>');
      expect((await upload(member, generalId, svg, 'x.svg')).status).toBe(415);
      expect((await upload(member, generalId, Buffer.from('MZ fake exe'), 'setup.png')).status).toBe(415);
      expect((await upload(member, generalId, PNG_BYTES, 'actually-png.pdf')).status).toBe(415);
      const big = Buffer.alloc(5 * 1024 * 1024 + 10, 65);
      expect((await upload(member, generalId, big, 'big.txt')).status).toBe(413);
      expect((await upload(outsider, generalId, PNG_BYTES, 'pixel.png')).status).toBe(403);

      // Unsent attachments are visible to the uploader only.
      const attachmentId = ok.body.data.attachment.id;
      expect((await api(owner).get(`/chat/attachments/${attachmentId}`)).status).toBe(404);

      const sent = await api(member)
        .post(`/chat/conversations/${generalId}/messages`)
        .send({ text: 'screenshot attached', attachmentIds: [attachmentId] });
      expect(sent.status).toBe(201);
      expect(sent.body.data.message.attachments[0].id).toBe(attachmentId);

      // An attachment cannot be re-used, nor claimed by another user or conversation.
      const reuse = await api(member)
        .post(`/chat/conversations/${generalId}/messages`)
        .send({ text: 'again', attachmentIds: [attachmentId] });
      expect(reuse.status).toBe(400);
      const spare = await upload(member, generalId, PNG_BYTES, 'two.png');
      const spareId = spare.body.data.attachment.id;
      const steal = await api(admin)
        .post(`/chat/conversations/${generalId}/messages`)
        .send({ text: 'mine now', attachmentIds: [spareId] });
      expect(steal.status).toBe(400);
      const wrongConv = await api(member)
        .post(`/chat/conversations/${projectChannelId}/messages`)
        .send({ text: 'wrong room', attachmentIds: [spareId] });
      expect(wrongConv.status).toBe(400);

      // Download: members OK with safe headers; outsiders and anonymous users are refused.
      const dl = await api(admin).get(`/chat/attachments/${attachmentId}`);
      expect(dl.status).toBe(200);
      expect(dl.headers['content-type']).toContain('image/png');
      expect(dl.headers['x-content-type-options']).toBe('nosniff');
      expect(dl.headers['content-disposition']).toContain('inline');
      expect((await api(outsider).get(`/chat/attachments/${attachmentId}`)).status).toBe(403);
      expect((await request(baseUrl).get(`/api/chat/attachments/${attachmentId}`)).status).toBe(401);

      // Non-image files are always served as downloads.
      const pdf = await upload(
        member,
        generalId,
        Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n'),
        'spec.pdf'
      );
      expect(pdf.status).toBe(201);
      const pdfDl = await api(member).get(`/chat/attachments/${pdf.body.data.attachment.id}`);
      expect(pdfDl.headers['content-disposition']).toContain('attachment');

      // Deleting the message removes the file record.
      await api(member).delete(`/chat/messages/${sent.body.data.message.id}`);
      expect(await ChatAttachment.countDocuments({ _id: attachmentId })).toBe(0);
      expect((await api(member).get(`/chat/attachments/${attachmentId}`)).status).toBe(404);
    });

    it('removes project channel data when the project is deleted', async () => {
      const tmp = await api(owner)
        .post(`/workspaces/${workspaceId}/projects`)
        .send({ name: 'Doomed Project' });
      const tmpId = tmp.body.data.project.id;
      const channel = await api(owner).get(`/chat/projects/${tmpId}/channel`);
      const chId = channel.body.data.conversation.id;
      await api(owner).post(`/chat/conversations/${chId}/messages`).send({ text: 'last words' });
      expect(await Message.countDocuments({ conversation: chId })).toBe(1);

      expect((await api(owner).delete(`/projects/${tmpId}`)).status).toBe(200);
      expect(await Conversation.countDocuments({ _id: chId })).toBe(0);
      expect(await Message.countDocuments({ conversation: chId })).toBe(0);
      expect((await api(owner).get(`/chat/conversations/${chId}/messages`)).status).toBe(404);
    });
  });

});
