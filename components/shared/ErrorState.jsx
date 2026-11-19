"use client";

export default function ErrorState({ message, onRetry }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <div className="mb-4 text-4xl text-red-500">⚠️</div>
      <p className="mb-4 text-xs font-sans font-semibold uppercase tracking-wider text-rose-500">{message || "Ocurrió un error inesperado."}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="ygt-glass-btn font-sans font-semibold text-xs uppercase tracking-wider px-5 py-2"
        >
          Reintentar
        </button>
      )}
    </div>
  );
}
