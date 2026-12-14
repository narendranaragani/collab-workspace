import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env';
import { ChatAttachment, IChatAttachmentDocument } from '../models/ChatAttachment';
import { AppError } from '../utils/AppError';
import {
  MAX_UPLOAD_BYTES,
  detectAllowedFile,
  sanitizeFileName,
} from '../utils/fileValidation';
import { assertValidObjectId } from '../utils/validation';
import { requireConversationAccess } from './chatAccessService';

export interface AttachmentDto {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  isImage: boolean;
  url: string;
}

const chatDir = (): string => path.join(env.UPLOAD_DIR, 'chat');

export const toAttachmentDto = (a: {
  _id: { toString(): string };
  originalName: string;
  mimeType: string;
  size: number;
}): AttachmentDto => ({
  id: a._id.toString(),
  name: a.originalName,
  mimeType: a.mimeType,
  size: a.size,
  isImage: a.mimeType.startsWith('image/'),
  url: `/chat/attachments/${a._id.toString()}`,
});

export const uploadAttachment = async (
  conversationId: string,
  userId: string,
  file: { buffer: Buffer; originalname: string; size: number } | undefined
): Promise<AttachmentDto> => {
  const { conversation } = await requireConversationAccess(conversationId, userId);

  if (!file || file.size === 0) {
    throw new AppError('No file uploaded', 400);
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new AppError('File is too large (max 5 MB)', 413);
  }

  const detected = detectAllowedFile(file.buffer, file.originalname);
  if (!detected) {
    throw new AppError(
      'Unsupported or mismatched file type. Allowed: images (png, jpg, gif, webp), pdf, txt, csv, zip, docx, xlsx, pptx',
      415
    );
  }

  const storedName = `${randomUUID()}${detected.extension}`;
  await fsp.mkdir(chatDir(), { recursive: true });
  await fsp.writeFile(path.join(chatDir(), storedName), file.buffer, { flag: 'wx' });

  const created = await ChatAttachment.create({
    workspace: conversation.workspace,
    conversation: conversation._id,
    uploader: userId,
    originalName: sanitizeFileName(file.originalname),
    mimeType: detected.mimeType,
    size: file.size,
    storedName,
  });

  return toAttachmentDto(created);
};

export interface AttachmentFile {
  attachment: IChatAttachmentDocument;
  stream: fs.ReadStream;
}

export const openAttachment = async (
  attachmentId: string,
  userId: string
): Promise<AttachmentFile> => {
  assertValidObjectId(attachmentId, 'attachment ID');
  const attachment = await ChatAttachment.findById(attachmentId);
  if (!attachment) {
    throw new AppError('Attachment not found', 404);
  }

  // Same rules as reading the conversation the file belongs to.
  await requireConversationAccess(attachment.conversation.toString(), userId);

  // Files not yet attached to a message are visible to their uploader only.
  if (!attachment.message && attachment.uploader.toString() !== userId) {
    throw new AppError('Attachment not found', 404);
  }

  const filePath = path.join(chatDir(), path.basename(attachment.storedName));
  try {
    await fsp.access(filePath);
  } catch {
    throw new AppError('Attachment file is no longer available', 404);
  }

  return { attachment, stream: fs.createReadStream(filePath) };
};

export const deleteAttachmentFiles = async (
  attachments: Array<{ storedName: string }>
): Promise<void> => {
  await Promise.all(
    attachments.map((a) =>
      fsp.unlink(path.join(chatDir(), path.basename(a.storedName))).catch(() => undefined)
    )
  );
};
