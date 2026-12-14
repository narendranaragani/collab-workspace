import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from './AppError';

export interface AccessTokenPayload {
  userId: string;
}

export const signAccessToken = (userId: string): string => {
  if (!env.JWT_SECRET) {
    throw new Error('JWT_SECRET is missing. Set it in backend/.env before signing tokens.');
  }

  const payload: AccessTokenPayload = { userId };

  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN,
    subject: userId,
  });
};

export const verifyAccessToken = (token: string): AccessTokenPayload => {
  if (!env.JWT_SECRET) {
    throw new Error('JWT_SECRET is missing. Set it in backend/.env before verifying tokens.');
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET);

    if (typeof decoded === 'string' || !decoded || typeof decoded.userId !== 'string') {
      throw new AppError('Invalid token payload', 401);
    }

    return { userId: decoded.userId };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError('Invalid or expired token', 401);
  }
};
