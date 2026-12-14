import { CheckCircle2, Kanban, Layers, Radio, ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { LogoMark } from '../ui/Logo';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
}

const HIGHLIGHTS = [
  { icon: Kanban, text: 'Drag-and-drop kanban boards for every project' },
  { icon: Radio, text: 'Real-time updates across your whole team' },
  { icon: ShieldCheck, text: 'Role-based access for owners, admins and members' },
];

export function AuthLayout({ title, subtitle, children }: AuthLayoutProps) {
  return (
    <div className="min-h-screen bg-canvas lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-gradient-to-br from-blue-700 via-blue-600 to-violet-600 p-12 text-white">
        <div
          aria-hidden="true"
          className="absolute -top-24 -right-24 h-80 w-80 rounded-full bg-white/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-violet-400/20 blur-3xl"
        />

        <div className="relative flex items-center gap-2.5">
          <div className="rounded-lg bg-white/15 p-2 ring-1 ring-white/25">
            <Layers className="h-5 w-5" />
          </div>
          <span className="text-lg font-semibold tracking-tight">Collab Workspace</span>
        </div>

        <div className="relative max-w-md">
          <h2 className="text-4xl font-semibold leading-tight tracking-tight">
            Where teams plan, build and ship together.
          </h2>
          <p className="mt-4 text-base text-blue-100">
            One calm place for workspaces, projects and tasks - always in sync.
          </p>
          <ul className="mt-8 space-y-3.5">
            {HIGHLIGHTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm text-blue-50">
                <span className="rounded-md bg-white/15 p-1.5 ring-1 ring-white/20">
                  <Icon className="h-4 w-4" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative inline-flex items-center gap-2 text-xs text-blue-100">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Secure by default. Your data stays yours.
        </p>
      </aside>

      <main id="main-content" className="flex min-h-screen flex-col justify-center px-4 py-10 sm:px-8">
        <div className="mx-auto w-full max-w-md animate-slide-up">
          <div className="flex items-center gap-2.5 lg:hidden">
            <LogoMark className="h-7 w-7" />
            <span className="text-lg font-semibold tracking-tight text-slate-900">
              Collab Workspace
            </span>
          </div>

          <h1 className="mt-6 text-2xl font-semibold tracking-tight text-slate-900 lg:mt-0">
            {title}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">{subtitle}</p>

          <div className="mt-7 rounded-xl border border-slate-200 bg-white p-6 shadow-card sm:p-8">
            {children}
          </div>

          <p className="mt-5 text-center text-xs text-slate-400">
            <Link to="/status" className="transition-colors hover:text-slate-600">
              Check API &amp; database status
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
