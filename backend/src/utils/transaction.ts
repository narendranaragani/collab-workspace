import mongoose, { ClientSession } from 'mongoose';

const isTransactionUnsupportedError = (error: unknown): boolean => {
  if (!(error instanceof Error)) {
    return false;
  }

  const message = error.message.toLowerCase();
  return (
    message.includes('transaction numbers are only allowed on a replica set member') ||
    message.includes('does not support retryable writes')
  );
};

/**
 * Runs a multi-document workflow inside a MongoDB transaction when supported,
 * gracefully falling back when connected to a standalone MongoDB instance.
 */
export const runInTransaction = async <T>(
  operation: (session?: ClientSession) => Promise<T>
): Promise<T> => {
  const session = await mongoose.startSession();

  try {
    let result!: T;

    await session.withTransaction(async () => {
      result = await operation(session);
    });

    return result;
  } catch (error) {
    if (isTransactionUnsupportedError(error)) {
      return operation(undefined);
    }
    throw error;
  } finally {
    await session.endSession();
  }
};
