import mongoose, { Document, Model, Schema, Types } from 'mongoose';

export const ACTIVITY_ACTIONS = [
  'workspace.created',
  'workspace.updated',
  'workspace.deleted',
  'member.invited',
  'member.joined',
  'member.invitation_rejected',
  'member.removed',
  'member.role_updated',
  'project.created',
  'project.updated',
  'project.deleted',
  'task.created',
  'task.updated',
  'task.deleted',
  'task.status_changed',
] as const;

export type ActivityAction = (typeof ACTIVITY_ACTIONS)[number];

export interface IActivity {
  workspace: Types.ObjectId;
  project?: Types.ObjectId | null;
  task?: Types.ObjectId | null;
  actor: Types.ObjectId;
  action: ActivityAction;
  description: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IActivityDocument extends IActivity, Document {}

const activitySchema = new Schema<IActivityDocument>(
  {
    workspace: {
      type: Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
    },
    project: {
      type: Schema.Types.ObjectId,
      ref: 'Project',
      default: null,
    },
    task: {
      type: Schema.Types.ObjectId,
      ref: 'Task',
      default: null,
    },
    actor: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    action: {
      type: String,
      enum: ACTIVITY_ACTIONS,
      required: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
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

activitySchema.index({ workspace: 1, createdAt: -1 });
activitySchema.index({ project: 1, createdAt: -1 });

export const Activity: Model<IActivityDocument> = mongoose.model<IActivityDocument>(
  'Activity',
  activitySchema
);
