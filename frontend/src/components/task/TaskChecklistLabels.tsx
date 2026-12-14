import { CheckSquare, Plus, Tag, Trash2, X } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useUpdateTask } from '../../hooks/useTasks';
import type { Task, TaskChecklistItem } from '../../types/task';

interface TaskChecklistLabelsProps {
  task: Task;
  canEdit: boolean;
}

const MAX_LABELS = 10;

export function TaskChecklistLabels({ task, canEdit }: TaskChecklistLabelsProps) {
  const mutation = useUpdateTask(task.project);
  const [newItem, setNewItem] = useState('');
  const [newLabel, setNewLabel] = useState('');

  const checklist = task.checklist ?? [];
  const labels = task.labels ?? [];
  const doneCount = checklist.filter((item) => item.done).length;
  const percent = checklist.length === 0 ? 0 : Math.round((doneCount / checklist.length) * 100);

  const saveChecklist = (items: TaskChecklistItem[]) =>
    mutation.mutate({ taskId: task.id, payload: { checklist: items } });
  const saveLabels = (next: string[]) =>
    mutation.mutate({ taskId: task.id, payload: { labels: next } });

  const addItem = (event: FormEvent) => {
    event.preventDefault();
    const text = newItem.trim();
    if (!text) return;
    saveChecklist([...checklist, { text, done: false }]);
    setNewItem('');
  };

  const addLabel = (event: FormEvent) => {
    event.preventDefault();
    const label = newLabel.trim().toLowerCase();
    setNewLabel('');
    if (!label || labels.includes(label) || labels.length >= MAX_LABELS) return;
    saveLabels([...labels, label]);
  };

  return (
    <div className="space-y-6 border-b border-slate-200 pb-8">
      <section aria-labelledby="task-labels-heading">
        <div className="flex items-center gap-2 mb-3">
          <Tag className="w-4 h-4 text-blue-600" />
          <h2 id="task-labels-heading" className="text-base font-semibold text-slate-900">
            Labels
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {labels.length === 0 && !canEdit && (
            <p className="text-sm text-slate-500">No labels.</p>
          )}
          {labels.map((label) => (
            <span
              key={label}
              className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-xs font-medium text-blue-700"
            >
              {label}
              {canEdit && (
                <button
                  type="button"
                  aria-label={`Remove label ${label}`}
                  onClick={() => saveLabels(labels.filter((l) => l !== label))}
                  className="rounded-full p-0.5 hover:bg-blue-100 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </span>
          ))}
          {canEdit && labels.length < MAX_LABELS && (
            <form onSubmit={addLabel} className="inline-flex">
              <input
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                maxLength={30}
                placeholder="Add label…"
                aria-label="Add label"
                className="w-28 rounded-full border border-dashed border-slate-300 bg-transparent px-3 py-0.5 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
              />
            </form>
          )}
        </div>
      </section>

      <section aria-labelledby="task-checklist-heading">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2">
            <CheckSquare className="w-4 h-4 text-blue-600" />
            <h2 id="task-checklist-heading" className="text-base font-semibold text-slate-900">
              Checklist
            </h2>
          </div>
          {checklist.length > 0 && (
            <span className="text-xs font-medium text-slate-500">
              {doneCount}/{checklist.length} · {percent}%
            </span>
          )}
        </div>

        {checklist.length > 0 && (
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="h-1.5 rounded-full bg-slate-100 overflow-hidden mb-3"
          >
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${percent}%` }}
            />
          </div>
        )}

        <ul className="space-y-1">
          {checklist.map((item, index) => (
            <li
              key={item.id ?? index}
              className="group flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-slate-50"
            >
              <input
                type="checkbox"
                checked={item.done}
                disabled={!canEdit || mutation.isPending}
                onChange={() =>
                  saveChecklist(
                    checklist.map((c, i) => (i === index ? { ...c, done: !c.done } : c))
                  )
                }
                aria-label={item.text}
                className="h-4 w-4 rounded border-slate-300 accent-blue-600 cursor-pointer"
              />
              <span
                className={`flex-1 text-sm break-words ${
                  item.done ? 'text-slate-400 line-through' : 'text-slate-800'
                }`}
              >
                {item.text}
              </span>
              {canEdit && (
                <button
                  type="button"
                  aria-label={`Delete checklist item ${item.text}`}
                  onClick={() => saveChecklist(checklist.filter((_, i) => i !== index))}
                  className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded text-slate-400 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </li>
          ))}
          {checklist.length === 0 && (
            <li className="text-sm text-slate-500 px-2">
              {canEdit ? 'Break this task into smaller steps.' : 'No checklist items.'}
            </li>
          )}
        </ul>

        {canEdit && (
          <form onSubmit={addItem} className="mt-3 flex gap-2">
            <input
              value={newItem}
              onChange={(e) => setNewItem(e.target.value)}
              maxLength={200}
              placeholder="Add an item…"
              aria-label="New checklist item"
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:border-blue-600 focus:ring-blue-100"
            />
            <button
              type="submit"
              disabled={!newItem.trim() || mutation.isPending || checklist.length >= 50}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
