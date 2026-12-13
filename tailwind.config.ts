import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        emerald: {
          950: "#04241B",
          900: "#073B2C",
          800: "#0B4D3A",
          700: "#0F604A",
          600: "#15775C",
        },
        gold: {
          50: "#FBF6E6",
          100: "#F5E9C2",
          200: "#EDD68C",
          300: "#E2C15A",
          400: "#D4AC3A",
          500: "#C29525",
          600: "#9E771B",
          700: "#7A5B16",
        },
        charcoal: {
          50: "#F5F5F3",
          100: "#E7E7E3",
          200: "#CFCFC9",
          400: "#8A8C86",
          600: "#4A4D49",
          700: "#323532",
          800: "#232624",
          900: "#171918",
          950: "#0E0F0F",
        },
      },
      fontFamily: {
        display: ['"Playfair Display"', "Georgia", "serif"],
        sans: ['"Inter"', "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(0,0,0,.06), 0 4px 16px rgba(4,36,27,.06)",
      },
      keyframes: {
        pulseRing: {
          "0%": { boxShadow: "0 0 0 0 rgba(212,172,58,.6)" },
          "100%": { boxShadow: "0 0 0 14px rgba(212,172,58,0)" },
        },
        slideUp: {
          "0%": { transform: "translateY(100%)" },
          "100%": { transform: "translateY(0)" },
        },
        fadeIn: { "0%": { opacity: "0" }, "100%": { opacity: "1" } },
      },
      animation: {
        pulseRing: "pulseRing 1.4s ease-out infinite",
        slideUp: "slideUp .25s ease-out",
        fadeIn: "fadeIn .2s ease-out",
      },
    },
  },
  plugins: [],
};
export default config;
