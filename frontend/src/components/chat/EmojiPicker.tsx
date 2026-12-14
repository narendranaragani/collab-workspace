import { EMOJI_GROUPS } from './chatUtils';

interface EmojiPickerProps {
  onPick: (emoji: string) => void;
  className?: string;
}

export function EmojiPicker({ onPick, className = '' }: EmojiPickerProps) {
  return (
    <div
      role="dialog"
      aria-label="Emoji picker"
      className={`w-72 max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white p-2 shadow-lg animate-pop ${className}`}
    >
      {EMOJI_GROUPS.map((group) => (
        <div key={group.label} className="mb-2 last:mb-0">
          <p className="px-1 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {group.label}
          </p>
          <div className="grid grid-cols-8 gap-0.5">
            {group.emojis.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => onPick(emoji)}
                aria-label={`Emoji ${emoji}`}
                className="flex h-8 w-8 items-center justify-center rounded-md text-lg hover:bg-slate-100"
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
