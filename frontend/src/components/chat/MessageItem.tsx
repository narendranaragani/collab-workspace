import { CornerUpLeft, Pencil, SmilePlus, Trash2 } from 'lucide-react';
import { memo, useRef, useState } from 'react';
import { useDeleteMessage, useEditMessage, useToggleReaction } from '../../hooks/useChat';
import type { ChatMessage } from '../../types/chat';
import { Avatar } from '../ui/Avatar';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useToast } from '../ui/toastContext';
import { AttachmentView } from './AttachmentView';
import { EmojiPicker } from './EmojiPicker';
import { formatClock, splitMentions } from './chatUtils';

interface MessageItemProps {
  message: ChatMessage;
  showHeader: boolean;
  myId: string;
  canModerate: boolean;
  /** lower-case @handle -> user id, for highlighting real members only */
  handleMap: Map<string, string>;
  nameById: Map<string, string>;
  showSeen: boolean;
  onReply: (message: ChatMessage) => void;
}

const QUICK_REACTIONS = ['👍', '❤️', '😂', '🎉', '🚀', '👀'];

function MessageText({
  text,
  handleMap,
  myId,
}: {
  text: string;
  handleMap: Map<string, string>;
  myId: string;
}) {
  const segments = splitMentions(text, handleMap);
  return (
    <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800">
      {segments.map((segment, index) =>
        segment.type === 'mention' ? (
          <span
            key={index}
            className={`rounded px-1 font-medium ${
              segment.userId === myId
                ? 'bg-amber-100 text-amber-900'
                : 'bg-blue-50 text-blue-800'
            }`}
          >
            {segment.value}
          </span>
        ) : (
          <span key={index}>{segment.value}</span>
        )
      )}
    </p>
  );
}

