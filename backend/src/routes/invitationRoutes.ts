import { Router } from 'express';
import {
  accept,
  acceptById,
  getMyPending,
  reject,
  rejectById,
} from '../controllers/invitationController';
import { authMiddleware } from '../middleware/authMiddleware';

const router = Router();

router.use(authMiddleware);

router.get('/pending', getMyPending);
router.post('/id/:invitationId/accept', acceptById);
router.post('/id/:invitationId/reject', rejectById);
router.post('/:token/accept', accept);
router.post('/:token/reject', reject);

export default router;
