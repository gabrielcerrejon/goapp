export default function AdminUsersLoading() {
  return (
    <div className="space-y-6 w-full max-w-full min-w-0 animate-pulse">
      <div className="space-y-2">
        <div className="h-7 w-32 bg-gray-200 rounded-lg" />
        <div className="h-4 w-48 bg-gray-200/70 rounded" />
      </div>

      <div className="bg-white rounded-lg shadow-xs border border-gray-200/80 p-4 sm:p-6 space-y-4">
        <div className="grid grid-cols-4 gap-4 pb-3 border-b border-gray-100">
          <div className="h-4 w-28 bg-gray-200 rounded" />
          <div className="h-4 w-32 bg-gray-200 rounded" />
          <div className="h-4 w-16 bg-gray-200 rounded" />
          <div className="h-4 w-20 bg-gray-200 rounded ml-auto" />
        </div>

        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="grid grid-cols-4 gap-4 py-3 border-b border-gray-50 items-center">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-gray-200 shrink-0" />
              <div className="h-4 w-24 bg-gray-200 rounded" />
            </div>
            <div className="h-4 w-36 bg-gray-100 rounded" />
            <div className="h-5 w-16 bg-gray-100 rounded-full" />
            <div className="h-7 w-20 bg-gray-100 rounded ml-auto" />
          </div>
        ))}
      </div>
    </div>
  );
}
