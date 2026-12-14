/**
 * Empties every application collection so the app starts with no data.
 *
 *   npm run reset-data           -> dry run, only prints document counts
 *   npm run reset-data -- --yes  -> permanently deletes all documents
 *
 * Collections and indexes are kept. Refuses to run when NODE_ENV=production
 * unless ALLOW_PRODUCTION_RESET=true is also set.
 */
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database';
import { env } from '../config/env';
import { Activity } from '../models/Activity';
import { Invitation } from '../models/Invitation';
import { Project } from '../models/Project';
import { Task } from '../models/Task';
import { User } from '../models/User';
import { Workspace } from '../models/Workspace';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const MODELS: [string, mongoose.Model<any>][] = [
  ['users', User],
  ['workspaces', Workspace],
  ['projects', Project],
  ['tasks', Task],
  ['activities', Activity],
  ['invitations', Invitation],
];

const run = async (): Promise<void> => {
  const confirmed = process.argv.includes('--yes');

  if (env.NODE_ENV === 'production' && process.env.ALLOW_PRODUCTION_RESET !== 'true') {
    throw new Error('Refusing to reset a production database (set ALLOW_PRODUCTION_RESET=true to override).');
  }

  await connectDatabase();
  console.log(`[reset] Database: ${mongoose.connection.name}`);

  for (const [label, model] of MODELS) {
    const before = await model.estimatedDocumentCount();
    if (confirmed) {
      const { deletedCount } = await model.deleteMany({});
      console.log(`[reset] ${label}: deleted ${deletedCount} (had ${before})`);
    } else {
      console.log(`[reset] ${label}: ${before} documents`);
    }
  }

  console.log(confirmed ? '[reset] Done. All data removed.' : '[reset] Dry run only. Re-run with --yes to delete.');
};

run()
  .catch((error: unknown) => {
    console.error('[reset] Failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
