import { NextFunction, Request, Response } from 'express';
import {
  addTaskComment,
  createTask,
  deleteTask,
  getProjectBoard,
  getProjectTasks,
  getTaskById,
  moveTaskStatus,
  updateTask,
} from '../services/taskService';
import { AppError } from '../utils/AppError';
import {
  AddTaskCommentInput,
  CreateTaskInput,
  UpdateTaskInput,
  UpdateTaskStatusInput,
} from '../validators/taskValidator';

export const create = async (
  req: Request<{ projectId: string }, unknown, CreateTaskInput>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.userId) {
      throw new AppError('Authentication required', 401);
    }

    const task = await createTask(req.params.projectId, req.userId, req.body);

    res.status(201).json({
      success: true,
      message: 'Task created successfully',
      data: { task },
    });
  } catch (error) {
    next(error);
  }
};

export const getByProject = async (
  req: Request<{ projectId: string }>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.userId) {
      throw new AppError('Authentication required', 401);
    }

    const result = await getProjectTasks(req.params.projectId, req.userId, req.query);

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const getBoard = async (
  req: Request<{ projectId: string }>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.userId) {
      throw new AppError('Authentication required', 401);
    }

    const board = await getProjectBoard(req.params.projectId, req.userId, req.query);

    res.status(200).json({
      success: true,
      data: board,
    });
  } catch (error) {
    next(error);
  }
};

export const getById = async (
  req: Request<{ taskId: string }>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.userId) {
      throw new AppError('Authentication required', 401);
    }

    const task = await getTaskById(req.params.taskId, req.userId);

    res.status(200).json({
      success: true,
      data: { task },
    });
  } catch (error) {
    next(error);
  }
};

export const update = async (
  req: Request<{ taskId: string }, unknown, UpdateTaskInput>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.userId) {
      throw new AppError('Authentication required', 401);
    }

    const task = await updateTask(req.params.taskId, req.userId, req.body);

    res.status(200).json({
      success: true,
      message: 'Task updated successfully',
      data: { task },
    });
  } catch (error) {
    next(error);
  }
};

export const updateStatus = async (
  req: Request<{ taskId: string }, unknown, UpdateTaskStatusInput>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.userId) {
      throw new AppError('Authentication required', 401);
    }

    const task = await moveTaskStatus(req.params.taskId, req.userId, req.body);

    res.status(200).json({
      success: true,
      message: 'Task status updated successfully',
      data: { task },
    });
  } catch (error) {
    next(error);
  }
};

export const remove = async (
  req: Request<{ taskId: string }>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.userId) {
      throw new AppError('Authentication required', 401);
    }

    await deleteTask(req.params.taskId, req.userId);

    res.status(200).json({
      success: true,
      message: 'Task deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};

export const addComment = async (
  req: Request<{ taskId: string }, unknown, AddTaskCommentInput>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.userId) {
      throw new AppError('Authentication required', 401);
    }

    const task = await addTaskComment(req.params.taskId, req.userId, req.body);

    res.status(201).json({
      success: true,
      message: 'Comment added successfully',
      data: { task },
    });
  } catch (error) {
    next(error);
  }
};
