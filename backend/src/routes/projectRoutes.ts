import { Router } from 'express';
import { getById, remove, update } from '../controllers/projectController';
import {
  create as createProjectTask,
  getBoard,
  getByProject as getProjectTasks,
} from '../controllers/taskController';
import { authMiddleware } from '../middleware/authMiddleware';
import { validateBody } from '../middleware/validateMiddleware';
import { updateProjectSchema } from '../validators/projectValidator';
import { createTaskSchema } from '../validators/taskValidator';

const router = Router();

router.use(authMiddleware);

router.get('/:projectId', getById);
router.patch('/:projectId', validateBody(updateProjectSchema), update);
router.delete('/:projectId', remove);

router.post('/:projectId/tasks', validateBody(createTaskSchema), createProjectTask);
router.get('/:projectId/tasks', getProjectTasks);
router.get('/:projectId/board', getBoard);

export default router;
