import type { WorkspaceRole } from '../../types/workspace';

interface RoleBadgeProps {
  role: WorkspaceRole;
}

const ROLE_STYLES: Record<WorkspaceRole, string> = {
  owner: 'bg-blue-50 text-blue-700 border-transparent',
  admin: 'bg-violet-50 text-violet-700 border-transparent',
  member: 'bg-slate-100 text-slate-700 border-transparent',
};

export function RoleBadge({ role }: RoleBadgeProps) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border capitalize ${ROLE_STYLES[role]}`}
    >
      {role}
    </span>
  );
}
