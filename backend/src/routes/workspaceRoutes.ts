import { Router } from 'express';
import { getByWorkspace as getWorkspaceActivities } from '../controllers/activityController';
import {
  conversations as getWorkspaceConversations,
  openDirect as openWorkspaceDirect,
  presence as getWorkspacePresenceHandler,
  search as searchWorkspaceMessages,
} from '../controllers/chatController';
import {
  create as createWorkspaceInvitation,
  getByWorkspace as getWorkspaceInvitations,
} from '../controllers/invitationController';
import {
  create as createWorkspaceProject,
  getByWorkspace as getWorkspaceProjects,
} from '../controllers/projectController';
import {
  create,
  getAll,
  getById,
  remove,
  removeMember,
  update,
  updateMemberRole,
} from '../controllers/workspaceController';
import { authMiddleware } from '../middleware/authMiddleware';
import { validateBody } from '../middleware/validateMiddleware';
import { createInvitationSchema } from '../validators/invitationValidator';
import { createProjectSchema } from '../validators/projectValidator';
import {
  createWorkspaceSchema,
  updateMemberRoleSchema,
  updateWorkspaceSchema,
} from '../validators/workspaceValidator';

const router = Router();

router.use(authMiddleware);

router.get('/', getAll);
router.post('/', validateBody(createWorkspaceSchema), create);

router.get('/:workspaceId', getById);
router.patch('/:workspaceId', validateBody(updateWorkspaceSchema), update);
router.delete('/:workspaceId', remove);

router.post(
  '/:workspaceId/invitations',
  validateBody(createInvitationSchema),
  createWorkspaceInvitation
);
router.get('/:workspaceId/invitations', getWorkspaceInvitations);

router.delete('/:workspaceId/members/:memberId', removeMember);
router.patch(
  '/:workspaceId/members/:memberId/role',
  validateBody(updateMemberRoleSchema),
  updateMemberRole
);

router.post('/:workspaceId/projects', validateBody(createProjectSchema), createWorkspaceProject);
router.get('/:workspaceId/projects', getWorkspaceProjects);

router.get('/:workspaceId/activities', getWorkspaceActivities);

router.get('/:workspaceId/chat/conversations', getWorkspaceConversations);
router.post('/:workspaceId/chat/dms', openWorkspaceDirect);
router.get('/:workspaceId/chat/search', searchWorkspaceMessages);
router.get('/:workspaceId/chat/presence', getWorkspacePresenceHandler);

export default router;
