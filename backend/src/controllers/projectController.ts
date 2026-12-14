import { NextFunction, Request, Response } from 'express';
import {
  createProject,
  deleteProject,
  getProjectById,
  getWorkspaceProjects,
  updateProject,
} from '../services/projectService';
import { AppError } from '../utils/AppError';
import { CreateProjectInput, UpdateProjectInput } from '../validators/projectValidator';

export const create = async (
  req: Request<{ workspaceId: string }, unknown, CreateProjectInput>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.userId) {
      throw new AppError('Authentication required', 401);
    }

    const project = await createProject(req.params.workspaceId, req.userId, req.body);

    res.status(201).json({
      success: true,
      message: 'Project created successfully',
      data: { project },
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

    const result = await getWorkspaceProjects(req.params.workspaceId, req.userId, req.query);

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const getById = async (
  req: Request<{ projectId: string }>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.userId) {
      throw new AppError('Authentication required', 401);
    }

    const project = await getProjectById(req.params.projectId, req.userId);

    res.status(200).json({
      success: true,
      data: { project },
    });
  } catch (error) {
    next(error);
  }
};

export const update = async (
  req: Request<{ projectId: string }, unknown, UpdateProjectInput>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.userId) {
      throw new AppError('Authentication required', 401);
    }

    const project = await updateProject(req.params.projectId, req.userId, req.body);

    res.status(200).json({
      success: true,
      message: 'Project updated successfully',
      data: { project },
    });
  } catch (error) {
    next(error);
  }
};

export const remove = async (
  req: Request<{ projectId: string }>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.userId) {
      throw new AppError('Authentication required', 401);
    }

    await deleteProject(req.params.projectId, req.userId);

    res.status(200).json({
      success: true,
      message: 'Project deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};
