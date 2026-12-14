import mongoose from 'mongoose';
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

interface TestUser {
  id: string;
  email: string;
  token: string;
}

const registerAndLogin = async (name: string, email: string): Promise<TestUser> => {
  await request(app).post('/api/auth/register').send({
    name,
    email,
    password: 'Password123',
  });

  const loginRes = await request(app).post('/api/auth/login').send({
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

describe('Collab Workspace MVP Backend APIs', () => {
  const runSuffix = Date.now();
  const ownerEmail = `mvp.owner.${runSuffix}@example.com`;
  const memberEmail = `mvp.member.${runSuffix}@example.com`;
  const outsiderEmail = `mvp.outsider.${runSuffix}@example.com`;
  const fakeObjectId = '507f1f77bcf86cd799439011';

  let owner: TestUser;
  let member: TestUser;
  let outsider: TestUser;

  const createdWorkspaceIds: string[] = [];

  let workspaceId = '';
  let inviteToken = '';
  let projectId = '';
  let taskId1 = '';
  let taskId2 = '';

  beforeAll(async () => {
    await connectDatabase();
    await User.deleteMany({ email: { $in: [ownerEmail, memberEmail, outsiderEmail] } });

    owner = await registerAndLogin('Owner User', ownerEmail);
    member = await registerAndLogin('Member User', memberEmail);
    outsider = await registerAndLogin('Outsider User', outsiderEmail);
  });

  afterAll(async () => {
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

  it('rejects unauthenticated requests across protected endpoints with 401', async () => {
    const [wsRes, projRes, taskRes, actRes] = await Promise.all([
      request(app).get('/api/workspaces'),
      request(app).get(`/api/projects/${fakeObjectId}`),
      request(app).get(`/api/tasks/${fakeObjectId}`),
      request(app).get(`/api/workspaces/${fakeObjectId}/activities`),
    ]);

    expect(wsRes.status).toBe(401);
    expect(projRes.status).toBe(401);
    expect(taskRes.status).toBe(401);
    expect(actRes.status).toBe(401);
  });

  it('creates and updates workspace with owner/admin RBAC checks', async () => {
    const createRes = await request(app)
      .post('/api/workspaces')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'MVP Engineering', description: 'Main product workspace' });

    expect(createRes.status).toBe(201);
    workspaceId = createRes.body.data.workspace.id;
    createdWorkspaceIds.push(workspaceId);

    const badPatch = await request(app)
      .patch(`/api/workspaces/${workspaceId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({});
    expect(badPatch.status).toBe(400);

    const invalidIdRes = await request(app)
      .patch('/api/workspaces/not-an-id')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'New Name' });
    expect(invalidIdRes.status).toBe(400);

    const patchRes = await request(app)
      .patch(`/api/workspaces/${workspaceId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'MVP Engineering v2' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.workspace.name).toBe('MVP Engineering v2');

    const outsiderPatch = await request(app)
      .patch(`/api/workspaces/${workspaceId}`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .send({ name: 'Hacked' });
    expect(outsiderPatch.status).toBe(403);
  });

  it('manages invitations, prevents duplicates, validates invitee email, and protects last owner', async () => {
    const inviteRes = await request(app)
      .post(`/api/workspaces/${workspaceId}/invitations`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: member.email, role: 'member' });

    expect(inviteRes.status).toBe(201);
    expect(inviteRes.body.data.invitation.tokenHash).toBeUndefined();
    expect(inviteRes.body.data.testInviteToken).toBeTypeOf('string');
    inviteToken = inviteRes.body.data.testInviteToken;

    const dupInviteRes = await request(app)
      .post(`/api/workspaces/${workspaceId}/invitations`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: member.email, role: 'member' });
    expect(dupInviteRes.status).toBe(409);

    const listInvitesRes = await request(app)
      .get(`/api/workspaces/${workspaceId}/invitations`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(listInvitesRes.status).toBe(200);
    expect(listInvitesRes.body.data.invitations).toHaveLength(1);
    expect(listInvitesRes.body.data.invitations[0].tokenHash).toBeUndefined();

    const wrongEmailAccept = await request(app)
      .post(`/api/invitations/${inviteToken}/accept`)
      .set('Authorization', `Bearer ${outsider.token}`);
    expect(wrongEmailAccept.status).toBe(403);

    const invalidTokenAccept = await request(app)
      .post('/api/invitations/nonexistent-token-123/accept')
      .set('Authorization', `Bearer ${member.token}`);
    expect(invalidTokenAccept.status).toBe(404);

    const acceptRes = await request(app)
      .post(`/api/invitations/${inviteToken}/accept`)
      .set('Authorization', `Bearer ${member.token}`);
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.workspace.members).toHaveLength(2);

    const alreadyMemberInvite = await request(app)
      .post(`/api/workspaces/${workspaceId}/invitations`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: member.email, role: 'member' });
    expect(alreadyMemberInvite.status).toBe(409);

    // Member cannot update workspace or invite others or delete workspace
    const memberPatchWs = await request(app)
      .patch(`/api/workspaces/${workspaceId}`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({ name: 'Member Edit' });
    expect(memberPatchWs.status).toBe(403);

    const memberInvite = await request(app)
      .post(`/api/workspaces/${workspaceId}/invitations`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({ email: outsider.email, role: 'member' });
    expect(memberInvite.status).toBe(403);

    // Cannot assign owner role
    const assignOwnerRes = await request(app)
      .patch(`/api/workspaces/${workspaceId}/members/${member.id}/role`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ role: 'owner' });
    expect(assignOwnerRes.status).toBe(400);

    // Promote member to admin
    const promoteRes = await request(app)
      .patch(`/api/workspaces/${workspaceId}/members/${member.id}/role`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ role: 'admin' });
    expect(promoteRes.status).toBe(200);

    // Admin can update workspace, cannot delete workspace or remove owner
    const adminPatchWs = await request(app)
      .patch(`/api/workspaces/${workspaceId}`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({ description: 'Updated by admin' });
    expect(adminPatchWs.status).toBe(200);

    const adminDeleteWs = await request(app)
      .delete(`/api/workspaces/${workspaceId}`)
      .set('Authorization', `Bearer ${member.token}`);
    expect(adminDeleteWs.status).toBe(403);

    const adminRemoveOwner = await request(app)
      .delete(`/api/workspaces/${workspaceId}/members/${owner.id}`)
      .set('Authorization', `Bearer ${member.token}`);
    expect(adminRemoveOwner.status).toBe(403);

    // Last owner cannot demote or remove themselves
    const demoteLastOwner = await request(app)
      .patch(`/api/workspaces/${workspaceId}/members/${owner.id}/role`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ role: 'admin' });
    expect(demoteLastOwner.status).toBe(400);

    const removeLastOwner = await request(app)
      .delete(`/api/workspaces/${workspaceId}/members/${owner.id}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(removeLastOwner.status).toBe(400);

    // Demote back to member for project/task role tests
    await request(app)
      .patch(`/api/workspaces/${workspaceId}/members/${member.id}/role`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ role: 'member' });
  });

  it('handles project CRUD and workspace isolation', async () => {
    const invalidDates = await request(app)
      .post(`/api/workspaces/${workspaceId}/projects`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        name: 'Bad Dates',
        startDate: '2026-12-10',
        dueDate: '2026-12-01',
      });
    expect(invalidDates.status).toBe(400);

    const memberCreateProj = await request(app)
      .post(`/api/workspaces/${workspaceId}/projects`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({ name: 'Unauthorized Project' });
    expect(memberCreateProj.status).toBe(403);

    const createProj = await request(app)
      .post(`/api/workspaces/${workspaceId}/projects`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'API Platform', description: 'Backend MVP', status: 'active' });
    expect(createProj.status).toBe(201);
    projectId = createProj.body.data.project.id;

    const listProj = await request(app)
      .get(`/api/workspaces/${workspaceId}/projects`)
      .set('Authorization', `Bearer ${member.token}`);
    expect(listProj.status).toBe(200);
    expect(listProj.body.data.projects).toHaveLength(1);

    const outsiderProj = await request(app)
      .get(`/api/projects/${projectId}`)
      .set('Authorization', `Bearer ${outsider.token}`);
    expect(outsiderProj.status).toBe(403);

    const missingProj = await request(app)
      .get(`/api/projects/${fakeObjectId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(missingProj.status).toBe(404);

    const invalidProj = await request(app)
      .get('/api/projects/bad-id')
      .set('Authorization', `Bearer ${owner.token}`);
    expect(invalidProj.status).toBe(400);

    const memberUpdateProj = await request(app)
      .patch(`/api/projects/${projectId}`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({ name: 'Blocked Edit' });
    expect(memberUpdateProj.status).toBe(403);

    const ownerUpdateProj = await request(app)
      .patch(`/api/projects/${projectId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ status: 'in_progress' });
    expect(ownerUpdateProj.status).toBe(400);

    const validUpdateProj = await request(app)
      .patch(`/api/projects/${projectId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ status: 'completed' });
    expect(validUpdateProj.status).toBe(200);
    expect(validUpdateProj.body.data.project.status).toBe('completed');
  });

  it('handles task CRUD, assignee workspace check, and Kanban board operations', async () => {
    const crossWorkspaceAssignee = await request(app)
      .post(`/api/projects/${projectId}/tasks`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ title: 'Invalid Assignee Task', assignedTo: outsider.id });
    expect(crossWorkspaceAssignee.status).toBe(400);

    const invalidPriority = await request(app)
      .post(`/api/projects/${projectId}/tasks`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ title: 'Bad Priority', priority: 'critical' });
    expect(invalidPriority.status).toBe(400);

    const t1Res = await request(app)
      .post(`/api/projects/${projectId}/tasks`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        title: 'Design Schema',
        assignedTo: member.id,
        priority: 'high',
        dueDate: '2026-12-15',
      });
    expect(t1Res.status).toBe(201);
    taskId1 = t1Res.body.data.task.id;

    // Member cannot create tasks (403)
    const memberCreateAttempt = await request(app)
      .post(`/api/projects/${projectId}/tasks`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({ title: 'Unauthorized Member Task' });
    expect(memberCreateAttempt.status).toBe(403);

    // Owner creates unassigned taskId2
    const t2Res = await request(app)
      .post(`/api/projects/${projectId}/tasks`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        title: 'Build Kanban Endpoint',
        priority: 'urgent',
        dueDate: '2026-12-10',
      });
    expect(t2Res.status).toBe(201);
    taskId2 = t2Res.body.data.task.id;

    const listFiltered = await request(app)
      .get(`/api/projects/${projectId}/tasks?priority=high&assignedTo=${member.id}&sortBy=dueDate&order=asc`)
      .set('Authorization', `Bearer ${member.token}`);
    expect(listFiltered.status).toBe(200);
    expect(listFiltered.body.data.tasks).toHaveLength(1);
    expect(listFiltered.body.data.tasks[0].id).toBe(taskId1);

    const outsiderTask = await request(app)
      .get(`/api/tasks/${taskId1}`)
      .set('Authorization', `Bearer ${outsider.token}`);
    expect(outsiderTask.status).toBe(403);

    const boardBefore = await request(app)
      .get(`/api/projects/${projectId}/board`)
      .set('Authorization', `Bearer ${member.token}`);
    expect(boardBefore.status).toBe(200);
    expect(boardBefore.body.data.columns.todo.map((t: { id: string }) => t.id)).toEqual([
      taskId1,
      taskId2,
    ]);
    expect(boardBefore.body.data.columns.in_progress).toHaveLength(0);

    // Member cannot move unassigned taskId2 (403)
    const memberMoveUnassigned = await request(app)
      .patch(`/api/tasks/${taskId2}/status`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({ status: 'in_progress', position: 0 });
    expect(memberMoveUnassigned.status).toBe(403);

    // Owner same-column reorder: move taskId2 above taskId1 in todo
    const reorderRes = await request(app)
      .patch(`/api/tasks/${taskId2}/status`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ status: 'todo', position: 0 });
    expect(reorderRes.status).toBe(200);
    expect(reorderRes.body.data.task.position).toBe(0);

    const boardReordered = await request(app)
      .get(`/api/projects/${projectId}/board`)
      .set('Authorization', `Bearer ${member.token}`);
    expect(boardReordered.status).toBe(200);
    expect(boardReordered.body.data.columns.todo.map((t: { id: string }) => t.id)).toEqual([
      taskId2,
      taskId1,
    ]);

    const badStatusMove = await request(app)
      .patch(`/api/tasks/${taskId1}/status`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({ status: 'archived' });
    expect(badStatusMove.status).toBe(400);

    // Member can move assigned taskId1 to in_progress and review, but NOT directly to done (403)
    for (const nextStatus of ['in_progress', 'review'] as const) {
      const stepMove = await request(app)
        .patch(`/api/tasks/${taskId1}/status`)
        .set('Authorization', `Bearer ${member.token}`)
        .send({ status: nextStatus, position: 0 });
      expect(stepMove.status).toBe(200);
      expect(stepMove.body.data.task.status).toBe(nextStatus);
    }

    const memberMarkDoneAttempt = await request(app)
      .patch(`/api/tasks/${taskId1}/status`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({ status: 'done', position: 0 });
    expect(memberMarkDoneAttempt.status).toBe(403);

    // Member cannot edit management fields on assigned task, but CAN update notes/blocker & comment
    const memberEditManagementAttempt = await request(app)
      .patch(`/api/tasks/${taskId1}`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({ priority: 'low', dueDate: '2026-12-30' });
    expect(memberEditManagementAttempt.status).toBe(403);

    const memberNotesRes = await request(app)
      .patch(`/api/tasks/${taskId1}`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({
        implementationNotes: 'Schema indexes added',
        blockerNote: 'Waiting on staging DB',
      });
    expect(memberNotesRes.status).toBe(200);
    expect(memberNotesRes.body.data.task.implementationNotes).toBe('Schema indexes added');
    expect(memberNotesRes.body.data.task.blockerNote).toBe('Waiting on staging DB');

    const memberCommentRes = await request(app)
      .post(`/api/tasks/${taskId1}/comments`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({ body: 'Ready for review once staging clears', kind: 'comment' });
    expect(memberCommentRes.status).toBe(201);
    expect(memberCommentRes.body.data.task.comments).toHaveLength(1);

    // Owner approves taskId1 -> done
    const ownerDoneRes = await request(app)
      .patch(`/api/tasks/${taskId1}/status`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ status: 'done', position: 0 });
    expect(ownerDoneRes.status).toBe(200);

    const boardAfter = await request(app)
      .get(`/api/projects/${projectId}/board`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(boardAfter.status).toBe(200);
    expect(boardAfter.body.data.columns.todo).toHaveLength(1);
    expect(boardAfter.body.data.columns.in_progress).toHaveLength(0);
    expect(boardAfter.body.data.columns.review).toHaveLength(0);
    expect(boardAfter.body.data.columns.done).toHaveLength(1);
    expect(boardAfter.body.data.columns.done[0].id).toBe(taskId1);

    // Member cannot delete tasks (403); Owner can delete taskId2 (200)
    const memberDelAttempt = await request(app)
      .delete(`/api/tasks/${taskId2}`)
      .set('Authorization', `Bearer ${member.token}`);
    expect(memberDelAttempt.status).toBe(403);

    const delTaskRes = await request(app)
      .delete(`/api/tasks/${taskId2}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(delTaskRes.status).toBe(200);

    const getDeletedTask = await request(app)
      .get(`/api/tasks/${taskId2}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(getDeletedTask.status).toBe(404);
  });

  it('tracks workspace activities, member removal, and cascade deletions', async () => {
    const outsiderActivities = await request(app)
      .get(`/api/workspaces/${workspaceId}/activities`)
      .set('Authorization', `Bearer ${outsider.token}`);
    expect(outsiderActivities.status).toBe(403);

    const activitiesRes = await request(app)
      .get(`/api/workspaces/${workspaceId}/activities?page=1&limit=20`)
      .set('Authorization', `Bearer ${member.token}`);
    expect(activitiesRes.status).toBe(200);
    expect(activitiesRes.body.data.activities.length).toBeGreaterThanOrEqual(8);
    expect(activitiesRes.body.data.pagination.total).toBeGreaterThanOrEqual(8);

    const taskActivitiesPage = await request(app)
      .get(`/api/workspaces/${workspaceId}/activities?category=task&page=1&limit=2`)
      .set('Authorization', `Bearer ${member.token}`);
    expect(taskActivitiesPage.status).toBe(200);
    expect(taskActivitiesPage.body.data.activities).toHaveLength(2);
    expect(taskActivitiesPage.body.data.pagination.totalPages).toBeGreaterThanOrEqual(2);
    expect(
      taskActivitiesPage.body.data.activities.every((a: { action: string }) =>
        a.action.startsWith('task.')
      )
    ).toBe(true);

    // Owner removes member -> member loses access and assigned tasks are unassigned
    const removeMemberRes = await request(app)
      .delete(`/api/workspaces/${workspaceId}/members/${member.id}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(removeMemberRes.status).toBe(200);

    const removedMemberAccess = await request(app)
      .get(`/api/workspaces/${workspaceId}`)
      .set('Authorization', `Bearer ${member.token}`);
    expect(removedMemberAccess.status).toBe(403);

    const taskAfterMemberRemoval = await request(app)
      .get(`/api/tasks/${taskId1}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(taskAfterMemberRemoval.status).toBe(200);
    expect(taskAfterMemberRemoval.body.data.task.assignedTo).toBeNull();

    // Owner deletes workspace -> cascades projects, tasks, invitations, activities
    const deleteWsRes = await request(app)
      .delete(`/api/workspaces/${workspaceId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(deleteWsRes.status).toBe(200);

    const getDeletedWs = await request(app)
      .get(`/api/workspaces/${workspaceId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(getDeletedWs.status).toBe(404);

    const remainingProjects = await Project.countDocuments({ workspace: workspaceId });
    const remainingTasks = await Task.countDocuments({ workspace: workspaceId });
    expect(remainingProjects).toBe(0);
    expect(remainingTasks).toBe(0);
  });

  it('supports in-app pending invitations, accept/reject, and strict workspace role boundaries across 3 accounts', async () => {
    const adminEmail = `mvp.admin.${runSuffix}@example.com`;
    const member2Email = `mvp.member2.${runSuffix}@example.com`;
    await User.deleteMany({ email: { $in: [adminEmail, member2Email] } });

    const adminUser = await registerAndLogin('Admin Account', adminEmail);
    const member2User = await registerAndLogin('Member2 Account', member2Email);

    try {
      const wsRes = await request(app)
        .post('/api/workspaces')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ name: 'Three-Role Workspace', description: 'Role boundary check' });
      expect(wsRes.status).toBe(201);
      const roleWsId: string = wsRes.body.data.workspace.id;
      createdWorkspaceIds.push(roleWsId);

      // Owner invites Admin (role=admin) and Member2 (role=member)
      const invAdminRes = await request(app)
        .post(`/api/workspaces/${roleWsId}/invitations`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ email: adminEmail, role: 'admin' });
      expect(invAdminRes.status).toBe(201);
      const adminInvId: string = invAdminRes.body.data.invitation.id;

      const invMemberRes = await request(app)
        .post(`/api/workspaces/${roleWsId}/invitations`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ email: member2Email, role: 'member' });
      expect(invMemberRes.status).toBe(201);
      const memberInvId: string = invMemberRes.body.data.invitation.id;

      // Admin sees only their pending invitation; Outsider sees none
      const [adminPendingRes, outsiderPendingRes] = await Promise.all([
        request(app).get('/api/invitations/pending').set('Authorization', `Bearer ${adminUser.token}`),
        request(app).get('/api/invitations/pending').set('Authorization', `Bearer ${outsider.token}`),
      ]);
      expect(adminPendingRes.status).toBe(200);
      expect(adminPendingRes.body.data.invitations).toHaveLength(1);
      expect(adminPendingRes.body.data.invitations[0].id).toBe(adminInvId);
      expect(adminPendingRes.body.data.invitations[0].role).toBe('admin');
      expect(adminPendingRes.body.data.invitations[0].workspace.name).toBe('Three-Role Workspace');
      expect(outsiderPendingRes.status).toBe(200);
      expect(outsiderPendingRes.body.data.invitations).toHaveLength(0);

      // Outsider cannot accept or reject Admin's invitation
      const outsiderAccept = await request(app)
        .post(`/api/invitations/id/${adminInvId}/accept`)
        .set('Authorization', `Bearer ${outsider.token}`);
      expect(outsiderAccept.status).toBe(403);

      // Member2 rejects first invitation, then gets re-invited and accepts
      const rejectRes = await request(app)
        .post(`/api/invitations/id/${memberInvId}/reject`)
        .set('Authorization', `Bearer ${member2User.token}`);
      expect(rejectRes.status).toBe(200);
      expect(rejectRes.body.data.invitation.status).toBe('rejected');

      const reinviteMemberRes = await request(app)
        .post(`/api/workspaces/${roleWsId}/invitations`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ email: member2Email, role: 'member' });
      expect(reinviteMemberRes.status).toBe(201);
      const secondMemberInvId: string = reinviteMemberRes.body.data.invitation.id;

      // Admin and Member2 accept in-app by invitationId
      const [acceptAdminRes, acceptMemberRes] = await Promise.all([
        request(app)
          .post(`/api/invitations/id/${adminInvId}/accept`)
          .set('Authorization', `Bearer ${adminUser.token}`),
        request(app)
          .post(`/api/invitations/id/${secondMemberInvId}/accept`)
          .set('Authorization', `Bearer ${member2User.token}`),
      ]);
      expect(acceptAdminRes.status).toBe(200);
      expect(acceptMemberRes.status).toBe(200);

      // Workspace appears in both users' workspace lists with their exact invited roles
      const [adminWsList, memberWsList] = await Promise.all([
        request(app).get('/api/workspaces').set('Authorization', `Bearer ${adminUser.token}`),
        request(app).get('/api/workspaces').set('Authorization', `Bearer ${member2User.token}`),
      ]);
      expect(adminWsList.status).toBe(200);
      expect(memberWsList.status).toBe(200);
      const adminWs = adminWsList.body.data.workspaces.find((w: { id: string }) => w.id === roleWsId);
      const memberWs = memberWsList.body.data.workspaces.find((w: { id: string }) => w.id === roleWsId);
      expect(adminWs.members.find((m: { user: string }) => m.user === adminUser.id).role).toBe('admin');
      expect(memberWs.members.find((m: { user: string }) => m.user === member2User.id).role).toBe('member');

      // Role boundaries: Member cannot create project, invite, or change role; Admin cannot delete workspace or change roles; Owner cannot change own role
      const memberProjAttempt = await request(app)
        .post(`/api/workspaces/${roleWsId}/projects`)
        .set('Authorization', `Bearer ${member2User.token}`)
        .send({ name: 'Unauthorized Project' });
      expect(memberProjAttempt.status).toBe(403);

      const adminRoleChangeAttempt = await request(app)
        .patch(`/api/workspaces/${roleWsId}/members/${member2User.id}/role`)
        .set('Authorization', `Bearer ${adminUser.token}`)
        .send({ role: 'admin' });
      expect(adminRoleChangeAttempt.status).toBe(403);

      const adminDeleteWsAttempt = await request(app)
        .delete(`/api/workspaces/${roleWsId}`)
        .set('Authorization', `Bearer ${adminUser.token}`);
      expect(adminDeleteWsAttempt.status).toBe(403);

      const ownerSelfRoleAttempt = await request(app)
        .patch(`/api/workspaces/${roleWsId}/members/${owner.id}/role`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ role: 'member' });
      expect(ownerSelfRoleAttempt.status).toBe(400);

      // Admin task permissions: Admin creates, edits, assigns, reviews, and deletes tasks; Member2 gets 403 on management ops
      const adminProjRes = await request(app)
        .post(`/api/workspaces/${roleWsId}/projects`)
        .set('Authorization', `Bearer ${adminUser.token}`)
        .send({ name: 'Admin Managed Project' });
      expect(adminProjRes.status).toBe(201);
      const roleProjId: string = adminProjRes.body.data.project.id;

      const adminTaskRes = await request(app)
        .post(`/api/projects/${roleProjId}/tasks`)
        .set('Authorization', `Bearer ${adminUser.token}`)
        .send({
          title: 'Admin Created Task',
          assignedTo: member2User.id,
          priority: 'medium',
        });
      expect(adminTaskRes.status).toBe(201);
      const roleTaskId: string = adminTaskRes.body.data.task.id;

      const member2ReassignAttempt = await request(app)
        .patch(`/api/tasks/${roleTaskId}`)
        .set('Authorization', `Bearer ${member2User.token}`)
        .send({ assignedTo: adminUser.id });
      expect(member2ReassignAttempt.status).toBe(403);

      const member2SubmitReview = await request(app)
        .patch(`/api/tasks/${roleTaskId}/status`)
        .set('Authorization', `Bearer ${member2User.token}`)
        .send({ status: 'review' });
      expect(member2SubmitReview.status).toBe(200);

      const adminApprove = await request(app)
        .patch(`/api/tasks/${roleTaskId}/status`)
        .set('Authorization', `Bearer ${adminUser.token}`)
        .send({ status: 'done' });
      expect(adminApprove.status).toBe(200);
      expect(adminApprove.body.data.task.status).toBe('done');

      const adminRequestChanges = await request(app)
        .patch(`/api/tasks/${roleTaskId}/status`)
        .set('Authorization', `Bearer ${adminUser.token}`)
        .send({ status: 'in_progress' });
      expect(adminRequestChanges.status).toBe(200);

      const adminDeleteTask = await request(app)
        .delete(`/api/tasks/${roleTaskId}`)
        .set('Authorization', `Bearer ${adminUser.token}`);
      expect(adminDeleteTask.status).toBe(200);
    } finally {
      await User.deleteMany({ email: { $in: [adminEmail, member2Email] } });
    }
  });
});
