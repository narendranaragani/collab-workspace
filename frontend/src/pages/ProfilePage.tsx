import {
  Briefcase,
  Calendar,
  KeyRound,
  Loader2,
  Mail,
  Monitor,
  Moon,
  Palette,
  Sun,
  User,
} from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { Avatar } from '../components/ui/Avatar';
import { RoleBadge } from '../components/ui/RoleBadge';
import { useToast } from '../components/ui/toastContext';
import { useChangePassword, useUpdateProfile } from '../hooks/useAccount';
import { useTheme } from '../hooks/useTheme';
import { useWorkspaces } from '../hooks/useWorkspaces';
import type { ThemePreference } from '../lib/theme';
import { useAppSelector } from '../store/hooks';

const CARD = 'border-b border-slate-200 pb-8';
const INPUT =
  'w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:border-blue-600 focus:ring-blue-100';
const BUTTON =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-card transition-colors hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer';

const THEME_OPTIONS: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

function ProfileForm() {
  const user = useAppSelector((state) => state.auth.user)!;
  const { showToast } = useToast();
  const mutation = useUpdateProfile();
  const [name, setName] = useState(user.name);
  const [error, setError] = useState<string | null>(null);

  const dirty = name.trim() !== user.name;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError('Name must be at least 2 characters long');
      return;
    }
    setError(null);
    mutation.mutate(
      { name: trimmed },
      {
        onSuccess: () => showToast({ variant: 'success', message: 'Profile updated.' }),
        onError: (err) => setError(err.errors?.name?.[0] ?? err.message),
      }
    );
  };

  return (
    <form onSubmit={handleSubmit} className={CARD} noValidate>
      <div className="flex items-center gap-2 mb-4">
        <User className="w-4 h-4 text-blue-600" />
        <h2 className="text-base font-semibold text-slate-900">Personal information</h2>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="profile-name" className="block text-sm font-medium text-slate-700 mb-1.5">
            Full name
          </label>
          <input
            id="profile-name"
            value={name}
            maxLength={100}
            onChange={(e) => setName(e.target.value)}
            className={INPUT}
          />
        </div>
        <div>
          <label htmlFor="profile-email" className="block text-sm font-medium text-slate-700 mb-1.5">
            Email
          </label>
          <input
            id="profile-email"
            value={user.email}
            disabled
            className={`${INPUT} bg-slate-50 text-slate-500 cursor-not-allowed`}
          />
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-xs text-red-600">
          {error}
        </p>
      )}
      <div className="mt-5 flex justify-end">
        <button type="submit" disabled={!dirty || mutation.isPending} className={BUTTON}>
          {mutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
          Save changes
        </button>
      </div>
    </form>
  );
}

function PasswordForm() {
  const { showToast } = useToast();
  const mutation = useChangePassword();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (next.length < 8) {
      setError('New password must be at least 8 characters long');
      return;
    }
    if (next !== confirm) {
      setError('New password and confirmation do not match');
      return;
    }
    setError(null);
    mutation.mutate(
      { currentPassword: current, newPassword: next },
      {
        onSuccess: () => {
          setCurrent('');
          setNext('');
          setConfirm('');
          showToast({ variant: 'success', message: 'Password changed successfully.' });
        },
        onError: (err) =>
          setError(err.errors?.currentPassword?.[0] ?? err.errors?.newPassword?.[0] ?? err.message),
      }
    );
  };

  return (
    <form onSubmit={handleSubmit} className={CARD} noValidate>
      <div className="flex items-center gap-2 mb-4">
        <KeyRound className="w-4 h-4 text-blue-600" />
        <h2 className="text-base font-semibold text-slate-900">Change password</h2>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          ['pw-current', 'Current password', current, setCurrent, 'current-password'],
          ['pw-new', 'New password', next, setNext, 'new-password'],
          ['pw-confirm', 'Confirm new password', confirm, setConfirm, 'new-password'],
        ].map(([id, label, value, setter, autoComplete]) => (
          <div key={id as string}>
            <label htmlFor={id as string} className="block text-sm font-medium text-slate-700 mb-1.5">
              {label as string}
            </label>
            <input
              id={id as string}
              type="password"
              autoComplete={autoComplete as string}
              value={value as string}
              onChange={(e) => (setter as (v: string) => void)(e.target.value)}
              className={INPUT}
            />
          </div>
        ))}
      </div>
      {error && (
        <p role="alert" className="mt-3 text-xs text-red-600">
          {error}
        </p>
      )}
      <div className="mt-5 flex justify-end">
        <button
          type="submit"
          disabled={!current || !next || !confirm || mutation.isPending}
          className={BUTTON}
        >
          {mutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
          Update password
        </button>
      </div>
    </form>
  );
}

function AppearanceCard() {
  const { preference, setPreference } = useTheme();

  return (
    <div className={CARD}>
      <div className="flex items-center gap-2 mb-4">
        <Palette className="w-4 h-4 text-blue-600" />
        <h2 className="text-base font-semibold text-slate-900">Appearance</h2>
      </div>
      <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-3 max-w-md">
        {THEME_OPTIONS.map(({ value, label, icon: Icon }) => {
          const active = preference === value;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setPreference(value)}
              className={`flex flex-col items-center gap-2 rounded-lg border px-3 py-3 text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? 'border-blue-600 bg-blue-50 text-blue-700 ring-2 ring-blue-100'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ProfilePage() {
  const user = useAppSelector((state) => state.auth.user);
  const { data } = useWorkspaces();
  const workspaces = data?.data.workspaces ?? [];

  return (
    <AppLayout
      title="Profile & settings"
      subtitle="Manage your account, security and preferences."
      breadcrumbs={[{ label: 'Account' }, { label: 'Profile' }]}
    >
      {user && (
        <div className="space-y-6 max-w-3xl">
          <div className={CARD}>
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <Avatar name={user.name} email={user.email} src={user.avatarUrl} size="lg" />
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-semibold text-slate-900 truncate">{user.name}</h2>
                <p className="text-sm text-slate-500 truncate flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5" />
                  {user.email}
                </p>
              </div>
              <p className="text-xs text-slate-500 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                Member since {new Date(user.createdAt).toLocaleDateString()}
              </p>
            </div>
          </div>

          <ProfileForm key={user.name} />
          {user.hasPassword === false ? (
            <div className={CARD}>
              <div className="flex items-center gap-2 mb-2">
                <KeyRound className="w-4 h-4 text-blue-600" />
                <h2 className="text-base font-semibold text-slate-900">Sign-in method</h2>
              </div>
              <p className="text-sm text-slate-600">
                You sign in with your Google account, so there is no password to manage here.
              </p>
            </div>
          ) : (
            <PasswordForm />
          )}
          <AppearanceCard />

          <div className={CARD}>
            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-blue-600" />
                <h2 className="text-base font-semibold text-slate-900">
                  Workspaces ({workspaces.length})
                </h2>
              </div>
              <Link to="/workspaces" className="text-xs font-medium text-blue-600 hover:text-blue-700">
                Manage workspaces →
              </Link>
            </div>

            {workspaces.length === 0 ? (
              <p className="text-sm text-slate-500">You are not a member of any workspace yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {workspaces.map((ws) => {
                  const role = ws.members.find((m) => m.user === user.id)?.role ?? 'member';
                  return (
                    <Link
                      key={ws.id}
                      to={`/workspaces/${ws.id}`}
                      className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50 transition-colors"
                    >
                      <span className="text-sm font-medium text-slate-900 truncate">{ws.name}</span>
                      <RoleBadge role={role} />
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </AppLayout>
  );
}
