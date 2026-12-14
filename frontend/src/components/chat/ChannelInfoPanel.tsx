import { Hash, Lock, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Conversation } from '../../types/chat';
import type { WorkspaceMember } from '../../types/workspace';
import { Avatar } from '../ui/Avatar';
import { RoleBadge } from '../ui/RoleBadge';
import { AvatarWithPresence } from './PresenceDot';

interface ChannelInfoPanelProps {
  conversation: Conversation;
  workspaceName: string;
  members: WorkspaceMember[];
  myId: string;
  onlineIds: Set<string>;
  onStartDm: (userId: string) => void;
  onClose: () => void;
}

export function ChannelInfoPanel({
  conversation,
  workspaceName,
  members,
  myId,
  onlineIds,
  onStartDm,
  onClose,
}: ChannelInfoPanelProps) {
  const isDm = conversation.type === 'dm';
  const people = isDm
    ? members.filter((m) => m.user === myId || m.user === conversation.otherUser?.id)
    : [...members].sort(
        (a, b) => Number(onlineIds.has(b.user)) - Number(onlineIds.has(a.user)) || (a.name ?? '').localeCompare(b.name ?? '')
      );
  const onlineCount = members.filter((m) => onlineIds.has(m.user)).length;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <h2 className="text-sm font-semibold text-slate-900">{isDm ? 'Conversation details' : 'Channel details'}</h2>
        <button type="button" onClick={onClose} aria-label="Close details" className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="border-b border-slate-100 px-4 py-4">
          <p className="flex items-center gap-1.5 text-base font-semibold text-slate-900">
            {isDm ? <Lock className="h-4 w-4 text-slate-400" /> : <Hash className="h-4 w-4 text-slate-400" />}
            {conversation.name}
          </p>
          <p className="mt-1 text-sm text-slate-500">
            {conversation.type === 'workspace' && `The general channel for everyone in ${workspaceName}.`}
            {conversation.type === 'project' && 'Discuss updates, questions and progress for this project.'}
            {isDm && 'Private conversation. Only the two of you can read it.'}
          </p>
          {conversation.type === 'project' && conversation.projectId && (
            <Link to={`/projects/${conversation.projectId}`} className="mt-2 inline-block text-sm font-medium text-blue-700 hover:underline">
              Open project →
            </Link>
          )}
        </div>

        <div className="px-4 py-3">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {isDm ? 'Participants' : `Members · ${onlineCount} online of ${members.length}`}
          </h3>
          <ul className="mt-2 space-y-1">
            {people.map((member) => {
              const isMe = member.user === myId;
              return (
                <li key={member.user} className="flex items-center gap-2.5 rounded-lg py-1.5">
                  <AvatarWithPresence online={onlineIds.has(member.user)}>
                    <Avatar name={member.name} email={member.email} size="sm" />
                  </AvatarWithPresence>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {member.name ?? member.email}
                      {isMe && <span className="ml-1 text-xs font-normal text-slate-400">(you)</span>}
                    </p>
                    <p className="text-xs text-slate-500">{onlineIds.has(member.user) ? 'Online' : 'Offline'}</p>
                  </div>
                  <RoleBadge role={member.role} />
                  {!isMe && !isDm && (
                    <button
                      type="button"
                      onClick={() => onStartDm(member.user)}
                      className="rounded px-1.5 py-0.5 text-xs font-medium text-blue-700 hover:bg-blue-50"
                    >
                      Message
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}
