import mongoose, { Document, Model, Schema, Types } from 'mongoose';

/** Per-user read position in a conversation; drives unread counts and read receipts. */
export interface IConversationState {
  conversation: Types.ObjectId;
  user: Types.ObjectId;
  lastReadAt: Date;
}

export interface IConversationStateDocument extends IConversationState, Document {}

const conversationStateSchema = new Schema<IConversationStateDocument>(
  {
    conversation: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    lastReadAt: { type: Date, required: true },
  },
  { timestamps: true }
);

conversationStateSchema.index({ conversation: 1, user: 1 }, { unique: true });
conversationStateSchema.index({ user: 1 });

export const ConversationState: Model<IConversationStateDocument> =
  mongoose.model<IConversationStateDocument>('ConversationState', conversationStateSchema);
