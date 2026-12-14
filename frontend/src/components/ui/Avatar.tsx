import { colorFor } from '../../lib/projectColor';
import { getInitials } from '../../utils/userDisplay';

interface AvatarProps {
  name?: string;
  email?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  /** @deprecated colour is derived from the name; kept for call-site compatibility */
  tone?: 'indigo' | 'slate';
  ring?: boolean;
  /** Profile picture URL (e.g. from Google); falls back to initials. */
  src?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-9 h-9 text-xs',
  lg: 'w-11 h-11 text-sm',
};

export function Avatar({ name, email, size = 'sm', ring = false, src }: AvatarProps) {
  if (src) {
    return (
      <img
        src={src}
        alt={name || email || 'User'}
        title={name || email || 'User'}
        referrerPolicy="no-referrer"
        className={`inline-block shrink-0 rounded-full object-cover ${SIZE_CLASSES[size].split(' ').slice(0, 2).join(' ')} ${ring ? 'ring-2 ring-white' : ''}`}
      />
    );
  }

  return (
    <span
      title={name || email || 'User'}
      style={{ backgroundColor: colorFor(name || email || '?') }}
      className={`inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold text-white ${SIZE_CLASSES[size]} ${
        ring ? 'ring-2 ring-white' : ''
      }`}
    >
      {getInitials(name, email)}
    </span>
  );
}

interface AvatarStackProps {
  people: { id: string; name?: string; email?: string }[];
  max?: number;
  size?: AvatarProps['size'];
}

export function AvatarStack({ people, max = 3, size = 'sm' }: AvatarStackProps) {
  const shown = people.slice(0, max);
  const extra = people.length - shown.length;
  if (people.length === 0) return <span className="text-slate-400">—</span>;

  return (
    <span className="inline-flex items-center -space-x-2">
      {shown.map((person) => (
        <Avatar key={person.id} name={person.name} email={person.email} size={size} ring />
      ))}
      {extra > 0 && (
        <span
          className={`inline-flex items-center justify-center rounded-full bg-slate-100 font-medium text-slate-600 ring-2 ring-white ${SIZE_CLASSES[size]}`}
        >
          {extra}+
        </span>
      )}
    </span>
  );
}
