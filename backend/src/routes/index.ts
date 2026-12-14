import { Router } from 'express';
import analyticsRoutes from './analyticsRoutes';
import authRoutes from './authRoutes';
import chatRoutes from './chatRoutes';
import healthRoutes from './healthRoutes';
import invitationRoutes from './invitationRoutes';
import notificationRoutes from './notificationRoutes';
import projectRoutes from './projectRoutes';
import taskRoutes from './taskRoutes';
import workspaceRoutes from './workspaceRoutes';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/workspaces', workspaceRoutes);
router.use('/invitations', invitationRoutes);
router.use('/projects', projectRoutes);
router.use('/tasks', taskRoutes);
router.use('/chat', chatRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/notifications', notificationRoutes);

export default router;
