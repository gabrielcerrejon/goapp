/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./chatbot-module/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        display: [
          "-apple-system",
          "BlinkMacSystemFont",
          "'SF Pro Display'",
          "'SF Pro'",
          "'Plus Jakarta Sans'",
          "'Inter'",
          "system-ui",
          "sans-serif"
        ],
        heading: [
          "-apple-system",
          "BlinkMacSystemFont",
          "'SF Pro Display'",
          "'SF Pro'",
          "'Plus Jakarta Sans'",
          "'Inter'",
          "system-ui",
          "sans-serif"
        ],
        accent: [
          "-apple-system",
          "BlinkMacSystemFont",
          "'SF Pro'",
          "'Inter'",
          "sans-serif"
        ],
        chivo: [
          "-apple-system",
          "BlinkMacSystemFont",
          "'SF Pro'",
          "'Inter'",
          "sans-serif"
        ],
        space: [
          "-apple-system",
          "BlinkMacSystemFont",
          "'SF Pro Display'",
          "'Plus Jakarta Sans'",
          "'Inter'",
          "sans-serif"
        ],
        sans: [
          "-apple-system",
          "BlinkMacSystemFont",
          "'SF Pro Text'",
          "'SF Pro'",
          "'Inter'",
          "system-ui",
          "sans-serif"
        ],
        mono: [
          "'SF Mono'",
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Monaco",
          "Consolas",
          "'Liberation Mono'",
          "monospace"
        ],
      },
      colors: {
        puro: {
          navy: "#0A1128",
          dark: "#0A0E17",
          surface: "#121826",
          orange: "#FF5E00",
          yellow: "#FFC000",
          marigold: "#FFC107",
          flame: "#DE5C23",
          muted: "#6B7280",
          border: "#23273A",
        },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "var(--main-bg, hsl(var(--background)))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
    },
  },
  darkMode: "class",
  plugins: [],
};
