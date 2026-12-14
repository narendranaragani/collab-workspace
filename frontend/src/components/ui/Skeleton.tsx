export function TaskListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl bg-white overflow-hidden">
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="px-4 py-3.5 flex items-center justify-between gap-4 animate-pulse"
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-4 h-4 rounded-full bg-slate-200 shrink-0" />
            <div className="space-y-1.5 flex-1 max-w-md">
              <div className="h-3.5 bg-slate-200 rounded w-3/4" />
              <div className="h-2.5 bg-slate-100 rounded w-1/2" />
            </div>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="h-5 w-16 bg-slate-100 rounded-full" />
            <div className="h-6 w-6 bg-slate-200 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function DetailPageSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="h-5 bg-slate-200 rounded w-1/3" />
        <div className="h-3.5 bg-slate-100 rounded w-2/3" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="h-16 bg-slate-100 rounded-lg" />
          ))}
        </div>
      </div>
      <TaskListSkeleton rows={3} />
    </div>
  );
}
