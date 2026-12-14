import { Router } from 'express';
import { ownerOverview } from '../controllers/analyticsController';
import { authMiddleware } from '../middleware/authMiddleware';

const router = Router();

router.use(authMiddleware);
router.get('/owner', ownerOverview);

export default router;
