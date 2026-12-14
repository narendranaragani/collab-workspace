import type { ReactNode } from 'react';

interface TooltipProps {
  label: string;
  shortcut?: string;
  side?: 'bottom' | 'right' | 'top';
  children: ReactNode;
}

const SIDE: Record<NonNullable<TooltipProps['side']>, string> = {
  bottom: 'top-full left-1/2 -translate-x-1/2 mt-1.5',
  top: 'bottom-full left-1/2 -translate-x-1/2 mb-1.5',
  right: 'left-full top-1/2 -translate-y-1/2 ml-1.5',
};

/** Lightweight CSS tooltip: shows on hover/focus after a short delay. */
export function Tooltip({ label, shortcut, side = 'bottom', children }: TooltipProps) {
  return (
    <span className="group/tip relative inline-flex">
      {children}
      <span
        role="tooltip"
        className={`pointer-events-none absolute z-50 hidden whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-xs font-medium text-white opacity-0 transition-opacity delay-0 duration-100 group-hover/tip:block group-hover/tip:opacity-100 group-hover/tip:delay-500 group-focus-within/tip:block group-focus-within/tip:opacity-100 ${SIDE[side]}`}
      >
        {label}
        {shortcut && (
          <kbd className="ml-2 rounded bg-white/15 px-1 font-sans text-[10px] text-white/80">
            {shortcut}
          </kbd>
        )}
      </span>
    </span>
  );
}
