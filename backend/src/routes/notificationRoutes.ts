import { Router } from 'express';
import {
  notifications,
  readAllNotifications,
  readNotification,
} from '../controllers/chatController';
import { authMiddleware } from '../middleware/authMiddleware';

const router = Router();

router.use(authMiddleware);

router.get('/', notifications);
router.post('/read-all', readAllNotifications);
router.patch('/:notificationId/read', readNotification);

export default router;
