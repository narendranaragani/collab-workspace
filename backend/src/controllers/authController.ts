import { NextFunction, Request, Response } from 'express';
import {
  changePassword,
  getCurrentUser,
  loginUser,
  loginWithGoogle,
  registerUser,
  updateProfile,
} from '../services/authService';
import { AppError } from '../utils/AppError';
import {
  ChangePasswordInput,
  GoogleLoginInput,
  LoginInput,
  RegisterInput,
  UpdateProfileInput,
} from '../validators/authValidator';

export const register = async (
  req: Request<unknown, unknown, RegisterInput>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const user = await registerUser(req.body);

    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      data: { user },
    });
  } catch (error) {
    next(error);
  }
};

export const login = async (
  req: Request<unknown, unknown, LoginInput>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await loginUser(req.body);

    res.status(200).json({
      success: true,
      message: 'Login successful',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const getMe = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.userId) {
      throw new AppError('Authentication required', 401);
    }

    const user = await getCurrentUser(req.userId);

    res.status(200).json({
      success: true,
      data: { user },
    });
  } catch (error) {
    next(error);
  }
};

export const patchMe = async (
  req: Request<unknown, unknown, UpdateProfileInput>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.userId) {
      throw new AppError('Authentication required', 401);
    }

    const user = await updateProfile(req.userId, req.body);
    res.status(200).json({ success: true, message: 'Profile updated', data: { user } });
  } catch (error) {
    next(error);
  }
};

export const postChangePassword = async (
  req: Request<unknown, unknown, ChangePasswordInput>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.userId) {
      throw new AppError('Authentication required', 401);
    }

    await changePassword(req.userId, req.body);
    res.status(200).json({ success: true, message: 'Password updated' });
  } catch (error) {
    next(error);
  }
};

export const googleLogin = async (
  req: Request<unknown, unknown, GoogleLoginInput>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await loginWithGoogle(req.body.credential);
    res.status(200).json({ success: true, message: 'Login successful', data: result });
  } catch (error) {
    next(error);
  }
};
