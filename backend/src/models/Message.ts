import mongoose, { Document, Model, Schema, Types } from 'mongoose';

export const MESSAGE_MAX_LENGTH = 4000;

export interface IReaction {
  emoji: string;
  users: Types.ObjectId[];
}

export interface IMessage {
  conversation: Types.ObjectId;
  workspace: Types.ObjectId;
  project?: Types.ObjectId | null;
  sender: Types.ObjectId;
  text: string;
  attachments: Types.ObjectId[];
  replyTo?: Types.ObjectId | null;
  mentions: Types.ObjectId[];
  reactions: IReaction[];
  editedAt?: Date | null;
  deletedAt?: Date | null;
  deletedBy?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface IMessageDocument extends IMessage, Document {}

const reactionSchema = new Schema<IReaction>(
  {
    emoji: { type: String, required: true, maxlength: 32 },
    users: { type: [Schema.Types.ObjectId], ref: 'User', default: [] },
  },
  { _id: false }
);

const messageSchema = new Schema<IMessageDocument>(
  {
    conversation: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true },
    workspace: { type: Schema.Types.ObjectId, ref: 'Workspace', required: true },
    project: { type: Schema.Types.ObjectId, ref: 'Project', default: null },
    sender: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, default: '', maxlength: MESSAGE_MAX_LENGTH },
    attachments: { type: [Schema.Types.ObjectId], ref: 'ChatAttachment', default: [] },
    replyTo: { type: Schema.Types.ObjectId, ref: 'Message', default: null },
    mentions: { type: [Schema.Types.ObjectId], ref: 'User', default: [] },
    reactions: { type: [reactionSchema], default: [] },
    editedAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

messageSchema.index({ conversation: 1, _id: -1 });
messageSchema.index({ workspace: 1, conversation: 1, createdAt: -1 });

export const Message: Model<IMessageDocument> = mongoose.model<IMessageDocument>(
  'Message',
  messageSchema
);
