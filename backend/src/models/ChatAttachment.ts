import mongoose, { Document, Model, Schema, Types } from 'mongoose';

export interface IChatAttachment {
  workspace: Types.ObjectId;
  conversation: Types.ObjectId;
  uploader: Types.ObjectId;
  /** Set once the attachment is bound to a sent message. */
  message?: Types.ObjectId | null;
  originalName: string;
  mimeType: string;
  size: number;
  /** Random server-generated file name on disk; never derived from user input. */
  storedName: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IChatAttachmentDocument extends IChatAttachment, Document {}

const chatAttachmentSchema = new Schema<IChatAttachmentDocument>(
  {
    workspace: { type: Schema.Types.ObjectId, ref: 'Workspace', required: true },
    conversation: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true },
    uploader: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    message: { type: Schema.Types.ObjectId, ref: 'Message', default: null },
    originalName: { type: String, required: true, maxlength: 200 },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    storedName: { type: String, required: true },
  },
  { timestamps: true }
);

chatAttachmentSchema.index({ conversation: 1 });
chatAttachmentSchema.index({ message: 1 });

export const ChatAttachment: Model<IChatAttachmentDocument> =
  mongoose.model<IChatAttachmentDocument>('ChatAttachment', chatAttachmentSchema);
