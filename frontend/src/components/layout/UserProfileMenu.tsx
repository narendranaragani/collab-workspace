import { Activity, Briefcase, ChevronDown, LayoutDashboard, LogOut, User } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLogout } from '../../hooks/useLogout';
import { useAppSelector } from '../../store/hooks';
import { Avatar } from '../ui/Avatar';

export function UserProfileMenu() {
  const { logout } = useLogout();
  const user = useAppSelector((state) => state.auth.user);
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handleOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  if (!user) {
    return null;
  }

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="User profile menu"
        className="inline-flex items-center gap-1 rounded-md p-1 transition-colors hover:bg-slate-100"
      >
        <Avatar name={user.name} email={user.email} src={user.avatarUrl} size="sm" />
        <ChevronDown className="hidden h-3 w-3 text-slate-400 sm:block" strokeWidth={2} />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-1.5 w-56 origin-top-right animate-pop overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg z-50"
        >
          <div className="px-4 py-3 border-b border-slate-100">
            <p className="text-sm font-semibold text-slate-900 truncate">{user.name}</p>
            <p className="text-xs text-slate-500 truncate">{user.email}</p>
          </div>

          <div className="p-1.5 space-y-0.5 text-xs font-medium text-slate-700">
            <Link
              to="/profile"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 px-2 h-8 rounded-md hover:bg-slate-100"
            >
              <User className="h-4 w-4 text-slate-500" />
              Profile
            </Link>
            <Link
              to="/dashboard"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 px-2 h-8 rounded-md hover:bg-slate-100"
            >
              <LayoutDashboard className="h-4 w-4 text-slate-500" />
              Dashboard
            </Link>
            <Link
              to="/workspaces"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 px-2 h-8 rounded-md hover:bg-slate-100"
            >
              <Briefcase className="h-4 w-4 text-slate-500" />
              All Workspaces
            </Link>
            <Link
              to="/status"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 px-2 h-8 rounded-md hover:bg-slate-100"
            >
              <Activity className="h-4 w-4 text-slate-500" />
              System Status
            </Link>
          </div>

          <div className="p-1.5 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                logout();
              }}
              className="w-full flex items-center gap-2 px-2 h-8 rounded-md text-xs font-medium text-red-600 hover:bg-red-50 transition-colors"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.75} />
              Logout
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
