/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"IBM Plex Sans Thai"', "system-ui", "sans-serif"],
        kanit: ['"IBM Plex Sans Thai"', "system-ui", "sans-serif"],
      },
      colors: {
        navy: {
          950: "#061D2E",
          900: "#0B3954",
          800: "#104E70",
          700: "#16658F",
        },
        hydro: {
          50: "#F0F9FF",
          100: "#E0F2FE",
          500: "#0EA5E9",
          600: "#0284C7",
          700: "#0369A1",
        },
      },
      boxShadow: {
        card: "0 1px 2px 0 rgba(15, 23, 42, 0.05), 0 1px 3px 0 rgba(15, 23, 42, 0.04)",
        elevated: "0 8px 24px -6px rgba(11, 57, 84, 0.14)",
      },
    },
  },
  plugins: [],
};
