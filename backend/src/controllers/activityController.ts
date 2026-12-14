import { NextFunction, Request, Response } from 'express';
import { getWorkspaceActivities } from '../services/activityService';
import { AppError } from '../utils/AppError';

export const getByWorkspace = async (
  req: Request<{ workspaceId: string }>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.userId) {
      throw new AppError('Authentication required', 401);
    }

    const result = await getWorkspaceActivities(req.params.workspaceId, req.userId, req.query);

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};
