import mongoose, { Document, Model, Schema, Types } from 'mongoose';

export const TASK_STATUSES = ['todo', 'in_progress', 'review', 'done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const TASK_COMMENT_KINDS = ['comment', 'note', 'blocker'] as const;
export type TaskCommentKind = (typeof TASK_COMMENT_KINDS)[number];

export interface ITaskComment {
  _id: Types.ObjectId;
  author: Types.ObjectId;
  authorName: string;
  body: string;
  kind: TaskCommentKind;
  createdAt: Date;
}

export interface ITaskChecklistItem {
  _id: Types.ObjectId;
  text: string;
  done: boolean;
}

export interface ITask {
  labels: string[];
  checklist: ITaskChecklistItem[];
  title: string;
  description: string;
  implementationNotes: string;
  blockerNote: string;
  comments: ITaskComment[];
  project: Types.ObjectId;
  workspace: Types.ObjectId;
  assignedTo?: Types.ObjectId | null;
  createdBy: Types.ObjectId;
  status: TaskStatus;
  priority: TaskPriority;
  position: number;
  dueDate?: Date | null;
  /** Set when the task enters `done`, cleared when it leaves it. Older rows fall back to updatedAt. */
  completedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ITaskDocument extends ITask, Document {}

const taskCommentSchema = new Schema<ITaskComment>(
  {
    author: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    authorName: {
      type: String,
      required: true,
      trim: true,
    },
    body: {
      type: String,
      required: [true, 'Comment text is required'],
      trim: true,
      minlength: [1, 'Comment cannot be empty'],
      maxlength: [2000, 'Comment must not exceed 2000 characters'],
    },
    kind: {
      type: String,
      enum: TASK_COMMENT_KINDS,
      required: true,
      default: 'comment',
    },
    createdAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  { _id: true }
);

const checklistItemSchema = new Schema<ITaskChecklistItem>(
  {
    text: { type: String, required: true, trim: true, minlength: 1, maxlength: 200 },
    done: { type: Boolean, default: false },
  },
  { _id: true }
);

const taskSchema = new Schema<ITaskDocument>(
  {
    labels: { type: [{ type: String, trim: true, maxlength: 30 }], default: [] },
    checklist: { type: [checklistItemSchema], default: [] },
    title: {
      type: String,
      required: [true, 'Task title is required'],
      trim: true,
      minlength: [2, 'Task title must be at least 2 characters long'],
      maxlength: [200, 'Task title must not exceed 200 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [2000, 'Task description must not exceed 2000 characters'],
      default: '',
    },
    implementationNotes: {
      type: String,
      trim: true,
      maxlength: [4000, 'Implementation notes must not exceed 4000 characters'],
      default: '',
    },
    blockerNote: {
      type: String,
      trim: true,
      maxlength: [1000, 'Blocker note must not exceed 1000 characters'],
      default: '',
    },
    comments: {
      type: [taskCommentSchema],
      default: [],
    },
    project: {
      type: Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
    },
    workspace: {
      type: Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
    },
    assignedTo: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    status: {
      type: String,
      enum: {
        values: TASK_STATUSES,
        message: 'Task status must be todo, in_progress, review, or done',
      },
      required: true,
      default: 'todo',
    },
    priority: {
      type: String,
      enum: {
        values: TASK_PRIORITIES,
        message: 'Task priority must be low, medium, high, or urgent',
      },
      required: true,
      default: 'medium',
    },
    position: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    dueDate: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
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

taskSchema.pre('save', function () {
  if (this.isNew || this.isModified('status')) {
    if (this.status === 'done') {
      if (!this.completedAt) this.completedAt = new Date();
    } else {
      this.completedAt = null;
    }
  }
});

taskSchema.index({ workspace: 1, status: 1, completedAt: 1 });
taskSchema.index({ workspace: 1, createdAt: 1 });
taskSchema.index({ project: 1, status: 1, position: 1 });
taskSchema.index({ project: 1, createdAt: -1 });
taskSchema.index({ workspace: 1, assignedTo: 1 });

export const Task: Model<ITaskDocument> = mongoose.model<ITaskDocument>('Task', taskSchema);
