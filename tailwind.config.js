/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}"
  ],
  theme: {
    extend: {
      colors: {
        // SaneBox-inspired palette: deep navy/blue + warm coral accent
        ink: {
          50:  "#f5f7fb",
          100: "#e7ecf5",
          200: "#cbd5e6",
          300: "#9aa9c5",
          400: "#6577a1",
          500: "#3f4f7d",
          600: "#2c3a64",
          700: "#1f2a4d",
          800: "#161e3a",
          900: "#0d1326"
        },
        coral: {
          50:  "#fff3f0",
          100: "#ffe2d8",
          200: "#ffc0ac",
          300: "#ff9777",
          400: "#ff6f47",
          500: "#ff4d1c",
          600: "#e83a0a",
          700: "#bf2d05",
          800: "#962406",
          900: "#6e1c06"
        },
        teal: {
          400: "#2dd4bf",
          500: "#14b8a6",
          600: "#0d9488"
        }
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
        display: ["'Plus Jakarta Sans'", "Inter", "ui-sans-serif", "system-ui", "sans-serif"]
      },
      boxShadow: {
        soft: "0 1px 2px rgba(13,19,38,0.04), 0 8px 24px rgba(13,19,38,0.06)",
        lift: "0 2px 6px rgba(13,19,38,0.06), 0 24px 48px -12px rgba(13,19,38,0.18)"
      },
      animation: {
        "fade-in": "fadeIn 240ms ease-out both",
        "rise": "rise 360ms cubic-bezier(.2,.7,.2,1) both",
        "pulse-dot": "pulseDot 1.4s ease-in-out infinite"
      },
      keyframes: {
        fadeIn: { "0%": { opacity: 0 }, "100%": { opacity: 1 } },
        rise: { "0%": { opacity: 0, transform: "translateY(8px)" }, "100%": { opacity: 1, transform: "translateY(0)" } },
        pulseDot: { "0%,100%": { opacity: .4 }, "50%": { opacity: 1 } }
      }
    }
  },
  plugins: []
};
