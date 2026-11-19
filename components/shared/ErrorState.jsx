"use client";

export default function ErrorState({ message, onRetry }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <div className="mb-4 text-4xl text-red-500">⚠️</div>
      <p className="mb-4 text-xs font-mono uppercase text-rose-500">{message || "Ocurrió un error inesperado."}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="rounded-sm bg-[#0A1128] text-white hover:bg-[#FF5E00] hover:text-black font-mono text-xs uppercase tracking-wider px-4 py-2 transition-colors cursor-pointer"
        >
          Reintentar
        </button>
      )}
    </div>
  );
}
