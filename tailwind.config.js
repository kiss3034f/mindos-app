/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: 'var(--bg-canvas)',
        card: 'var(--bg-card)',
        subtle: 'var(--bg-subtle)',
        sidebar: 'var(--bg-sidebar)',
        heading: 'var(--text-heading)',
        body: 'var(--text-body)',
        muted: 'var(--text-muted)',
        // Legacy aliases mapped to semantic CSS variables
        paper: 'var(--bg-card)',
        ink: 'var(--text-heading)',
        coal: 'var(--text-body)',
        rule: {
          DEFAULT: 'var(--border-subtle)',
          strong: 'var(--border-strong)',
        },
        mist: 'var(--bg-subtle)',
        brand: {
          DEFAULT: 'var(--accent-primary)',
          hover: 'var(--accent-primary-hover)',
          soft: 'var(--accent-primary-soft)',
        },
        cobalt: {
          DEFAULT: 'var(--accent-primary)',
          hover: 'var(--accent-primary-hover)',
          soft: 'var(--accent-primary-soft)',
        },
        ok: {
          DEFAULT: 'var(--accent-emerald)',
          soft: 'var(--accent-emerald-soft)',
        },
        warn: {
          DEFAULT: 'var(--accent-amber)',
          soft: 'var(--accent-amber-soft)',
        },
        bad: {
          DEFAULT: 'var(--accent-rose)',
          soft: 'var(--accent-rose-soft)',
        },
        'violet-ui': {
          DEFAULT: 'var(--accent-violet)',
          soft: 'var(--accent-violet-soft)',
        },
      },
      boxShadow: {
        card: 'var(--shadow-card)',
        'card-hover': 'var(--shadow-card-hover)',
      },
      fontFamily: {
        sans: ['"Be Vietnam Pro"', 'system-ui', 'Segoe UI', 'Arial', 'sans-serif'],
      },
      maxWidth: {
        prose: '72ch',
        workspace: '1200px',
      },
    },
  },
  plugins: [],
};
