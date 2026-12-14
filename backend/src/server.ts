import http from 'node:http';
import mongoose from 'mongoose';
import app from './app';
import { connectDatabase } from './config/database';
import { assertProductionConfig, env } from './config/env';
import { initSocketServer } from './socket';

const SHUTDOWN_TIMEOUT_MS = 10_000;

const startServer = async (): Promise<void> => {
  try {
    assertProductionConfig();
    await connectDatabase();

    const httpServer = http.createServer(app);
    const io = initSocketServer(httpServer);

    httpServer.listen(env.PORT, () => {
      console.log(
        `[server] Collab Workspace API running on http://localhost:${env.PORT} (${env.NODE_ENV})`
      );
    });

    let shuttingDown = false;
    const shutdown = (signal: string): void => {
      if (shuttingDown) return;
      shuttingDown = true;
      console.log(`[server] ${signal} received, shutting down gracefully...`);

      const forceExit = setTimeout(() => {
        console.error('[server] Shutdown timed out, forcing exit');
        process.exit(1);
      }, SHUTDOWN_TIMEOUT_MS);
      forceExit.unref();

      void io
        .close()
        .then(() => mongoose.connection.close())
        .then(() => process.exit(0))
        .catch((error: unknown) => {
          console.error('[server] Error during shutdown:', error);
          process.exit(1);
        });
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('unhandledRejection', (reason) => {
      console.error('[server] Unhandled promise rejection:', reason);
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown startup error';
    console.error(`[server] Failed to start server: ${message}`);
    process.exit(1);
  }
};

void startServer();
