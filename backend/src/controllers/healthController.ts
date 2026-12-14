import { Request, Response } from 'express';
import { getDatabaseStatus } from '../config/database';
import { env } from '../config/env';

export const getHealth = (_req: Request, res: Response): void => {
  const databaseStatus = getDatabaseStatus();

  res.status(200).json({
    success: true,
    message: 'Collab Workspace API is healthy',
    environment: env.NODE_ENV,
    database: databaseStatus,
    timestamp: new Date().toISOString(),
  });
};
