"use client";

export default function CheckoutButton({ disabled, onClick, loading, label = "Checkout" }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled || loading}
      className="w-full flex items-center justify-center rounded-none border-0 bg-gradient-to-r from-[#FF5E00] to-[#FFC000] px-6 py-3.5 lg:py-4 text-sm lg:text-base font-heading font-black uppercase tracking-[0.12em] text-black shadow-lg shadow-[#FF5E00]/25 hover:brightness-110 active:scale-[0.99] disabled:opacity-50 disabled:grayscale disabled:cursor-not-allowed transition-all"
    >
      {loading ? (
        <span className="flex items-center gap-2">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-black border-t-transparent"></div>
          <span>PROCESANDO...</span>
        </span>
      ) : (
        label
      )}
    </button>
  );
}
