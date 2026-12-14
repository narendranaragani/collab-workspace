import {
  AlertCircle,
  CheckCircle2,
  Database,
  Layers,
  Loader2,
  RefreshCw,
  Server,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useHealthCheck } from '../hooks/useHealthCheck';

export function StatusPage() {
  const { data, isLoading, isError, error, isFetching, refetch } = useHealthCheck();
  const isDatabaseConnected = data?.database === 'connected';

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
      <div className="max-w-xl w-full bg-white border border-slate-200 rounded-lg shadow-xs p-8">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-50 text-blue-600 rounded-md">
              <Layers className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-slate-900">Collab Workspace</h1>
              <p className="text-sm text-slate-500">System Connection Status</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <div className="border border-slate-200 rounded-lg p-5 bg-slate-50/70">
          <h2 className="text-sm font-medium text-slate-700 mb-4">Service Health</h2>

          {isLoading && (
            <div className="flex items-center gap-2.5 text-sm text-slate-600">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600 shrink-0" />
              <span>Checking Express API and MongoDB connection...</span>
            </div>
          )}

          {isError && (
            <div className="flex items-start gap-2.5 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3.5">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <div>
                <p className="font-medium">Unable to reach backend API</p>
                <p className="text-xs text-red-600 mt-1">
                  {error instanceof Error ? error.message : 'Unknown connection error'}
                </p>
              </div>
            </div>
          )}

          {data && (
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between bg-white border border-slate-200 rounded-lg px-3.5 py-2.5">
                <div className="flex items-center gap-2 text-slate-700">
                  <Server className="w-4 h-4 text-slate-500" />
                  <span>Express API</span>
                </div>
                <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                  <CheckCircle2 className="w-4 h-4" />
                  Connected ({data.environment})
                </span>
              </div>

              <div className="flex items-center justify-between bg-white border border-slate-200 rounded-lg px-3.5 py-2.5">
                <div className="flex items-center gap-2 text-slate-700">
                  <Database className="w-4 h-4 text-slate-500" />
                  <span>MongoDB Atlas</span>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 font-medium ${
                    isDatabaseConnected ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {isDatabaseConnected ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : (
                    <AlertCircle className="w-4 h-4" />
                  )}
                  {data.database}
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="mt-6 flex items-center justify-between text-sm">
          <Link to="/register" className="text-blue-600 hover:text-blue-700 font-medium">
            Go to Registration →
          </Link>
          <Link to="/login" className="text-slate-600 hover:text-slate-900">
            Login
          </Link>
        </div>
      </div>
    </div>
  );
}
