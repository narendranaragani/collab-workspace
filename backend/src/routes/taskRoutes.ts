import { Router } from 'express';
import {
  addComment,
  getById,
  remove,
  update,
  updateStatus,
} from '../controllers/taskController';
import { authMiddleware } from '../middleware/authMiddleware';
import { validateBody } from '../middleware/validateMiddleware';
import {
  addTaskCommentSchema,
  updateTaskSchema,
  updateTaskStatusSchema,
} from '../validators/taskValidator';

const router = Router();

router.use(authMiddleware);

router.get('/:taskId', getById);
router.patch('/:taskId', validateBody(updateTaskSchema), update);
router.delete('/:taskId', remove);
router.patch('/:taskId/status', validateBody(updateTaskStatusSchema), updateStatus);
router.post('/:taskId/comments', validateBody(addTaskCommentSchema), addComment);

export default router;
