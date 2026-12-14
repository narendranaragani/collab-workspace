import type { ComponentType } from 'react';

interface ViewTab<T extends string> {
  key: T;
  label: string;
  icon?: ComponentType<{ className?: string; strokeWidth?: number }>;
}

interface ViewTabsProps<T extends string> {
  tabs: ViewTab<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}

/** Segmented view switcher: Table | Board | Settings. */
export function ViewTabs<T extends string>({ tabs, value, onChange, label }: ViewTabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1"
    >
      {tabs.map(({ key, label: text, icon: Icon }) => {
        const active = key === value;
        return (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(key)}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors ${
              active
                ? 'bg-blue-100 text-blue-700'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {Icon && <Icon className="h-4 w-4" strokeWidth={1.75} />}
            {text}
          </button>
        );
      })}
    </div>
  );
}
