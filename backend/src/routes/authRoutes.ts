import { Router } from 'express';
import { getMe, googleLogin, login, patchMe, postChangePassword, register } from '../controllers/authController';
import { authMiddleware } from '../middleware/authMiddleware';
import { validateBody } from '../middleware/validateMiddleware';
import {
  changePasswordSchema,
  googleLoginSchema,
  loginSchema,
  registerSchema,
  updateProfileSchema,
} from '../validators/authValidator';

const router = Router();

router.post('/register', validateBody(registerSchema), register);
router.post('/login', validateBody(loginSchema), login);
router.post('/google', validateBody(googleLoginSchema), googleLogin);
router.get('/me', authMiddleware, getMe);
router.patch('/me', authMiddleware, validateBody(updateProfileSchema), patchMe);
router.post(
  '/change-password',
  authMiddleware,
  validateBody(changePasswordSchema),
  postChangePassword
);

export default router;
