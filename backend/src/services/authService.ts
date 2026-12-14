import bcrypt from 'bcrypt';
import { OAuth2Client } from 'google-auth-library';
import { env } from '../config/env';
import { IUserDocument, User } from '../models/User';
import { AppError } from '../utils/AppError';
import { signAccessToken } from '../utils/jwt';
import {
  ChangePasswordInput,
  LoginInput,
  RegisterInput,
  UpdateProfileInput,
} from '../validators/authValidator';

export interface AuthUserDto {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  hasPassword: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type RegisteredUserDto = AuthUserDto;

export interface LoginResultDto {
  accessToken: string;
  user: AuthUserDto;
}

const toAuthUserDto = (user: IUserDocument): AuthUserDto => ({
  id: user._id.toString(),
  name: user.name,
  email: user.email,
  ...(user.avatarUrl ? { avatarUrl: user.avatarUrl } : {}),
  hasPassword: Boolean(user.password),
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

export const registerUser = async (input: RegisterInput): Promise<RegisteredUserDto> => {
  const normalizedEmail = input.email.trim().toLowerCase();

  const existingUser = await User.exists({ email: normalizedEmail });
  if (existingUser) {
    throw new AppError('An account with this email already exists', 409);
  }

  const user = await User.create({
    name: input.name.trim(),
    email: normalizedEmail,
    password: input.password,
  });

  return toAuthUserDto(user);
};

export const loginUser = async (input: LoginInput): Promise<LoginResultDto> => {
  const normalizedEmail = input.email.trim().toLowerCase();

  const user = await User.findOne({ email: normalizedEmail }).select('+password');
  if (!user) {
    throw new AppError('Invalid email or password', 401);
  }

  if (!user.password) {
    throw new AppError('This account uses Google sign-in. Please continue with Google.', 400);
  }

  const isPasswordValid = await bcrypt.compare(input.password, user.password);
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password', 401);
  }

  const accessToken = signAccessToken(user._id.toString());

  return {
    accessToken,
    user: toAuthUserDto(user),
  };
};

export const getCurrentUser = async (userId: string): Promise<AuthUserDto> => {
  const user = await User.findById(userId).select('+password');
  if (!user) {
    throw new AppError('User no longer exists', 401);
  }

  return toAuthUserDto(user);
};

export const updateProfile = async (
  userId: string,
  input: UpdateProfileInput
): Promise<AuthUserDto> => {
  const user = await User.findById(userId).select('+password');
  if (!user) {
    throw new AppError('User no longer exists', 401);
  }

  user.name = input.name.trim();
  await user.save();

  return toAuthUserDto(user);
};

export const changePassword = async (
  userId: string,
  input: ChangePasswordInput
): Promise<void> => {
  const user = await User.findById(userId).select('+password');
  if (!user) {
    throw new AppError('User no longer exists', 401);
  }

  if (!user.password) {
    throw new AppError('Your account uses Google sign-in and has no password to change.', 400);
  }

  const matches = await bcrypt.compare(input.currentPassword, user.password);
  if (!matches) {
    throw new AppError('Current password is incorrect', 400, {
      currentPassword: ['Current password is incorrect'],
    });
  }

  user.password = input.newPassword;
  await user.save();
};

let googleClient: OAuth2Client | null = null;

export interface GoogleIdentity {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
  picture?: string;
}

/** Verifies a Google ID token (signature, audience, expiry) and returns the identity. */
export const verifyGoogleCredential = async (credential: string): Promise<GoogleIdentity> => {
  if (!env.GOOGLE_CLIENT_ID) {
    throw new AppError('Google sign-in is not configured on this server', 503);
  }

  googleClient ??= new OAuth2Client(env.GOOGLE_CLIENT_ID);

  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: env.GOOGLE_CLIENT_ID,
    });
    const payload = ticket.getPayload();
    if (!payload?.sub || !payload.email) {
      throw new Error('Missing claims');
    }
    return {
      sub: payload.sub,
      email: payload.email.toLowerCase(),
      emailVerified: payload.email_verified === true,
      name: payload.name?.trim() || payload.email.split('@')[0],
      picture: payload.picture,
    };
  } catch {
    throw new AppError('Invalid Google credential', 401);
  }
};

export const loginWithGoogle = async (credential: string): Promise<LoginResultDto> => {
  const identity = await verifyGoogleCredential(credential);

  if (!identity.emailVerified) {
    throw new AppError('Your Google email address is not verified', 403);
  }

  let user = await User.findOne({ googleId: identity.sub }).select('+password +googleId');

  if (!user) {
    // Link to an existing email/password account (Google has verified the email), or create one.
    user = await User.findOne({ email: identity.email }).select('+password +googleId');
    if (user) {
      user.googleId = identity.sub;
    } else {
      user = new User({ name: identity.name.slice(0, 100), email: identity.email, googleId: identity.sub });
    }
  }

  if (identity.picture) {
    user.avatarUrl = identity.picture;
  }
  await user.save();

  return {
    accessToken: signAccessToken(user._id.toString()),
    user: toAuthUserDto(user),
  };
};
