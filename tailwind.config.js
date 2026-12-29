/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#FFFFFF',
        ink: '#1A1A1A',
        coal: '#4A4A4A',
        rule: '#D9D9D9',
        mist: '#F3F4F6',
        cobalt: { DEFAULT: '#1D3FBF', soft: '#E8ECFA' },
        ok: { DEFAULT: '#1B6E3F', soft: '#E6F2EA' },
        bad: { DEFAULT: '#A4221B', soft: '#F8E7E6' },
        warn: { DEFAULT: '#7A5200', soft: '#FBF1DC' },
      },
      fontFamily: {
        sans: ['"Be Vietnam Pro"', 'system-ui', 'Segoe UI', 'Arial', 'sans-serif'],
      },
      maxWidth: { prose: '72ch' },
    },
  },
  plugins: [],
};
