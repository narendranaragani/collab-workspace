import { useEffect, useState } from 'react';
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
  /** When no `src` is given, try the Gravatar linked to `email` before falling back to initials. */
  gravatar?: boolean;
}

const gravatarCache = new Map<string, string>();

const gravatarUrl = async (email: string): Promise<string | null> => {
  const key = email.trim().toLowerCase();
  if (!key || !globalThis.crypto?.subtle) return null;
  const cached = gravatarCache.get(key);
  if (cached) return cached;
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  const hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  // d=404 -> no image when the email has no Gravatar, so we can show initials instead
  const url = `https://www.gravatar.com/avatar/${hash}?s=96&d=404`;
  gravatarCache.set(key, url);
  return url;
};

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-9 h-9 text-xs',
  lg: 'w-11 h-11 text-sm',
};

export function Avatar({ name, email, size = 'sm', ring = false, src, gravatar = false }: AvatarProps) {
  const [grav, setGrav] = useState<{ email: string; url: string | null } | null>(null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  useEffect(() => {
    if (src || !gravatar || !email) return;
    let cancelled = false;
    void gravatarUrl(email).then((url) => {
      if (!cancelled) setGrav({ email, url });
    });
    return () => {
      cancelled = true;
    };
  }, [src, gravatar, email]);

  const candidate = src ?? (gravatar && grav && grav.email === email ? grav.url : null);
  const imageSrc = candidate && candidate !== failedUrl ? candidate : null;

  if (imageSrc) {
    return (
      <img
        src={imageSrc}
        onError={() => setFailedUrl(imageSrc)}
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
