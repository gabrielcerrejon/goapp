"use client";

export default function EmptyState({ title, description, actionLabel, onAction, icon }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center text-gray-500">
      {icon && <div className="mb-4 text-4xl">{icon}</div>}
      <h3 className="mb-2 text-lg font-heading font-extrabold uppercase tracking-tight text-gray-900 dark:text-white">{title}</h3>
      {description && <p className="mb-4 text-xs font-sans text-gray-500 dark:text-gray-400 max-w-sm">{description}</p>}
      {actionLabel && onAction && (
        <button
          onClick={onAction}
          className="rounded-sm bg-gradient-to-r from-[#FF5E00] to-[#FFC000] px-5 py-2.5 text-xs font-heading font-black uppercase tracking-wider text-black hover:brightness-110 shadow-md shadow-[#FF5E00]/20 transition-all cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