function MessageItemBase({
  message,
  showHeader,
  myId,
  canModerate,
  handleMap,
  nameById,
  showSeen,
  onReply,
}: MessageItemProps) {
  const { showToast } = useToast();
  const edit = useEditMessage();
  const remove = useDeleteMessage();
  const react = useToggleReaction();

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const editRef = useRef<HTMLTextAreaElement>(null);

  const isMine = message.sender.id === myId;
  const deleted = Boolean(message.deletedAt);

  const toggle = (emoji: string) => {
    setPickerOpen(false);
    react.mutate(
      { messageId: message.id, emoji },
      { onError: (error) => showToast({ variant: 'error', message: error.message }) }
    );
  };

  const startEdit = () => {
    setDraft(message.text);
    setEditing(true);
    setTimeout(() => editRef.current?.focus(), 0);
  };

  const saveEdit = () => {
    const text = draft.trim();
    if (!text && message.attachments.length === 0) return;
    if (text === message.text) {
      setEditing(false);
      return;
    }
    edit.mutate(
      { messageId: message.id, text },
      {
        onSuccess: () => setEditing(false),
        onError: (error) => showToast({ variant: 'error', message: error.message }),
      }
    );
  };

  const doDelete = () => {
    remove.mutate(message.id, {
      onSuccess: () => setConfirmDelete(false),
      onError: (error) => {
        setConfirmDelete(false);
        showToast({ variant: 'error', message: error.message });
      },
    });
  };

  if (deleted) {
    return (
      <div className={`px-4 ${showHeader ? 'pt-3' : ''} pb-0.5`}>
        <p className="ml-[46px] text-xs italic text-slate-400">
          {isMine ? 'You deleted this message' : `${message.sender.name}'s message was deleted`}
        </p>
      </div>
    );
  }

  const canEdit = isMine && message.text.length > 0;
  const canDelete = isMine || canModerate;

  return (
    <div
      tabIndex={0}
      aria-label={`Message from ${message.sender.name} at ${formatClock(message.createdAt)}`}
      className={`group relative px-4 py-0.5 hover:bg-slate-50 focus:bg-slate-50 focus:outline-none ${
        showHeader ? 'mt-2' : ''
      }`}
    >
      <div className="flex gap-3">
        <div className="w-9 shrink-0">
          {showHeader ? (
            <Avatar
              name={message.sender.name}
              email={message.sender.email}
              src={message.sender.avatarUrl}
              size="md"
            />
          ) : (
            <span className="block pt-1 text-right text-[10px] leading-5 text-slate-300 opacity-0 group-hover:opacity-100">
              {formatClock(message.createdAt)}
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          {showHeader && (
            <div className="flex items-baseline gap-2">
              <span className="text-sm font-semibold text-slate-900">{message.sender.name}</span>
              <time dateTime={message.createdAt} className="text-[11px] text-slate-400">
                {formatClock(message.createdAt)}
              </time>
            </div>
          )}

          {message.replyTo && (
            <div className="mb-1 flex max-w-full items-center gap-1.5 border-l-2 border-slate-300 pl-2 text-xs text-slate-500">
              <CornerUpLeft className="h-3 w-3 shrink-0" />
              <span className="shrink-0 font-medium text-slate-600">{message.replyTo.senderName}</span>
              <span className="truncate">
                {message.replyTo.deleted ? 'Original message was deleted' : message.replyTo.text}
              </span>
            </div>
          )}

          {editing ? (
            <div className="mt-1">
              <textarea
                ref={editRef}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    saveEdit();
                  } else if (event.key === 'Escape') {
                    setEditing(false);
                  }
                }}
                rows={Math.min(6, draft.split('\n').length + 1)}
                maxLength={4000}
                aria-label="Edit message"
                className="w-full resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Enter to save · Esc to cancel
                <button
                  type="button"
                  onClick={saveEdit}
                  disabled={edit.isPending}
                  className="ml-2 font-medium text-blue-700 hover:underline disabled:opacity-50"
                >
                  {edit.isPending ? 'Saving…' : 'Save'}
                </button>
              </p>
            </div>
          ) : (
            <>
              {message.text && <MessageText text={message.text} handleMap={handleMap} myId={myId} />}
              {message.editedAt && <span className="text-[11px] text-slate-400"> (edited)</span>}
            </>
          )}

          {message.attachments.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-2">
              {message.attachments.map((attachment) => (
                <AttachmentView key={attachment.id} attachment={attachment} />
              ))}
            </div>
          )}

          {message.reactions.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {message.reactions.map((reaction) => {
                const mine = reaction.userIds.includes(myId);
                const names = reaction.userIds.map((id) => nameById.get(id) ?? 'Someone').join(', ');
                return (
                  <button
                    key={reaction.emoji}
                    type="button"
                    onClick={() => toggle(reaction.emoji)}
                    title={names}
                    aria-pressed={mine}
                    aria-label={`${reaction.emoji} ${reaction.userIds.length} — ${names}`}
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs ${
                      mine
                        ? 'border-blue-300 bg-blue-50 text-blue-800'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span>{reaction.emoji}</span>
                    <span className="font-medium">{reaction.userIds.length}</span>
                  </button>
                );
              })}
            </div>
          )}

          {showSeen && <p className="mt-0.5 text-[11px] text-slate-400">Seen</p>}
        </div>
      </div>

      {!editing && (
        <div className="absolute -top-3 right-4 z-10 flex items-center rounded-lg border border-slate-200 bg-white opacity-0 shadow-sm transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
          {QUICK_REACTIONS.slice(0, 3).map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => toggle(emoji)}
              aria-label={`React with ${emoji}`}
              className="px-1.5 py-1 text-sm hover:bg-slate-100"
            >
              {emoji}
            </button>
          ))}
          <div className="relative">
            <button
              type="button"
              onClick={() => setPickerOpen((open) => !open)}
              aria-label="Add reaction"
              aria-expanded={pickerOpen}
              className="p-1.5 text-slate-500 hover:bg-slate-100"
            >
              <SmilePlus className="h-4 w-4" />
            </button>
            {pickerOpen && (
              <div className="absolute right-0 top-full z-20 mt-1">
                <EmojiPicker onPick={toggle} />
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => onReply(message)}
            aria-label="Reply"
            className="p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <CornerUpLeft className="h-4 w-4" />
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={startEdit}
              aria-label="Edit message"
              className="p-1.5 text-slate-500 hover:bg-slate-100"
            >
              <Pencil className="h-4 w-4" />
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label={isMine ? 'Delete message' : 'Delete message (moderator)'}
              className="p-1.5 text-red-500 hover:bg-red-50"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirmDelete}
        title="Delete message?"
        description={
          isMine
            ? 'This message will be removed for everyone in this conversation.'
            : `You are removing ${message.sender.name}'s message as a moderator.`
        }
        confirmLabel="Delete"
        isConfirming={remove.isPending}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={doDelete}
      />
    </div>
  );
}

export const MessageItem = memo(MessageItemBase);
