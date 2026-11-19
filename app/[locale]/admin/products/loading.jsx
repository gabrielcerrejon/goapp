export default function AdminProductsLoading() {
  return (
    <div className="space-y-5 sm:space-y-6 w-full max-w-full min-w-0 animate-pulse">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-36 bg-gray-200 rounded-lg" />
          <div className="h-4 w-64 bg-gray-200/70 rounded" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-9 w-32 bg-gray-200 rounded-lg" />
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-xs border border-gray-200/80 p-4 sm:p-6 space-y-4">
        <div className="grid grid-cols-6 gap-4 pb-3 border-b border-gray-100">
          <div className="h-4 w-28 bg-gray-200 rounded col-span-2" />
          <div className="h-4 w-20 bg-gray-200 rounded" />
          <div className="h-4 w-16 bg-gray-200 rounded" />
          <div className="h-4 w-16 bg-gray-200 rounded" />
          <div className="h-4 w-16 bg-gray-200 rounded ml-auto" />
        </div>

        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="grid grid-cols-6 gap-4 py-3 border-b border-gray-50 items-center">
            <div className="flex items-center gap-3 col-span-2">
              <div className="w-12 h-12 bg-gray-200 rounded-lg shrink-0" />
              <div className="space-y-1.5 flex-1">
                <div className="h-4 w-32 bg-gray-200 rounded" />
                <div className="h-3 w-20 bg-gray-100 rounded" />
              </div>
            </div>
            <div className="h-4 w-20 bg-gray-100 rounded" />
            <div className="h-4 w-16 bg-gray-100 rounded" />
            <div className="h-4 w-12 bg-gray-100 rounded" />
            <div className="flex items-center justify-end gap-2 ml-auto">
              <div className="h-7 w-7 bg-gray-100 rounded" />
              <div className="h-7 w-7 bg-gray-100 rounded" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
