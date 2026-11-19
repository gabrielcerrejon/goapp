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
          "'Google Sans'",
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
          "'Google Sans'",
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
          "'Google Sans'",
          "-apple-system",
          "BlinkMacSystemFont",
          "'SF Pro'",
          "'Inter'",
          "sans-serif"
        ],
        chivo: [
          "'Google Sans'",
          "-apple-system",
          "BlinkMacSystemFont",
          "'SF Pro'",
          "'Inter'",
          "sans-serif"
        ],
        space: [
          "'Google Sans'",
          "-apple-system",
          "BlinkMacSystemFont",
          "'SF Pro Display'",
          "'Plus Jakarta Sans'",
          "'Inter'",
          "sans-serif"
        ],
        sans: [
          "'Google Sans'",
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
        cyan: {
          50: "rgb(var(--ygt-accent-50, 240 249 255) / <alpha-value>)",
          100: "rgb(var(--ygt-accent-100, 224 242 254) / <alpha-value>)",
          200: "rgb(var(--ygt-accent-200, 186 230 253) / <alpha-value>)",
          300: "rgb(var(--ygt-accent-300, 125 211 252) / <alpha-value>)",
          400: "rgb(var(--ygt-accent-400, 56 189 248) / <alpha-value>)",
          500: "rgb(var(--ygt-accent-500, 14 165 233) / <alpha-value>)",
          600: "rgb(var(--ygt-accent-600, 2 132 199) / <alpha-value>)",
          700: "rgb(var(--ygt-accent-700, 3 105 161) / <alpha-value>)",
          800: "rgb(var(--ygt-accent-800, 7 89 133) / <alpha-value>)",
          900: "rgb(var(--ygt-accent-900, 12 74 110) / <alpha-value>)",
          950: "rgb(var(--ygt-accent-950, 8 47 73) / <alpha-value>)",
        },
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
