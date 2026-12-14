import { Check, ChevronsUpDown, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { colorFor } from '../../lib/projectColor';
import type { Workspace } from '../../types/workspace';

interface WorkspaceSwitcherProps {
  workspaces: Workspace[];
  current: Workspace | null;
  collapsed: boolean;
  onSwitch: (workspaceId: string) => void;
}

export function WorkspaceMark({ id, name }: { id: string; name: string }) {
  return (
    <span
      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-semibold text-white"
      style={{ backgroundColor: colorFor(id || name) }}
      aria-hidden="true"
    >
      {(name.trim()[0] ?? 'W').toUpperCase()}
    </span>
  );
}

export function WorkspaceSwitcher({ workspaces, current, collapsed, onSwitch }: WorkspaceSwitcherProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const name = current?.name ?? 'No workspace';

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        title={collapsed ? name : undefined}
        className={`flex h-10 w-full items-center rounded-xl border border-slate-200 text-left transition-colors hover:bg-slate-50 ${
          collapsed ? 'justify-center border-transparent' : 'gap-2.5 px-2.5'
        }`}
      >
        <WorkspaceMark id={current?.id ?? ''} name={name} />
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">
              {name}
            </span>
            <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-slate-400" strokeWidth={1.75} />
          </>
        )}
      </button>

      {open && (
        <div
          role="menu"
          className="absolute left-0 top-11 z-50 w-60 origin-top-left rounded-lg border border-slate-200 bg-white p-1 shadow-lg animate-pop"
        >
          <p className="px-2 pb-1 pt-1.5 text-[11px] font-medium text-slate-500">Workspaces</p>
          {workspaces.length === 0 && (
            <p className="px-2 py-2 text-xs text-slate-500">No workspaces yet.</p>
          )}
          {workspaces.map((ws) => (
            <button
              key={ws.id}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onSwitch(ws.id);
              }}
              className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[13px] text-slate-700 hover:bg-slate-100"
            >
              <WorkspaceMark id={ws.id} name={ws.name} />
              <span className="min-w-0 flex-1 truncate">{ws.name}</span>
              {ws.id === current?.id && <Check className="h-3.5 w-3.5 text-slate-500" strokeWidth={1.75} />}
            </button>
          ))}
          <div className="my-1 h-px bg-slate-200" />
          <Link
            to="/workspaces"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex h-8 items-center gap-2 rounded-md px-2 text-[13px] text-slate-700 hover:bg-slate-100"
          >
            <Plus className="h-4 w-4 text-slate-500" strokeWidth={1.75} />
            Manage or create workspace
          </Link>
        </div>
      )}
    </div>
  );
}
