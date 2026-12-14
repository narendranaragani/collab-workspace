import type { Task } from '../types/task';

/** Progress from the checklist when present, otherwise derived from status. */
export const getTaskProgress = (task: Task): number => {
  const checklist = task.checklist ?? [];
  if (checklist.length > 0) {
    return Math.round((checklist.filter((item) => item.done).length / checklist.length) * 100);
  }
  return { todo: 0, in_progress: 50, review: 80, done: 100 }[task.status];
};

export const formatDeadline = (iso: string | null): string =>
  iso
    ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
    : '—';

