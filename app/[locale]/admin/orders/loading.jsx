export default function AdminOrdersLoading() {
  return (
    <div className="w-full max-w-full min-w-0 space-y-5 sm:space-y-6 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="h-7 w-32 bg-gray-200 rounded-lg" />
        <div className="h-6 w-20 bg-gray-200 rounded-full" />
      </div>

      <div className="bg-white rounded-xl shadow-xs border border-gray-200/80 p-4 sm:p-6 space-y-4">
        {/* Table Header */}
        <div className="grid grid-cols-5 gap-4 pb-3 border-b border-gray-100">
          <div className="h-4 w-20 bg-gray-200 rounded" />
          <div className="h-4 w-24 bg-gray-200 rounded" />
          <div className="h-4 w-20 bg-gray-200 rounded" />
          <div className="h-4 w-20 bg-gray-200 rounded" />
          <div className="h-4 w-16 bg-gray-200 rounded ml-auto" />
        </div>

        {/* Table Rows */}
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="grid grid-cols-5 gap-4 py-3 border-b border-gray-50 items-center">
            <div className="h-4 w-24 bg-gray-100 rounded" />
            <div className="h-4 w-32 bg-gray-100 rounded" />
            <div className="h-5 w-20 bg-gray-100 rounded-full" />
            <div className="h-4 w-16 bg-gray-100 rounded" />
            <div className="h-7 w-14 bg-gray-100 rounded ml-auto" />
          </div>
        ))}
      </div>
    </div>
  );
}
