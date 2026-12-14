interface PresenceDotProps {
  online: boolean;
  className?: string;
}

export function PresenceDot({ online, className = '' }: PresenceDotProps) {
  return (
    <span
      role="img"
      aria-label={online ? 'Online' : 'Offline'}
      title={online ? 'Online' : 'Offline'}
      className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white ${
        online ? 'bg-emerald-500' : 'bg-slate-300'
      } ${className}`}
    />
  );
}

export function AvatarWithPresence({
  children,
  online,
}: {
  children: React.ReactNode;
  online: boolean;
}) {
  return (
    <span className="relative inline-flex shrink-0">
      {children}
      <PresenceDot online={online} className="absolute -bottom-0.5 -right-0.5" />
    </span>
  );
}
