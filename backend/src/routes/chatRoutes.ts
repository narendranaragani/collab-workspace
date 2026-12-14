import { Router } from 'express';
import {
  conversationDetail,
  downloadAttachment,
  edit,
  markRead,
  messages,
  parseUpload,
  projectChannel,
  react,
  remove,
  send,
  uploadFile,
} from '../controllers/chatController';
import { authMiddleware } from '../middleware/authMiddleware';

/** Mounted at /api/chat. Workspace-scoped chat routes live in workspaceRoutes. */
const router = Router();

router.use(authMiddleware);

router.get('/projects/:projectId/channel', projectChannel);
router.get('/conversations/:conversationId', conversationDetail);
router.get('/conversations/:conversationId/messages', messages);
router.post('/conversations/:conversationId/messages', send);
router.post('/conversations/:conversationId/read', markRead);
router.post('/conversations/:conversationId/attachments', parseUpload, uploadFile);

router.patch('/messages/:messageId', edit);
router.delete('/messages/:messageId', remove);
router.post('/messages/:messageId/reactions', react);

router.get('/attachments/:attachmentId', downloadAttachment);

export default router;
