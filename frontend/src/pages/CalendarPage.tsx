import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { useWorkspaceProjects } from '../hooks/useProjects';
import { useWorkspaces } from '../hooks/useWorkspaces';
import { useWorkspaceTasks } from '../hooks/useWorkspaceTasks';
import { useAppSelector } from '../store/hooks';
import { TASK_STATUS_LABELS, type Task, type TaskPriority } from '../types/task';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const PRIORITY_CHIP: Record<TaskPriority, string> = {
  low: 'bg-slate-100 text-slate-700 border-slate-200',
  medium: 'bg-sky-50 text-sky-700 border-sky-200',
  high: 'bg-amber-50 text-amber-700 border-amber-200',
  urgent: 'bg-red-50 text-red-700 border-red-200',
};

const dayKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export function CalendarPage() {
  const currentUser = useAppSelector((state) => state.auth.user);
  const storedWorkspaceId = useAppSelector((state) => state.workspace.activeWorkspaceId);
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [onlyMine, setOnlyMine] = useState(false);

  const workspaces = useWorkspaces().data?.data.workspaces ?? [];
  const activeWorkspace = workspaces.find((w) => w.id === storedWorkspaceId) ?? workspaces[0] ?? null;
  const projects = useWorkspaceProjects(activeWorkspace?.id ?? '', 'all').data?.data.projects;
  const projectList = useMemo(() => projects ?? [], [projects]);
  const { tasks, isLoading } = useWorkspaceTasks(projectList);

  const tasksByDay = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const task of tasks) {
      if (!task.dueDate) continue;
      if (onlyMine && task.assignedTo !== currentUser?.id) continue;
      const key = dayKey(new Date(task.dueDate));
      map.set(key, [...(map.get(key) ?? []), task]);
    }
    return map;
  }, [tasks, onlyMine, currentUser?.id]);

  const cells = useMemo(() => {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const offset = (first.getDay() + 6) % 7; // Monday-first
    const start = new Date(first);
    start.setDate(first.getDate() - offset);
    return Array.from({ length: 42 }, (_, i) => {
      const date = new Date(start);
      date.setDate(start.getDate() + i);
      return date;
    });
  }, [cursor]);

  const todayKey = dayKey(new Date());
  const monthLabel = cursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const shift = (delta: number) =>
    setCursor((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  const scheduledThisMonth = cells.reduce(
    (count, date) =>
      date.getMonth() === cursor.getMonth() ? count + (tasksByDay.get(dayKey(date))?.length ?? 0) : count,
    0
  );

  return (
    <AppLayout
      title="Calendar"
      subtitle={
        activeWorkspace
          ? `Task deadlines in ${activeWorkspace.name}.`
          : 'Task deadlines across your workspace.'
      }
      activeWorkspaceId={activeWorkspace?.id}
      actions={
        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer">
          <input
            type="checkbox"
            checked={onlyMine}
            onChange={(e) => setOnlyMine(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 accent-blue-600"
          />
          Only my tasks
        </label>
      }
    >
      <div className="flex h-full min-h-[520px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{monthLabel}</h2>
            <p className="text-xs text-slate-500">
              {isLoading ? 'Loading tasks…' : `${scheduledThisMonth} task${scheduledThisMonth === 1 ? '' : 's'} due this month`}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                setCursor(new Date(now.getFullYear(), now.getMonth(), 1));
              }}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => shift(-1)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Next month"
              onClick={() => shift(1)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-x-auto">
          <div className="flex h-full min-w-[640px] flex-col">
            <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {WEEKDAYS.map((day) => (
                <div key={day} className="py-2">
                  {day}
                </div>
              ))}
            </div>

            <div className="grid min-h-0 flex-1 grid-cols-7 grid-rows-6">
              {cells.map((date, index) => {
                const key = dayKey(date);
                const items = tasksByDay.get(key) ?? [];
                const inMonth = date.getMonth() === cursor.getMonth();
                const isToday = key === todayKey;
                return (
                  <div
                    key={key}
                    className={`min-h-0 overflow-hidden border-b border-r border-slate-100 p-1.5 ${
                      index % 7 === 6 ? 'border-r-0' : ''
                    } ${inMonth ? '' : 'bg-slate-50/60'}`}
                  >
                    <span
                      className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs font-medium ${
                        isToday
                          ? 'bg-blue-600 text-white'
                          : inMonth
                            ? 'text-slate-700'
                            : 'text-slate-400'
                      }`}
                    >
                      {date.getDate()}
                    </span>
                    <ul className="mt-1 space-y-1">
                      {items.slice(0, 3).map((task) => (
                        <li key={task.id}>
                          <Link
                            to={`/tasks/${task.id}`}
                            title={`${task.title} · ${TASK_STATUS_LABELS[task.status]}`}
                            className={`block truncate rounded border px-1.5 py-0.5 text-[11px] font-medium hover:opacity-80 ${
                              PRIORITY_CHIP[task.priority]
                            } ${task.status === 'done' ? 'line-through opacity-60' : ''}`}
                          >
                            {task.title}
                          </Link>
                        </li>
                      ))}
                      {items.length > 3 && (
                        <li className="px-1 text-[11px] text-slate-500">+{items.length - 3} more</li>
                      )}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
