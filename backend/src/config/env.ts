import path from 'node:path';
import dotenv from 'dotenv';
import type { SignOptions } from 'jsonwebtoken';

dotenv.config();

interface EnvConfig {
  PORT: number;
  NODE_ENV: 'development' | 'production' | 'test';
  CLIENT_URL: string;
  /** Allowed browser origins (CLIENT_URL plus optional comma-separated CORS_ORIGINS). */
  ALLOWED_ORIGINS: string[];
  MONGODB_URI: string;
  JWT_SECRET: string;
  JWT_EXPIRES_IN: SignOptions['expiresIn'];
  GOOGLE_CLIENT_ID: string;
  SMTP_HOST: string;
  SMTP_PORT: number;
  SMTP_SECURE: boolean;
  SMTP_USER: string;
  SMTP_PASS: string;
  SMTP_FROM: string;
  TRUST_PROXY: boolean;
  RATE_LIMIT_WINDOW_MS: number;
  RATE_LIMIT_MAX: number;
  AUTH_RATE_LIMIT_MAX: number;
  /** Directory for chat attachments (must be persistent storage in production). */
  UPLOAD_DIR: string;
}

const rawNodeEnv = process.env.NODE_ENV;
const nodeEnv: EnvConfig['NODE_ENV'] =
  rawNodeEnv === 'production' || rawNodeEnv === 'test' ? rawNodeEnv : 'development';

const toNumber = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  return value !== undefined && value !== '' && Number.isFinite(parsed) ? parsed : fallback;
};

const clientUrl = (process.env.CLIENT_URL ?? 'http://localhost:5173').replace(/\/+$/, '');
const extraOrigins = (process.env.CORS_ORIGINS ?? '')
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

export const env: EnvConfig = {
  PORT: toNumber(process.env.PORT, 5000),
  NODE_ENV: nodeEnv,
  CLIENT_URL: clientUrl,
  ALLOWED_ORIGINS: Array.from(new Set([clientUrl, ...extraOrigins])),
  MONGODB_URI: (process.env.MONGODB_URI ?? '').trim().replace(/^(["'])(.*)\1$/, '$2').trim(),
  JWT_SECRET: process.env.JWT_SECRET ?? '',
  JWT_EXPIRES_IN: (process.env.JWT_EXPIRES_IN ?? '7d') as SignOptions['expiresIn'],
  GOOGLE_CLIENT_ID: (process.env.GOOGLE_CLIENT_ID ?? '').trim(),
  SMTP_HOST: (process.env.SMTP_HOST ?? '').trim(),
  SMTP_PORT: toNumber(process.env.SMTP_PORT, 587),
  SMTP_SECURE: process.env.SMTP_SECURE === 'true',
  SMTP_USER: (process.env.SMTP_USER ?? '').trim(),
  SMTP_PASS: process.env.SMTP_PASS ?? '',
  SMTP_FROM: (process.env.SMTP_FROM ?? '').trim(),
  TRUST_PROXY: process.env.TRUST_PROXY === 'true',
  RATE_LIMIT_WINDOW_MS: toNumber(process.env.RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
  RATE_LIMIT_MAX: toNumber(process.env.RATE_LIMIT_MAX, 600),
  AUTH_RATE_LIMIT_MAX: toNumber(process.env.AUTH_RATE_LIMIT_MAX, 30),
  UPLOAD_DIR: path.resolve(process.env.UPLOAD_DIR?.trim() || path.join(process.cwd(), 'uploads')),
};

/** Fail fast on unsafe production configuration. */
export const assertProductionConfig = (): void => {
  if (env.NODE_ENV !== 'production') return;

  const problems: string[] = [];
  if (env.JWT_SECRET.length < 32 || env.JWT_SECRET.startsWith('replace_with')) {
    problems.push('JWT_SECRET must be a random string of at least 32 characters');
  }
  if (!env.MONGODB_URI) {
    problems.push('MONGODB_URI is required');
  }
  if (env.CLIENT_URL.startsWith('http://localhost')) {
    problems.push('CLIENT_URL must be set to the deployed frontend URL');
  }

  if (problems.length > 0) {
    throw new Error(`Invalid production configuration:\n - ${problems.join('\n - ')}`);
  }
};
