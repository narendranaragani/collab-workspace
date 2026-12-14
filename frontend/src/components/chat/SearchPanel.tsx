import { Loader2, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useMessageSearch } from '../../hooks/useChat';
import { formatClock, formatDayLabel } from './chatUtils';
import type { SearchResult } from '../../types/chat';
import { Avatar } from '../ui/Avatar';

interface SearchPanelProps {
  workspaceId: string;
  onClose: () => void;
  onOpenResult: (result: SearchResult) => void;
}

function Highlight({ text, term }: { text: string; term: string }) {
  if (!term) return <>{text}</>;
  const lower = text.toLowerCase();
  const index = lower.indexOf(term.toLowerCase());
  if (index === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, index)}
      <mark className="rounded bg-amber-100 px-0.5 text-slate-900">{text.slice(index, index + term.length)}</mark>
      {text.slice(index + term.length)}
    </>
  );
}

export function SearchPanel({ workspaceId, onClose, onOpenResult }: SearchPanelProps) {
  const [input, setInput] = useState('');
  const [term, setTerm] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setTerm(input.trim()), 300);
    return () => clearTimeout(timer);
  }, [input]);

  const query = useMessageSearch(workspaceId, term);
  const results = query.data?.data.results ?? [];

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <h2 className="text-sm font-semibold text-slate-900">Search messages</h2>
        <button type="button" onClick={onClose} aria-label="Close search" className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="border-b border-slate-100 p-3">
        <label className="flex items-center gap-2 rounded-lg border border-slate-300 px-2.5 py-1.5 focus-within:border-blue-500">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            autoFocus
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Search channels and your DMs"
            aria-label="Search messages"
            className="w-full bg-transparent text-sm focus:outline-none"
            maxLength={100}
          />
        </label>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {term.length < 2 && <p className="p-4 text-sm text-slate-500">Type at least 2 characters to search.</p>}
        {term.length >= 2 && query.isLoading && (
          <div className="flex items-center gap-2 p-4 text-sm text-slate-500" role="status">
            <Loader2 className="h-4 w-4 animate-spin text-blue-600" /> Searching…
          </div>
        )}
        {query.isError && <p className="p-4 text-sm text-red-600">{query.error.message}</p>}
        {query.isSuccess && results.length === 0 && (
          <p className="p-4 text-sm text-slate-500">No messages match “{term}”.</p>
        )}
        <ul className="divide-y divide-slate-100">
          {results.map((result) => (
            <li key={result.message.id}>
              <button type="button" onClick={() => onOpenResult(result)} className="flex w-full gap-2.5 px-4 py-3 text-left hover:bg-slate-50">
                <Avatar name={result.message.sender.name} email={result.message.sender.email} src={result.message.sender.avatarUrl} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-slate-800">{result.message.sender.name}</span>
                    <span className="truncate">
                      {result.conversation.type === 'dm' ? 'DM' : `#${result.conversation.name}`}
                    </span>
                    <span className="ml-auto shrink-0">
                      {formatDayLabel(result.message.createdAt)} {formatClock(result.message.createdAt)}
                    </span>
                  </span>
                  <span className="mt-0.5 line-clamp-3 block whitespace-pre-wrap break-words text-sm text-slate-700">
                    <Highlight text={result.message.text} term={term} />
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
