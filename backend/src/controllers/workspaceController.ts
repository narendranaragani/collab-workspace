import { NextFunction, Request, Response } from 'express';
import {
  createWorkspace,
  deleteWorkspace,
  getUserWorkspaces,
  getWorkspaceById,
  removeWorkspaceMember,
  updateWorkspace,
  updateWorkspaceMemberRole,
} from '../services/workspaceService';
import { AppError } from '../utils/AppError';
import {
  CreateWorkspaceInput,
  UpdateMemberRoleInput,
  UpdateWorkspaceInput,
} from '../validators/workspaceValidator';

export const create = async (
  req: Request<unknown, unknown, CreateWorkspaceInput>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.userId) {
      throw new AppError('Authentication required', 401);
    }

    const workspace = await createWorkspace(req.userId, req.body);

    res.status(201).json({
      success: true,
      message: 'Workspace created successfully',
      data: { workspace },
    });
  } catch (error) {
    next(error);
  }
};

export const getAll = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.userId) {
      throw new AppError('Authentication required', 401);
    }

    const result = await getUserWorkspaces(req.userId, req.query);

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const getById = async (
  req: Request<{ workspaceId: string }>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.userId) {
      throw new AppError('Authentication required', 401);
    }

    const workspace = await getWorkspaceById(req.params.workspaceId, req.userId);

    res.status(200).json({
      success: true,
      data: { workspace },
    });
  } catch (error) {
    next(error);
  }
};

export const update = async (
  req: Request<{ workspaceId: string }, unknown, UpdateWorkspaceInput>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.userId) {
      throw new AppError('Authentication required', 401);
    }

    const workspace = await updateWorkspace(req.params.workspaceId, req.userId, req.body);

    res.status(200).json({
      success: true,
      message: 'Workspace updated successfully',
      data: { workspace },
    });
  } catch (error) {
    next(error);
  }
};

export const remove = async (
  req: Request<{ workspaceId: string }>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.userId) {
      throw new AppError('Authentication required', 401);
    }

    await deleteWorkspace(req.params.workspaceId, req.userId);

    res.status(200).json({
      success: true,
      message: 'Workspace deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};

export const removeMember = async (
  req: Request<{ workspaceId: string; memberId: string }>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.userId) {
      throw new AppError('Authentication required', 401);
    }

    const workspace = await removeWorkspaceMember(
      req.params.workspaceId,
      req.params.memberId,
      req.userId
    );

    res.status(200).json({
      success: true,
      message: 'Member removed from workspace',
      data: { workspace },
    });
  } catch (error) {
    next(error);
  }
};

export const updateMemberRole = async (
  req: Request<{ workspaceId: string; memberId: string }, unknown, UpdateMemberRoleInput>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.userId) {
      throw new AppError('Authentication required', 401);
    }

    const workspace = await updateWorkspaceMemberRole(
      req.params.workspaceId,
      req.params.memberId,
      req.userId,
      req.body.role
    );

    res.status(200).json({
      success: true,
      message: 'Member role updated successfully',
      data: { workspace },
    });
  } catch (error) {
    next(error);
  }
};
