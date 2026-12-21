/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Figtree', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'] },
      colors: {
        ink: { DEFAULT: '#0e2a33', soft: '#4a6570' },
        clinic: { 50: '#f2f9fa', 100: '#e2f1f3', 200: '#c3e2e6', 600: '#0e7c86', 700: '#0b656e', 800: '#0a4f57' },
      },
      boxShadow: { card: '0 1px 2px rgba(14,42,51,.06), 0 4px 14px -6px rgba(14,42,51,.10)' },
    },
  },
  plugins: [],
};
