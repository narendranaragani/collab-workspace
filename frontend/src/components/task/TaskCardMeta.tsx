import { CheckSquare } from 'lucide-react';
import type { Task } from '../../types/task';

/** Labels and checklist progress chips shown on task cards. */
export function TaskCardMeta({ task }: { task: Pick<Task, 'labels' | 'checklist'> }) {
  const labels = task.labels ?? [];
  const checklist = task.checklist ?? [];
  if (labels.length === 0 && checklist.length === 0) return null;

  const done = checklist.filter((item) => item.done).length;
  const complete = checklist.length > 0 && done === checklist.length;

  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      {labels.slice(0, 3).map((label) => (
        <span
          key={label}
          className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600"
        >
          {label}
        </span>
      ))}
      {labels.length > 3 && <span className="text-[11px] text-slate-400">+{labels.length - 3}</span>}
      {checklist.length > 0 && (
        <span
          className={`inline-flex items-center gap-1 text-[11px] font-medium ${
            complete ? 'text-emerald-600' : 'text-slate-500'
          }`}
          title="Checklist progress"
        >
          <CheckSquare className="w-3 h-3" />
          {done}/{checklist.length}
        </span>
      )}
    </div>
  );
}
