export default function AdminInventoryLoading() {
  return (
    <div className="space-y-6 sm:space-y-8 w-full max-w-full min-w-0 animate-pulse">
      {/* Header */}
      <div className="space-y-2">
        <div className="h-7 w-64 bg-gray-200 rounded-lg" />
        <div className="h-4 w-96 bg-gray-200/70 rounded" />
      </div>

      {/* 5 Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5 sm:gap-4">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs space-y-2">
            <div className="h-3 w-16 bg-gray-200 rounded" />
            <div className="h-7 w-12 bg-gray-300 rounded" />
            <div className="h-2.5 w-20 bg-gray-100 rounded" />
          </div>
        ))}
      </div>

      {/* Filter bar */}
      <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-2xs flex flex-col md:flex-row gap-3 justify-between items-center">
        <div className="h-9 w-64 bg-gray-100 rounded-lg" />
        <div className="flex gap-2 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
          {[1, 2, 3, 4, 5].map((j) => (
            <div key={j} className="h-7 w-20 bg-gray-100 rounded-lg shrink-0" />
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-2xs p-4 sm:p-6 space-y-4">
        {[1, 2, 3, 4, 5].map((k) => (
          <div key={k} className="flex items-center justify-between py-3 border-b border-gray-50">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-gray-200 rounded-lg shrink-0" />
              <div className="space-y-1.5">
                <div className="h-4 w-36 bg-gray-200 rounded" />
                <div className="h-3 w-24 bg-gray-100 rounded" />
              </div>
            </div>
            <div className="h-6 w-16 bg-gray-100 rounded-full" />
            <div className="h-7 w-24 bg-gray-200 rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  );
}
