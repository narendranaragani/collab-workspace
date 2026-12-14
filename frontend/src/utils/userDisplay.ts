import type { AuthUser } from '../types/auth';
import type { WorkspaceMember } from '../types/workspace';

export const getInitials = (name?: string, email?: string): string => {
  const source = (name || email || '?').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
};

export interface MemberDisplayInfo {
  id: string;
  name: string;
  email?: string;
  isCurrentUser: boolean;
}

export const resolveMemberDisplay = (
  members: WorkspaceMember[] | undefined,
  userId: string | null | undefined,
  currentUser: AuthUser | null
): MemberDisplayInfo | null => {
  if (!userId) {
    return null;
  }

  const isCurrentUser = currentUser?.id === userId;
  const matched = members?.find((m) => m.user === userId);

  const name =
    matched?.name ??
    (isCurrentUser ? currentUser?.name : undefined) ??
    matched?.email ??
    'Team Member';

  const email = matched?.email ?? (isCurrentUser ? currentUser?.email : undefined);

  return {
    id: userId,
    name,
    email,
    isCurrentUser,
  };
};
