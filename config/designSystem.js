/**
 * Canonical Design System Tokens: PURO RESET (Streetwear & Performance Gear · BY NOXA)
 * Grounded in design.md and synchronized with Google Stitch official project.
 * Updating these tokens automatically propagates styles across buttons, elements,
 * containers, cards and the admin inspector.
 */

export const designTokens = {
  theme: {
    primary: '#0A1128',          // Midnight Navy (High Elegance)
    primaryHover: '#FF5E00',     // Street Orange
    accentFlame: '#FF5E00',      // Vibrant Street Orange
    accentYellow: '#FFC000',     // Speed Yellow
    accentGold: '#FBBA42',       // Accent Gold
    background: '#FFFFFF',       // Clean Storefront Canvas
    backgroundDark: '#0A1128',   // Hero & Dark Canvas
    canvasDark: '#0A0E17',       // Deep Dark Canvas
    surface: '#F8F9FA',          // Subtle Light Grey Section
    surfaceDark: '#121826',      // Dark Surface for Cards & Admin
    surfacePitch: '#000000',     // Pitch Black for Sidebars & Accents
    surfaceHover: '#1A2234',     // Dark Surface Hover
    text: '#0A1128',             // Deep Navy High-Contrast Text
    textDark: '#FFFFFF',         // White Text on Dark Backgrounds
    textMuted: '#6B7280',        // Asphalt Gray Subtitle & Labels
    textSecondary: '#A0AABF',    // Secondary Muted Text
    border: '#E5E7EB',           // Crisp 1px Hairline Border
    borderDark: '#23273A',       // Dark Section Border
    gradientPrimary: 'linear-gradient(135deg, #FF5E00 0%, #FFC000 100%)',
    gradientMolten: 'linear-gradient(135deg, #FF5E00 0%, #FFC107 100%)',
  },
  palette: [
    { label: "Midnight Navy (Puro Reset)", hex: "#0A1128", bgClass: "bg-[#0A1128] text-white hover:bg-slate-900" },
    { label: "Street Orange (Puro Reset)", hex: "#FF5E00", bgClass: "bg-[#FF5E00] text-white hover:bg-orange-600" },
    { label: "Speed Yellow (Puro Reset)", hex: "#FFC000", bgClass: "bg-[#FFC000] text-gray-950 hover:bg-amber-400" },
    { label: "Flame Accent (Puro Reset)", hex: "#DE5C23", bgClass: "bg-[#DE5C23] text-white hover:bg-orange-700" },
    { label: "Dark Canvas (Puro Reset)", hex: "#0A0E17", bgClass: "bg-[#0A0E17] text-white hover:bg-black" },
    { label: "Deep Surface", hex: "#121826", bgClass: "bg-[#121826] text-white hover:bg-[#182033]" },
    { label: "Blanco Puro", hex: "#FFFFFF", bgClass: "bg-white text-gray-900 border border-gray-300 hover:bg-gray-50" },
    { label: "Gris Asfalto", hex: "#6B7280", bgClass: "bg-gray-500 text-white hover:bg-gray-600" },
    { label: "Gris Suave", hex: "#F4F5F7", bgClass: "bg-slate-100 text-slate-900 hover:bg-slate-200" },
    { label: "Boutique Navy", hex: "#1E3A8A", bgClass: "bg-blue-900 text-white hover:bg-blue-950" },
  ],
  lightingPresets: [
    { label: "Puro Flame", c1: "#0A1128", c2: "#FF5E00" },
    { label: "Speed Neon", c1: "#0A0E17", c2: "#FFC000" },
    { label: "Puro Reset Dark", c1: "#0B111A", c2: "#1E3A8A" },
    { label: "Cyber Blue", c1: "#090D16", c2: "#3B82F6" },
    { label: "Aura Violet", c1: "#0C071E", c2: "#A855F7" },
    { label: "Luxe Light", c1: "#F8F9FA", c2: "#FF5E00" },
  ],
  buttons: {
    defaultRadius: 'rounded-md',
    shapes: {
      rectangular: 'rounded-none',
      soft: 'rounded-md',
      curved: 'rounded-xl',
      pill: 'rounded-full',
    },
    primary: 'bg-[#0A1128] text-white hover:bg-[#FF5E00] shadow-xs transition-all duration-200',
    secondary: 'bg-white text-[#0A1128] border border-gray-200 hover:bg-gray-50 transition-colors',
    outline: 'bg-transparent text-[#0A1128] border border-[#0A1128] hover:bg-[#0A1128] hover:text-white transition-colors',
    flame: 'bg-gradient-to-r from-[#FF5E00] to-[#FFC000] text-black font-bold shadow-md hover:brightness-105 transition-all',
  },
  cards: {
    radius: 'rounded-lg',
    border: 'border border-gray-200/80 dark:border-[#23273A]',
    shadow: 'shadow-2xs hover:shadow-md transition-shadow duration-300',
  },
  sections: {
    padding: {
      compact: 'py-8 sm:py-12',
      normal: 'py-16 sm:py-20',
      spacious: 'py-24 sm:py-32',
    },
    maxWidth: 'max-w-7xl',
  },
  typography: {
    fontDisplay: "font-['Space_Grotesk',sans-serif] font-bold tracking-tight",
    fontHeading: "font-['Space_Grotesk',sans-serif] font-bold tracking-tight",
    fontAccent: "font-['Chivo',sans-serif] font-bold uppercase tracking-wider",
    fontBody: "font-['Inter',sans-serif] text-base font-normal leading-relaxed",
  },
  editorial: {
    microtag: "editorial-microtag",
    hairline: "editorial-hairline",
    doubleBezel: "editorial-double-bezel",
    pillCta: "editorial-pill-cta",
    liquidGlass: "surface-liquid-glass",
    translucent: "surface-translucent",
  },
};

export default designTokens;
