import Link from "@/components/shared/LocalizedLink";

export default function NotFound() {
  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center">
      <span className="text-xs font-mono font-bold uppercase tracking-widest text-[#FF5E00] mb-2">
        ERROR 404
      </span>
      <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-neutral-900 dark:text-white mb-4">
        Página no encontrada
      </h1>
      <p className="text-base text-neutral-500 dark:text-neutral-400 mb-8 max-w-md">
        Lo sentimos, la página que buscas no existe, ha sido movida o el enlace es incorrecto.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/"
          className="px-6 py-3 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 font-bold text-xs hover:bg-neutral-800 dark:hover:bg-neutral-100 transition-colors shadow-xs"
        >
          Volver a la portada
        </Link>
        <Link
          href="/categories"
          className="px-6 py-3 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 font-bold text-xs hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors"
        >
          Explorar catálogo
        </Link>
      </div>
    </div>
  );
}
