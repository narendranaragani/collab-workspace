import { NextFunction, Request, Response } from 'express';
import {
  acceptInvitation,
  acceptInvitationById,
  createInvitation,
  getMyPendingInvitations,
  getWorkspaceInvitations,
  rejectInvitation,
  rejectInvitationById,
} from '../services/invitationService';
import { AppError } from '../utils/AppError';
import { CreateInvitationInput } from '../validators/invitationValidator';

export const create = async (
  req: Request<{ workspaceId: string }, unknown, CreateInvitationInput>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.userId) {
      throw new AppError('Authentication required', 401);
    }

    const result = await createInvitation(req.params.workspaceId, req.userId, req.body);

    res.status(201).json({
      success: true,
      message: 'Invitation created successfully',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const getByWorkspace = async (
  req: Request<{ workspaceId: string }>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.userId) {
      throw new AppError('Authentication required', 401);
    }

    const result = await getWorkspaceInvitations(req.params.workspaceId, req.userId, req.query);

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const accept = async (
  req: Request<{ token: string }>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.userId) {
      throw new AppError('Authentication required', 401);
    }

    const workspace = await acceptInvitation(req.params.token, req.userId);

    res.status(200).json({
      success: true,
      message: 'Invitation accepted successfully',
      data: { workspace },
    });
  } catch (error) {
    next(error);
  }
};

export const getMyPending = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.userId) {
      throw new AppError('Authentication required', 401);
    }

    const result = await getMyPendingInvitations(req.userId);

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const acceptById = async (
  req: Request<{ invitationId: string }>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.userId) {
      throw new AppError('Authentication required', 401);
    }

    const workspace = await acceptInvitationById(req.params.invitationId, req.userId);

    res.status(200).json({
      success: true,
      message: 'Invitation accepted successfully',
      data: { workspace },
    });
  } catch (error) {
    next(error);
  }
};

export const rejectById = async (
  req: Request<{ invitationId: string }>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.userId) {
      throw new AppError('Authentication required', 401);
    }

    const invitation = await rejectInvitationById(req.params.invitationId, req.userId);

    res.status(200).json({
      success: true,
      message: 'Invitation declined',
      data: { invitation },
    });
  } catch (error) {
    next(error);
  }
};

export const reject = async (
  req: Request<{ token: string }>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.userId) {
      throw new AppError('Authentication required', 401);
    }

    const invitation = await rejectInvitation(req.params.token, req.userId);

    res.status(200).json({
      success: true,
      message: 'Invitation declined',
      data: { invitation },
    });
  } catch (error) {
    next(error);
  }
};
