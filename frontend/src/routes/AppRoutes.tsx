import { Loader2 } from 'lucide-react';
import { Suspense, lazy } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import { useAppSelector } from '../store/hooks';
import { ProtectedRoute } from './ProtectedRoute';

const AcceptInvitationPage = lazy(() =>
  import('../pages/AcceptInvitationPage').then((m) => ({ default: m.AcceptInvitationPage }))
);
const ChatPage = lazy(() => import('../pages/ChatPage').then((m) => ({ default: m.ChatPage })));
const OwnerDashboardPage = lazy(() =>
  import('../pages/OwnerDashboardPage').then((m) => ({ default: m.OwnerDashboardPage }))
);
const CalendarPage = lazy(() =>
  import('../pages/CalendarPage').then((m) => ({ default: m.CalendarPage }))
);
const LandingPage = lazy(() =>
  import('../pages/LandingPage').then((m) => ({ default: m.LandingPage }))
);
const DashboardPage = lazy(() =>
  import('../pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const LoginPage = lazy(() =>
  import('../pages/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const MyTasksPage = lazy(() =>
  import('../pages/MyTasksPage').then((m) => ({ default: m.MyTasksPage }))
);
const ProfilePage = lazy(() =>
  import('../pages/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);
const ProjectDetailsPage = lazy(() =>
  import('../pages/ProjectDetailsPage').then((m) => ({ default: m.ProjectDetailsPage }))
);
const ProjectsPage = lazy(() =>
  import('../pages/ProjectsPage').then((m) => ({ default: m.ProjectsPage }))
);
const RegisterPage = lazy(() =>
  import('../pages/RegisterPage').then((m) => ({ default: m.RegisterPage }))
);
const StatusPage = lazy(() =>
  import('../pages/StatusPage').then((m) => ({ default: m.StatusPage }))
);
const TaskDetailsPage = lazy(() =>
  import('../pages/TaskDetailsPage').then((m) => ({ default: m.TaskDetailsPage }))
);
const WorkspaceActivityPage = lazy(() =>
  import('../pages/WorkspaceActivityPage').then((m) => ({ default: m.WorkspaceActivityPage }))
);
const WorkspaceDetailsPage = lazy(() =>
  import('../pages/WorkspaceDetailsPage').then((m) => ({ default: m.WorkspaceDetailsPage }))
);
const WorkspacesPage = lazy(() =>
  import('../pages/WorkspacesPage').then((m) => ({ default: m.WorkspacesPage }))
);

function RouteLoader() {
  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-6" role="status">
      <div className="inline-flex items-center gap-2 text-sm text-slate-600">
        <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
        <span>Loading page...</span>
      </div>
    </div>
  );
}

function NotFoundFallback() {
  const isSignedIn = useAppSelector((state) => Boolean(state.auth.accessToken));

  return (
    <main
      id="main-content"
      className="min-h-screen bg-canvas flex flex-col items-center justify-center p-6 text-center"
    >
      <p className="text-6xl font-semibold tracking-tight text-blue-600">404</p>
      <h1 className="mt-3 text-xl font-semibold text-slate-900">Page not found</h1>
      <p className="mt-1.5 max-w-sm text-sm text-slate-600">
        The page you are looking for does not exist or has been moved.
      </p>
      <Link
        to={isSignedIn ? '/dashboard' : '/login'}
        className="mt-6 inline-flex items-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-card transition-colors hover:bg-blue-700"
      >
        {isSignedIn ? 'Back to dashboard' : 'Go to sign in'}
      </Link>
    </main>
  );
}

export function AppRoutes() {
  return (
    <Suspense fallback={<RouteLoader />}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/status" element={<StatusPage />} />

        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/owner" element={<OwnerDashboardPage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/my-tasks" element={<MyTasksPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/workspaces" element={<WorkspacesPage />} />
          <Route path="/workspaces/:workspaceId" element={<WorkspaceDetailsPage />} />
          <Route path="/workspaces/:workspaceId/projects" element={<ProjectsPage />} />
          <Route path="/workspaces/:workspaceId/activity" element={<WorkspaceActivityPage />} />
          <Route path="/workspaces/:workspaceId/chat" element={<ChatPage />} />
          <Route path="/workspaces/:workspaceId/chat/:conversationId" element={<ChatPage />} />
          <Route path="/projects/:projectId" element={<ProjectDetailsPage />} />
          <Route
            path="/projects/:projectId/board"
            element={<ProjectDetailsPage initialTab="board" />}
          />
          <Route path="/tasks/:taskId" element={<TaskDetailsPage />} />
          <Route path="/invitations/:token" element={<AcceptInvitationPage />} />
        </Route>

        <Route path="*" element={<NotFoundFallback />} />
      </Routes>
    </Suspense>
  );
}
