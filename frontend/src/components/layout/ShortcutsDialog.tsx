import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';

const GROUPS: { title: string; items: [string, string][] }[] = [
  {
    title: 'General',
    items: [
      ['Open command palette', 'Ctrl K'],
      ['Toggle sidebar', 'Ctrl B'],
      ['Create task', 'C'],
      ['Show shortcuts', '?'],
      ['Close dialog / menu', 'Esc'],
    ],
  },
  {
    title: 'Command palette',
    items: [
      ['Move selection', '↑ ↓'],
      ['Run command', 'Enter'],
    ],
  },
];

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/40 animate-fade-in" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Keyboard shortcuts"
        className="relative w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl animate-pop"
      >
        <div className="flex h-12 items-center justify-between border-b border-slate-200 px-4">
          <h2 className="text-sm font-semibold text-slate-900">Keyboard shortcuts</h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>
        <div className="space-y-5 p-4">
          {GROUPS.map((group) => (
            <section key={group.title}>
              <h3 className="mb-1.5 text-xs font-medium text-slate-500">{group.title}</h3>
              <ul className="divide-y divide-slate-100">
                {group.items.map(([label, keys]) => (
                  <li key={label} className="flex h-8 items-center justify-between text-sm text-slate-700">
                    {label}
                    <span className="flex gap-1">
                      {keys.split(' ').map((key) => (
                        <kbd key={key} className="kbd">
                          {key}
                        </kbd>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
