import mongoose, { Document, Model, Schema, Types } from 'mongoose';

export const INVITATION_ROLES = ['admin', 'member'] as const;
export type InvitationRole = (typeof INVITATION_ROLES)[number];

export const INVITATION_STATUSES = [
  'pending',
  'accepted',
  'rejected',
  'revoked',
  'expired',
] as const;
export type InvitationStatus = (typeof INVITATION_STATUSES)[number];

export interface IInvitation {
  workspace: Types.ObjectId;
  email: string;
  role: InvitationRole;
  tokenHash: string;
  invitedBy: Types.ObjectId;
  status: InvitationStatus;
  expiresAt: Date;
  acceptedBy?: Types.ObjectId | null;
  acceptedAt?: Date | null;
  rejectedBy?: Types.ObjectId | null;
  rejectedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface IInvitationDocument extends IInvitation, Document {}

const invitationSchema = new Schema<IInvitationDocument>(
  {
    workspace: {
      type: Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
    },
    email: {
      type: String,
      required: [true, 'Invitee email is required'],
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
    },
    role: {
      type: String,
      enum: {
        values: INVITATION_ROLES,
        message: 'Invitation role must be admin or member',
      },
      required: true,
      default: 'member',
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
      select: false,
    },
    invitedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    status: {
      type: String,
      enum: INVITATION_STATUSES,
      required: true,
      default: 'pending',
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    acceptedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    acceptedAt: {
      type: Date,
      default: null,
    },
    rejectedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    rejectedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.tokenHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

invitationSchema.index({ workspace: 1, email: 1, status: 1 });
invitationSchema.index({ workspace: 1, createdAt: -1 });
invitationSchema.index({ email: 1, status: 1, expiresAt: 1 });

export const Invitation: Model<IInvitationDocument> = mongoose.model<IInvitationDocument>(
  'Invitation',
  invitationSchema
);
