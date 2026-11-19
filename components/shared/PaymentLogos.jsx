"use client";

// components/shared/PaymentLogos.jsx
// Logotipos oficiales vectoriales originales de Stripe y redes de pago (Visa, Mastercard, Amex, Apple Pay, Google Pay, PayPal, Bizum, etc.)

export function VisaLogo({ className = "h-6 w-auto", alt = "Visa" }) {
  return (
    <img
      src="/stripe-brands/visa.svg"
      alt={alt}
      className={`object-contain inline-block select-none ${className}`}
      loading="lazy"
    />
  );
}

export function MastercardLogo({ className = "h-6 w-auto", alt = "Mastercard" }) {
  return (
    <img
      src="/stripe-brands/mastercard.svg"
      alt={alt}
      className={`object-contain inline-block select-none ${className}`}
      loading="lazy"
    />
  );
}

export function AmexLogo({ className = "h-6 w-auto", alt = "American Express" }) {
  return (
    <img
      src="/stripe-brands/amex.svg"
      alt={alt}
      className={`object-contain inline-block select-none ${className}`}
      loading="lazy"
    />
  );
}

export function DiscoverLogo({ className = "h-6 w-auto", alt = "Discover" }) {
  return (
    <img
      src="/stripe-brands/discover.svg"
      alt={alt}
      className={`object-contain inline-block select-none ${className}`}
      loading="lazy"
    />
  );
}

export function DinersLogo({ className = "h-6 w-auto", alt = "Diners Club" }) {
  return (
    <img
      src="/stripe-brands/diners.svg"
      alt={alt}
      className={`object-contain inline-block select-none ${className}`}
      loading="lazy"
    />
  );
}

export function JcbLogo({ className = "h-6 w-auto", alt = "JCB" }) {
  return (
    <img
      src="/stripe-brands/jcb.svg"
      alt={alt}
      className={`object-contain inline-block select-none ${className}`}
      loading="lazy"
    />
  );
}

export function UnionPayLogo({ className = "h-6 w-auto", alt = "UnionPay" }) {
  return (
    <img
      src="/stripe-brands/unionpay.svg"
      alt={alt}
      className={`object-contain inline-block select-none ${className}`}
      loading="lazy"
    />
  );
}

export function MaestroLogo({ className = "h-6 w-auto", alt = "Maestro" }) {
  return (
    <img
      src="/stripe-brands/maestro.svg"
      alt={alt}
      className={`object-contain inline-block select-none ${className}`}
      loading="lazy"
    />
  );
}

export function ApplePayLogo({ className = "h-6 w-auto", alt = "Apple Pay" }) {
  return (
    <img
      src="/stripe-brands/apple-pay.svg"
      alt={alt}
      className={`object-contain inline-block select-none ${className}`}
      loading="lazy"
    />
  );
}

export function GooglePayLogo({ className = "h-6 w-auto", alt = "Google Pay" }) {
  return (
    <img
      src="/stripe-brands/google-pay.svg"
      alt={alt}
      className={`object-contain inline-block select-none ${className}`}
      loading="lazy"
    />
  );
}

export function PayPalLogo({ className = "h-6 w-auto", alt = "PayPal" }) {
  return (
    <img
      src="/stripe-brands/paypal.svg"
      alt={alt}
      className={`object-contain inline-block select-none ${className}`}
      loading="lazy"
    />
  );
}

export function BizumLogo({ className = "h-6 w-auto", alt = "Bizum" }) {
  return (
    <img
      src="/stripe-brands/bizum.svg"
      alt={alt}
      className={`object-contain inline-block select-none ${className}`}
      loading="lazy"
    />
  );
}

export function GenericCardLogo({ className = "h-6 w-auto", alt = "Tarjeta" }) {
  return (
    <img
      src="/stripe-brands/card-generic.svg"
      alt={alt}
      className={`object-contain inline-block select-none ${className}`}
      loading="lazy"
    />
  );
}

export function StripeBadge({ className = "h-6 w-auto" }) {
  return (
    <svg className={className} viewBox="0 0 64 28" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="64" height="28" rx="4" fill="#635BFF" />
      <g fill="#FFFFFF" transform="translate(10, 6)">
        <text
          x="22"
          y="12"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="11"
          fontWeight="bold"
          fontFamily="system-ui, -apple-system, sans-serif"
          letterSpacing="-0.3"
        >
          stripe
        </text>
      </g>
    </svg>
  );
}

// Componente inteligente para resolver automáticamente el logo oficial por marca o tipo
export function PaymentMethodBadge({ brand = "card", className = "h-6 w-auto" }) {
  const b = String(brand || "").toLowerCase().trim();

  if (b.includes("visa")) return <VisaLogo className={className} />;
  if (b.includes("master") || b.includes("mc")) return <MastercardLogo className={className} />;
  if (b.includes("amex") || b.includes("american")) return <AmexLogo className={className} />;
  if (b.includes("discover")) return <DiscoverLogo className={className} />;
  if (b.includes("diners")) return <DinersLogo className={className} />;
  if (b.includes("jcb")) return <JcbLogo className={className} />;
  if (b.includes("union")) return <UnionPayLogo className={className} />;
  if (b.includes("maestro")) return <MaestroLogo className={className} />;
  if (b.includes("apple")) return <ApplePayLogo className={className} />;
  if (b.includes("google") || b.includes("gpay")) return <GooglePayLogo className={className} />;
  if (b.includes("paypal")) return <PayPalLogo className={className} />;
  if (b.includes("bizum")) return <BizumLogo className={className} />;

  return <GenericCardLogo className={className} />;
}
