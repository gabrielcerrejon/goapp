"use client";

export default function LoadingState({ message }) {
  return (
    <div className="flex flex-col items-center justify-center py-12">
      <div className="mb-4 h-8 w-8 animate-spin rounded-full border-2 border-neutral-200 dark:border-neutral-800 border-t-neutral-900 dark:border-t-white"></div>
      {message && <p className="text-xs font-sans font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">{message}</p>}
    </div>
  );
}
