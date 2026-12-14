import mongoose, { Document, Model, Schema, Types } from 'mongoose';

export const CONVERSATION_TYPES = ['workspace', 'project', 'dm'] as const;
export type ConversationType = (typeof CONVERSATION_TYPES)[number];

export interface IConversation {
  workspace: Types.ObjectId;
  type: ConversationType;
  /** Set for project channels only. */
  project?: Types.ObjectId | null;
  /** Set for direct messages only: exactly two workspace members. */
  participants: Types.ObjectId[];
  /** Deterministic "<lowId>:<highId>" key so a DM pair maps to exactly one conversation. */
  dmKey?: string | null;
  lastMessageAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface IConversationDocument extends IConversation, Document {}

const conversationSchema = new Schema<IConversationDocument>(
  {
    workspace: { type: Schema.Types.ObjectId, ref: 'Workspace', required: true },
    type: { type: String, enum: CONVERSATION_TYPES, required: true },
    project: { type: Schema.Types.ObjectId, ref: 'Project', default: null },
    participants: { type: [Schema.Types.ObjectId], ref: 'User', default: [] },
    dmKey: { type: String, default: null },
    lastMessageAt: { type: Date, default: null },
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

// One general channel per workspace, one channel per project, one DM per pair.
conversationSchema.index(
  { workspace: 1 },
  { unique: true, partialFilterExpression: { type: 'workspace' } }
);
conversationSchema.index(
  { project: 1 },
  { unique: true, partialFilterExpression: { type: 'project' } }
);
conversationSchema.index(
  { workspace: 1, dmKey: 1 },
  { unique: true, partialFilterExpression: { type: 'dm' } }
);
conversationSchema.index({ workspace: 1, participants: 1, type: 1 });

export const Conversation: Model<IConversationDocument> = mongoose.model<IConversationDocument>(
  'Conversation',
  conversationSchema
);
