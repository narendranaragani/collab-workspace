import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  CheckSquare,
  Kanban,
  Layers,
  Moon,
  Radio,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Link, Navigate } from 'react-router-dom';
import { ThemeToggle } from '../components/layout/ThemeToggle';
import { useAppSelector } from '../store/hooks';
import { isAccessTokenValid } from '../utils/token';

const FEATURES = [
  { icon: Kanban, title: 'Kanban boards', text: 'Drag tasks across To Do, In Progress, Review and Done with instant feedback.' },
  { icon: Radio, title: 'Real-time sync', text: 'Changes appear for everyone the moment they happen - no refresh needed.' },
  { icon: CheckSquare, title: 'Checklists & labels', text: 'Break work into steps, tag it, and track progress at a glance.' },
  { icon: CalendarDays, title: 'Deadline calendar', text: 'See every due date across projects on a clean monthly calendar.' },
  { icon: Users, title: 'Team & invitations', text: 'Invite teammates by email and control access with owner, admin and member roles.' },
  { icon: BarChart3, title: 'Role-based dashboards', text: 'Owners, admins and members each get the insights that matter to them.' },
  { icon: ShieldCheck, title: 'Secure by default', text: 'Hardened API, rate limiting, hashed passwords and strict workspace isolation.' },
  { icon: Moon, title: 'Light & dark themes', text: 'Comfortable in any environment, with keyboard shortcuts (Ctrl K) for speed.' },
];

const STEPS = [
  ['Create a workspace', 'Set up a home for your team in seconds.'],
  ['Add projects & tasks', 'Organise work on boards with owners, priorities and deadlines.'],
  ['Ship together', 'Follow progress live through the activity feed and dashboards.'],
];

export function LandingPage() {
  const { user, accessToken } = useAppSelector((state) => state.auth);
  if (user && isAccessTokenValid(accessToken)) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="min-h-screen bg-canvas text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/80">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="rounded-lg bg-blue-600 p-1.5 text-white">
              <Layers className="h-4 w-4" />
            </span>
            <span className="font-semibold tracking-tight">Collab Workspace</span>
          </Link>
          <nav className="flex items-center gap-2" aria-label="Main">
            <ThemeToggle />
            <Link
              to="/login"
              className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Sign in
            </Link>
            <Link
              to="/register"
              className="rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white shadow-card hover:bg-blue-700"
            >
              Get started
            </Link>
          </nav>
        </div>
      </header>

      <main id="main-content">
        <section className="relative overflow-hidden">
          <div className="relative mx-auto max-w-4xl px-4 pb-20 pt-20 text-center sm:px-6 sm:pt-28">
            <p className="mx-auto inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
              <Radio className="h-3.5 w-3.5" /> Real-time team collaboration
            </p>
            <h1 className="mt-6 text-4xl font-semibold leading-tight tracking-tight sm:text-6xl">
              Plan, track and ship work{' '}
              <span className="text-blue-600">together</span>
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base text-slate-600 sm:text-lg">
              Workspaces, projects, kanban boards and deadlines in one fast, focused place - built
              for teams that want clarity without the clutter.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                to="/register"
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-3 text-sm font-medium text-white shadow-card transition-colors hover:bg-blue-700"
              >
                Create free account <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/login"
                className="rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Sign in
              </Link>
            </div>
          </div>
        </section>

        <section aria-labelledby="features-heading" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <h2 id="features-heading" className="text-center text-2xl font-semibold tracking-tight sm:text-3xl">
            Everything your team needs
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-center text-sm text-slate-600">
            A complete toolkit for modern project delivery, without the learning curve.
          </p>
          <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li
                key={title}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-card transition-shadow hover:shadow-pop"
              >
                <span className="inline-flex rounded-lg bg-blue-50 p-2 text-blue-600">
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="mt-3 text-sm font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-slate-600">{text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="steps-heading" className="border-y border-slate-200 bg-white">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <h2 id="steps-heading" className="text-center text-2xl font-semibold tracking-tight sm:text-3xl">
              Up and running in minutes
            </h2>
            <ol className="mt-10 grid gap-6 sm:grid-cols-3">
              {STEPS.map(([title, text], index) => (
                <li key={title} className="text-center">
                  <span className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-full bg-blue-600 text-sm font-semibold text-white">
                    {index + 1}
                  </span>
                  <h3 className="mt-3 text-sm font-semibold">{title}</h3>
                  <p className="mt-1 text-sm text-slate-600">{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-4xl px-4 py-16 text-center sm:px-6">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Ready to get organised?</h2>
          <p className="mt-2 text-sm text-slate-600">Create your workspace and invite your team today.</p>
          <Link
            to="/register"
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-3 text-sm font-medium text-white shadow-card hover:bg-blue-700"
          >
            Get started <ArrowRight className="h-4 w-4" />
          </Link>
        </section>
      </main>

      <footer className="border-t border-slate-200 py-6 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} Collab Workspace ·{' '}
        <Link to="/status" className="hover:text-slate-700">
          System status
        </Link>
      </footer>
    </div>
  );
}
