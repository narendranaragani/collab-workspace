import { AlertOctagon, CheckCircle2, Circle, Clock, Eye, Flag } from 'lucide-react';
import {
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  type TaskPriority,
  type TaskStatus,
} from '../../types/task';

const STATUS_STYLES: Record<TaskStatus, string> = {
  todo: 'bg-slate-100 text-slate-700 border-slate-200',
  in_progress: 'bg-blue-50 text-blue-700 border-blue-200',
  review: 'bg-violet-50 text-violet-700 border-violet-200',
  done: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

const PRIORITY_STYLES: Record<TaskPriority, string> = {
  low: 'bg-slate-50 text-slate-600 border-slate-200',
  medium: 'bg-sky-50 text-sky-700 border-sky-200',
  high: 'bg-amber-50 text-amber-700 border-amber-200',
  urgent: 'bg-red-50 text-red-700 border-red-200',
};

export function TaskStatusIcon({ status }: { status: TaskStatus }) {
  switch (status) {
    case 'todo':
      return <Circle className="w-3.5 h-3.5 text-slate-500" />;
    case 'in_progress':
      return <Clock className="w-3.5 h-3.5 text-blue-600" />;
    case 'review':
      return <Eye className="w-3.5 h-3.5 text-violet-600" />;
    case 'done':
      return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />;
  }
}

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${STATUS_STYLES[status]}`}
    >
      <TaskStatusIcon status={status} />
      {TASK_STATUS_LABELS[status]}
    </span>
  );
}

export function TaskPriorityBadge({ priority }: { priority: TaskPriority }) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border ${PRIORITY_STYLES[priority]}`}
    >
      {priority === 'urgent' ? (
        <AlertOctagon className="w-3 h-3" />
      ) : (
        <Flag className="w-3 h-3" />
      )}
      {TASK_PRIORITY_LABELS[priority]}
    </span>
  );
}
