"use client";

export default function Pagination({ currentPage, totalPages, onPageChange }) {
  if (totalPages <= 1) return null;

  return (
    <div className="flex items-center justify-center space-x-2 py-4">
      <button
        disabled={currentPage <= 1}
        onClick={() => onPageChange(currentPage - 1)}
        className="rounded-none border border-black/25 dark:border-white/25 bg-white dark:bg-[#0A1128] px-3.5 py-1.5 lg:px-5 lg:py-2.5 text-xs lg:text-sm font-heading font-bold uppercase tracking-[0.1em] text-zinc-900 dark:text-zinc-100 hover:bg-neutral-950 hover:text-white hover:border-neutral-950 dark:hover:bg-white dark:hover:text-neutral-950 dark:hover:border-white disabled:opacity-40 transition-colors cursor-pointer"
      >
        Anterior
      </button>
      <span className="text-xs font-sans font-medium uppercase tracking-wider text-zinc-500 px-2 tabular-nums">
        Pág. {currentPage} / {totalPages}
      </span>
      <button
        disabled={currentPage >= totalPages}
        onClick={() => onPageChange(currentPage + 1)}
        className="rounded-none border border-black/25 dark:border-white/25 bg-white dark:bg-[#0A1128] px-3.5 py-1.5 lg:px-5 lg:py-2.5 text-xs lg:text-sm font-heading font-bold uppercase tracking-[0.1em] text-zinc-900 dark:text-zinc-100 hover:bg-neutral-950 hover:text-white hover:border-neutral-950 dark:hover:bg-white dark:hover:text-neutral-950 dark:hover:border-white disabled:opacity-40 transition-colors cursor-pointer"
      >
        Siguiente
      </button>
    </div>
  );
}
