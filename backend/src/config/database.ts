import dns from 'node:dns';
import mongoose from 'mongoose';
import { env } from './env';

export type DatabaseStatus = 'connected' | 'disconnected' | 'connecting' | 'disconnecting';

const READY_STATE_MAP: Record<number, DatabaseStatus> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

let listenersRegistered = false;

export const getDatabaseStatus = (): DatabaseStatus => {
  return READY_STATE_MAP[mongoose.connection.readyState] ?? 'disconnected';
};

const ensureSrvDnsServers = (): void => {
  if (!env.MONGODB_URI.startsWith('mongodb+srv://')) {
    return;
  }

  const currentServers = dns.getServers();
  const onlyLoopback =
    currentServers.length > 0 &&
    currentServers.every((server) => server === '127.0.0.1' || server === '::1');

  if (onlyLoopback) {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
    console.warn('[database] Loopback DNS detected; using 8.8.8.8, 1.1.1.1 for SRV lookup.');
  }
};

const formatDatabaseError = (error: unknown): Error => {
  const rawMessage = error instanceof Error ? error.message : String(error);

  if (rawMessage.includes('tlsv1 alert internal error') || rawMessage.includes('alert number 80')) {
    return new Error(
      `MongoDB Atlas rejected the TLS handshake (${rawMessage}). Add your current IP address in MongoDB Atlas -> Network Access -> IP Access List.`
    );
  }

  if (rawMessage.toLowerCase().includes('authentication failed') || rawMessage.includes('bad auth')) {
    return new Error(
      `MongoDB authentication failed (${rawMessage}). Verify your username/password in backend/.env and remove any < > brackets around the password.`
    );
  }

  if (rawMessage.toLowerCase().includes('invalid connection string')) {
    return new Error(`${rawMessage}. ${describeUriProblem(env.MONGODB_URI)}`);
  }

  return error instanceof Error ? error : new Error(rawMessage);
};

/** Explains why a URI is malformed without revealing the password. */
const describeUriProblem = (uri: string): string => {
  const match = /^(mongodb(?:\+srv)?):\/\/(.*)$/.exec(uri);
  if (!match) {
    return 'The value must start with mongodb+srv:// (check for quotes, spaces or a pasted "MONGODB_URI=" prefix).';
  }
  const rest = match[2];
  const at = rest.lastIndexOf('@');
  if (at === -1) {
    return 'No "@" found: the format is mongodb+srv://USER:PASSWORD@HOST/DB.';
  }
  const credentials = rest.slice(0, at);
  const hostPart = rest.slice(at + 1);
  const password = credentials.slice(credentials.indexOf(':') + 1);
  if (/[@/?#\s]/.test(password) || /%(?![0-9A-Fa-f]{2})/.test(password)) {
    return 'The password contains characters that must be URL-encoded (@ / ? # space %). Use a letters-and-numbers password or encode it.';
  }
  if (/\s/.test(uri)) {
    return 'The value contains whitespace or a line break.';
  }
  const host = hostPart.split(/[/?]/)[0];
  if (!host || !host.includes('.')) {
    return `The host looks wrong (got "${host}"). Expected something like cluster0.xxxxx.mongodb.net.`;
  }
  return `Host "${host}" looks fine; check the user/password section and the ?options part.`;
};

export const connectDatabase = async (): Promise<void> => {
  if (!env.MONGODB_URI) {
    throw new Error('MONGODB_URI is missing. Set it in backend/.env before starting the server.');
  }

  if (env.MONGODB_URI.includes('<db_password>')) {
    throw new Error(
      'MONGODB_URI still contains the <db_password> placeholder. Replace it with your MongoDB Atlas password in backend/.env.'
    );
  }

  if (/:<[^>]+>@/.test(env.MONGODB_URI)) {
    console.warn(
      '[database] Warning: MONGODB_URI password appears wrapped in < >. Remove < and > unless they are part of the literal password.'
    );
  }

  ensureSrvDnsServers();

  if (!listenersRegistered) {
    mongoose.connection.on('error', (error) => {
      console.error('[database] MongoDB connection error:', error.message);
    });

    mongoose.connection.on('disconnected', () => {
      console.warn('[database] MongoDB disconnected');
    });

    listenersRegistered = true;
  }

  try {
    const connection = await mongoose.connect(env.MONGODB_URI, {
      serverSelectionTimeoutMS: 5000,
    });

    console.log(
      `[database] MongoDB connected: ${connection.connection.host}/${connection.connection.name}`
    );
  } catch (error) {
    throw formatDatabaseError(error);
  }
};
