import { NextFunction, Request, RequestHandler, Response } from 'express';
import multer from 'multer';
import {
  deleteMessage,
  editMessage,
  getConversation,
  getOrCreateDirectConversation,
  getProjectChannel,
  getWorkspacePresence,
  listConversations,
  listMessages,
  markConversationRead,
  searchMessages,
  sendMessage,
  toggleReaction,
} from '../services/chatService';
import { openAttachment, uploadAttachment } from '../services/chatAttachmentService';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/notificationService';
import { AppError } from '../utils/AppError';
import { MAX_UPLOAD_BYTES } from '../utils/fileValidation';

type Params = Record<string, string>;

/** Wraps an async service call: authenticates, runs it, sends `{ success, data }`. */
const handle =
  (
    run: (req: Request<Params>, userId: string, res: Response) => Promise<unknown>,
    status = 200
  ): RequestHandler<Params> =>
  async (req: Request<Params>, res: Response, next: NextFunction) => {
    try {
      if (!req.userId) throw new AppError('Authentication required', 401);
      const data = await run(req, req.userId, res);
      if (data !== undefined) res.status(status).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

export const conversations = handle((req, userId) =>
  listConversations(req.params.workspaceId, userId)
);
export const openDirect = handle(async (req, userId) => {
  const body = (req.body ?? {}) as { userId?: unknown };
  if (typeof body.userId !== 'string') throw new AppError('userId is required', 400);
  return { conversation: await getOrCreateDirectConversation(req.params.workspaceId, userId, body.userId) };
});
export const search = handle((req, userId) =>
  searchMessages(req.params.workspaceId, userId, req.query)
);
export const presence = handle((req, userId) =>
  getWorkspacePresence(req.params.workspaceId, userId)
);
export const projectChannel = handle(async (req, userId) => ({
  conversation: await getProjectChannel(req.params.projectId, userId),
}));
export const conversationDetail = handle(async (req, userId) => ({
  conversation: await getConversation(req.params.conversationId, userId),
}));
export const messages = handle((req, userId) =>
  listMessages(req.params.conversationId, userId, req.query)
);
export const send = handle(
  async (req, userId) => ({
    message: await sendMessage(req.params.conversationId, userId, req.body ?? {}),
  }),
  201
);
export const markRead = handle((req, userId) =>
  markConversationRead(req.params.conversationId, userId)
);
export const edit = handle(async (req, userId) => ({
  message: await editMessage(req.params.messageId, userId, (req.body ?? {}).text),
}));
export const remove = handle(async (req, userId) => ({
  message: await deleteMessage(req.params.messageId, userId),
}));
export const react = handle((req, userId) =>
  toggleReaction(req.params.messageId, userId, (req.body ?? {}).emoji)
);

export const notifications = handle((req, userId) => listNotifications(userId, req.query));
export const readNotification = handle((req, userId) =>
  markNotificationRead(req.params.notificationId, userId)
);
export const readAllNotifications = handle((req, userId) =>
  markAllNotificationsRead(userId, (req.body ?? {}).workspaceId)
);

/* ---------------------------------------------------------- Attachments */

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 0 },
});

export const parseUpload: RequestHandler<Params> = (req, res, next) => {
  upload.single('file')(req, res, (error?: unknown) => {
    if (error instanceof multer.MulterError) {
      next(
        new AppError(
          error.code === 'LIMIT_FILE_SIZE' ? 'File is too large (max 5 MB)' : 'Invalid upload',
          error.code === 'LIMIT_FILE_SIZE' ? 413 : 400
        )
      );
      return;
    }
    next(error);
  });
};

export const uploadFile = handle(
  async (req, userId) => ({
    attachment: await uploadAttachment(req.params.conversationId, userId, req.file),
  }),
  201
);

export const downloadAttachment = handle(async (req, userId, res) => {
  const { attachment, stream } = await openAttachment(req.params.attachmentId, userId);
  const isImage = attachment.mimeType.startsWith('image/');
  const safeName = encodeURIComponent(attachment.originalName);

  res.setHeader('Content-Type', attachment.mimeType);
  res.setHeader('Content-Length', String(attachment.size));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.setHeader(
    'Content-Disposition',
    `${isImage ? 'inline' : 'attachment'}; filename*=UTF-8''${safeName}`
  );
  stream.on('error', () => res.destroy());
  stream.pipe(res);
  return undefined;
});
