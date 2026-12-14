import { CornerUpLeft, Loader2, Paperclip, Send, Smile, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { uploadAttachment } from '../../api/chatApi';
import { useSendMessage } from '../../hooks/useChat';
import { getSocket } from '../../lib/socket';
import type { ChatAttachment, ChatMessage } from '../../types/chat';
import type { WorkspaceMember } from '../../types/workspace';
import { Avatar } from '../ui/Avatar';
import { useToast } from '../ui/toastContext';
import { EmojiPicker } from './EmojiPicker';
import { formatFileSize, mentionHandle } from './chatUtils';

interface ComposerProps {
  conversationId: string;
  placeholder: string;
  /** People who can be @mentioned here (excludes the current user). */
  mentionable: WorkspaceMember[];
  replyTo: ChatMessage | null;
  onCancelReply: () => void;
}

interface PendingFile {
  tempId: string;
  name: string;
  size: number;
  progress: number;
  status: 'uploading' | 'done' | 'error';
  attachment?: ChatAttachment;
  error?: string;
}

/** Wall-clock helper kept outside the component so event handlers stay pure for the linter. */
const currentTime = (): number => Date.now();

const MAX_FILES = 5;
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_LENGTH = 4000;
const TYPING_REFRESH_MS = 2500;
const TYPING_IDLE_MS = 3000;

const ACCEPT =
  '.png,.jpg,.jpeg,.gif,.webp,.pdf,.txt,.md,.log,.csv,.zip,.docx,.xlsx,.pptx,image/png,image/jpeg,image/gif,image/webp,application/pdf';

export function Composer({
  conversationId,
  placeholder,
  mentionable,
  replyTo,
  onCancelReply,
}: ComposerProps) {
  const { showToast } = useToast();
  const send = useSendMessage(conversationId);

  const [text, setText] = useState('');
  const [files, setFiles] = useState<PendingFile[]>([]);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [mention, setMention] = useState<{ start: number; query: string } | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const emojiWrapRef = useRef<HTMLDivElement>(null);
  const lastTypingEmitRef = useRef(0);
  const typingStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingActiveRef = useRef(false);

  const candidates = useMemo(() => {
    if (!mention) return [];
    const q = mention.query.toLowerCase();
    return mentionable
      .filter(
        (m) =>
          !q ||
          (m.name ?? '').toLowerCase().includes(q) ||
          mentionHandle(m.email).startsWith(q)
      )
      .slice(0, 6);
  }, [mention, mentionable]);

  const stopTyping = () => {
    if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
    typingStopTimerRef.current = null;
    if (typingActiveRef.current) {
      typingActiveRef.current = false;
      getSocket()?.emit('typing:stop', { conversationId });
    }
  };

  const signalTyping = () => {
    const now = currentTime();
    if (!typingActiveRef.current || now - lastTypingEmitRef.current > TYPING_REFRESH_MS) {
      typingActiveRef.current = true;
      lastTypingEmitRef.current = now;
      getSocket()?.emit('typing:start', { conversationId });
    }
    if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
    typingStopTimerRef.current = setTimeout(stopTyping, TYPING_IDLE_MS);
  };

  // Tell others we stopped typing when leaving the conversation.
  useEffect(
    () => () => {
      if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
      if (typingActiveRef.current) getSocket()?.emit('typing:stop', { conversationId });
    },
    [conversationId]
  );

  useEffect(() => {
    if (!emojiOpen) return;
    const onDown = (event: MouseEvent) => {
      if (!emojiWrapRef.current?.contains(event.target as Node)) setEmojiOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setEmojiOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [emojiOpen]);

  useEffect(() => {
    if (replyTo) textareaRef.current?.focus();
  }, [replyTo]);

  const autoGrow = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  };

  const detectMention = (value: string, caret: number) => {
    const before = value.slice(0, caret);
    const match = /(^|\s)@([\w.-]{0,30})$/.exec(before);
    if (match) {
      setMention({ start: caret - match[2].length - 1, query: match[2] });
      setMentionIndex(0);
    } else {
      setMention(null);
    }
  };

  const handleChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    setText(event.target.value);
    detectMention(event.target.value, event.target.selectionStart);
    if (event.target.value.trim()) signalTyping();
    else stopTyping();
    requestAnimationFrame(autoGrow);
  };

  const insertAtCaret = (insert: string) => {
    const el = textareaRef.current;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    const next = text.slice(0, start) + insert + text.slice(end);
    setText(next.slice(0, MAX_LENGTH));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + insert.length, start + insert.length);
      autoGrow();
    });
  };

  const pickMention = (member: WorkspaceMember) => {
    if (!mention) return;
    const handle = mentionHandle(member.email);
    const caret = textareaRef.current?.selectionStart ?? text.length;
    const next = `${text.slice(0, mention.start)}@${handle} ${text.slice(caret)}`;
    const position = mention.start + handle.length + 2;
    setText(next);
    setMention(null);
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(position, position);
    });
  };

  const addFiles = (list: FileList | File[]) => {
    const incoming = Array.from(list);
    const room = MAX_FILES - files.length;
    if (incoming.length > room) {
      showToast({ variant: 'error', message: `You can attach up to ${MAX_FILES} files per message.` });
    }
    for (const file of incoming.slice(0, Math.max(room, 0))) {
      const tempId = `${file.name}-${file.size}-${currentTime()}-${Math.random()}`;
      if (file.size > MAX_BYTES) {
        setFiles((prev) => [
          ...prev,
          { tempId, name: file.name, size: file.size, progress: 0, status: 'error', error: 'Larger than 5 MB' },
        ]);
        continue;
      }
      setFiles((prev) => [
        ...prev,
        { tempId, name: file.name, size: file.size, progress: 0, status: 'uploading' },
      ]);
      uploadAttachment(conversationId, file, (fraction) =>
        setFiles((prev) => prev.map((f) => (f.tempId === tempId ? { ...f, progress: fraction } : f)))
      )
        .then((attachment) =>
          setFiles((prev) =>
            prev.map((f) => (f.tempId === tempId ? { ...f, status: 'done', progress: 1, attachment } : f))
          )
        )
        .catch((error: Error) =>
          setFiles((prev) =>
            prev.map((f) => (f.tempId === tempId ? { ...f, status: 'error', error: error.message } : f))
          )
        );
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const uploading = files.some((f) => f.status === 'uploading');
  const readyAttachments = files.filter((f) => f.status === 'done' && f.attachment);
  const canSend =
    !send.isPending && !uploading && (text.trim().length > 0 || readyAttachments.length > 0);

  const submit = () => {
    if (!canSend) return;
    stopTyping();
    send.mutate(
      {
        text: text.trim(),
        attachmentIds: readyAttachments.map((f) => f.attachment!.id),
        replyTo: replyTo?.id ?? null,
      },
      {
        onSuccess: () => {
          setText('');
          setFiles([]);
          setMention(null);
          onCancelReply();
          requestAnimationFrame(autoGrow);
        },
        onError: (error) => showToast({ variant: 'error', title: 'Message not sent', message: error.message }),
      }
    );
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (mention && candidates.length > 0) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const delta = event.key === 'ArrowDown' ? 1 : -1;
        setMentionIndex((i) => (i + delta + candidates.length) % candidates.length);
        return;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault();
        pickMention(candidates[mentionIndex] ?? candidates[0]);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        setMention(null);
        return;
      }
    }
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    } else if (event.key === 'Escape' && replyTo) {
      onCancelReply();
    }
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (event.clipboardData.files.length > 0) {
      event.preventDefault();
      addFiles(event.clipboardData.files);
    }
  };

  return (
    <div className="border-t border-slate-200 p-3">
      {replyTo && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-600">
          <CornerUpLeft className="h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 flex-1 truncate">
            Replying to <strong className="font-semibold">{replyTo.sender.name}</strong>:{' '}
            {replyTo.text || 'attachment'}
          </span>
          <button type="button" onClick={onCancelReply} aria-label="Cancel reply" className="text-slate-400 hover:text-slate-700">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {files.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-2" aria-label="Attachments to send">
          {files.map((file) => (
            <li
              key={file.tempId}
              className={`flex max-w-[16rem] items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                file.status === 'error' ? 'border-red-200 bg-red-50' : 'border-slate-200 bg-slate-50'
              }`}
            >
              {file.status === 'uploading' && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-slate-400" />}
              <span className="min-w-0">
                <span className="block truncate font-medium text-slate-800">{file.name}</span>
                <span className={`block ${file.status === 'error' ? 'text-red-600' : 'text-slate-500'}`}>
                  {file.status === 'error'
                    ? file.error
                    : file.status === 'uploading'
                      ? `Uploading ${Math.round(file.progress * 100)}%`
                      : formatFileSize(file.size)}
                </span>
              </span>
              <button
                type="button"
                aria-label={`Remove ${file.name}`}
                onClick={() => setFiles((prev) => prev.filter((f) => f.tempId !== file.tempId))}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="relative">
        {mention && candidates.length > 0 && (
          <ul
            role="listbox"
            aria-label="Mention a teammate"
            className="absolute bottom-full left-0 z-20 mb-1 w-64 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
          >
            {candidates.map((member, index) => (
              <li key={member.user} role="option" aria-selected={index === mentionIndex}>
                <button
                  type="button"
                  onMouseDown={(event) => {
                    event.preventDefault();
                    pickMention(member);
                  }}
                  className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm ${
                    index === mentionIndex ? 'bg-blue-50' : 'hover:bg-slate-50'
                  }`}
                >
                  <Avatar name={member.name} email={member.email} size="xs" />
                  <span className="min-w-0 flex-1 truncate font-medium text-slate-800">
                    {member.name ?? member.email}
                  </span>
                  <span className="text-xs text-slate-400">@{mentionHandle(member.email)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="flex items-end gap-1 rounded-xl border border-slate-300 bg-white px-2 py-1.5 focus-within:border-blue-500">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={ACCEPT}
            className="hidden"
            onChange={(event) => event.target.files && addFiles(event.target.files)}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            aria-label="Attach files"
            title="Attach files (max 5 MB each)"
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <Paperclip className="h-5 w-5" />
          </button>

          <textarea
            ref={textareaRef}
            value={text}
            rows={1}
            maxLength={MAX_LENGTH}
            placeholder={placeholder}
            aria-label="Message"
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            onBlur={() => setTimeout(() => setMention(null), 100)}
            className="max-h-40 min-h-[2rem] flex-1 resize-none bg-transparent px-1 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />

          <div ref={emojiWrapRef} className="relative">
            <button
              type="button"
              onClick={() => setEmojiOpen((open) => !open)}
              aria-label="Insert emoji"
              aria-expanded={emojiOpen}
              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              <Smile className="h-5 w-5" />
            </button>
            {emojiOpen && (
              <div className="absolute bottom-full right-0 z-20 mb-2">
                <EmojiPicker onPick={(emoji) => insertAtCaret(emoji)} />
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={submit}
            disabled={!canSend}
            aria-label="Send message"
            className="rounded-lg bg-blue-600 p-2 text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
          >
            {send.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </button>
        </div>
        <p className="mt-1 px-1 text-[11px] text-slate-400">
          Enter to send · Shift+Enter for a new line · @ to mention
        </p>
      </div>
    </div>
  );
}
