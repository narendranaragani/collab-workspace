import {
  ArrowRightLeft,
  Briefcase,
  CheckSquare,
  FolderKanban,
  Shield,
  Trash2,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import type { ActivityAction } from '../../types/activity';

export function ActivityIcon({ action }: { action: ActivityAction }) {
  switch (action) {
    case 'workspace.created':
    case 'workspace.updated':
      return <Briefcase className="w-3.5 h-3.5 text-indigo-600" />;
    case 'workspace.deleted':
    case 'project.deleted':
    case 'task.deleted':
      return <Trash2 className="w-3.5 h-3.5 text-red-600" />;
    case 'member.invited':
    case 'member.joined':
      return <UserPlus className="w-3.5 h-3.5 text-emerald-600" />;
    case 'member.removed':
    case 'member.invitation_rejected':
      return <UserMinus className="w-3.5 h-3.5 text-amber-600" />;
    case 'member.role_updated':
      return <Shield className="w-3.5 h-3.5 text-violet-600" />;
    case 'project.created':
    case 'project.updated':
      return <FolderKanban className="w-3.5 h-3.5 text-sky-600" />;
    case 'task.status_changed':
      return <ArrowRightLeft className="w-3.5 h-3.5 text-indigo-600" />;
    case 'task.created':
    case 'task.updated':
    default:
      return <CheckSquare className="w-3.5 h-3.5 text-slate-600" />;
  }
}
