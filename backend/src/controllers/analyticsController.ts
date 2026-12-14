import { NextFunction, Request, Response } from 'express';
import { getOwnerAnalytics } from '../services/ownerAnalyticsService';
import { AppError } from '../utils/AppError';

export const ownerOverview = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.userId) throw new AppError('Authentication required', 401);
    const data = await getOwnerAnalytics(req.userId, req.query);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};
