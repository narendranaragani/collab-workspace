import bcrypt from 'bcrypt';
import mongoose, { Document, Model, Schema } from 'mongoose';

const SALT_ROUNDS = 10;

export interface IUser {
  name: string;
  email: string;
  /** Absent for accounts that only sign in with Google. */
  password?: string;
  googleId?: string;
  avatarUrl?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IUserDocument extends IUser, Document {}

const userSchema = new Schema<IUserDocument>(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters long'],
      maxlength: [100, 'Name must not exceed 100 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
    },
    password: {
      type: String,
      minlength: [8, 'Password must be at least 8 characters long'],
      select: false,
    },
    googleId: { type: String, unique: true, sparse: true, select: false },
    avatarUrl: { type: String, trim: true, maxlength: 500 },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.password;
        delete ret.googleId;
        delete ret.__v;
        return ret;
      },
    },
  }
);

userSchema.pre('validate', function () {
  if ((this.isNew || this.isModified('password')) && !this.password && !this.googleId) {
    this.invalidate('password', 'Password is required');
  }
});

userSchema.pre('save', async function () {
  if (!this.password || !this.isModified('password')) {
    return;
  }

  this.password = await bcrypt.hash(this.password, SALT_ROUNDS);
});

export const User: Model<IUserDocument> = mongoose.model<IUserDocument>('User', userSchema);
