import type { Config } from 'tailwindcss';

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'rgb(var(--bg-rgb) / <alpha-value>)',
        surface: 'rgb(var(--surface-rgb) / <alpha-value>)',
        'surface-2': 'rgb(var(--surface-2-rgb) / <alpha-value>)',
        border: 'rgb(var(--border-rgb) / <alpha-value>)',
        'border-strong': 'rgb(var(--border-strong-rgb) / <alpha-value>)',
        ink: 'rgb(var(--ink-rgb) / <alpha-value>)',
        'ink-muted': 'rgb(var(--ink-muted-rgb) / <alpha-value>)',
        primary: {
          DEFAULT: 'rgb(var(--primary-rgb) / <alpha-value>)',
          hover: 'rgb(var(--primary-hover-rgb) / <alpha-value>)',
          soft: 'var(--primary-soft)',
          ink: 'rgb(var(--primary-ink-rgb) / <alpha-value>)',
        },
        pink: {
          DEFAULT: 'rgb(var(--pink-rgb) / <alpha-value>)',
          soft: 'var(--pink-soft)',
        },
        present: {
          DEFAULT: 'rgb(var(--present-sq-rgb) / <alpha-value>)',
          soft: 'var(--present-soft)',
          ink: 'rgb(var(--present-ink-rgb) / <alpha-value>)',
        },
        warning: {
          DEFAULT: 'rgb(var(--warning-sq-rgb) / <alpha-value>)',
          soft: 'var(--warning-soft)',
          ink: 'rgb(var(--warning-ink-rgb) / <alpha-value>)',
        },
        absent: {
          DEFAULT: 'rgb(var(--absent-sq-rgb) / <alpha-value>)',
          soft: 'var(--absent-soft)',
          ink: 'rgb(var(--absent-ink-rgb) / <alpha-value>)',
        },
        accent: {
          50: 'var(--primary-soft)',
          100: 'var(--primary-soft)',
          200: 'var(--primary-soft)',
          500: '#7B2FFF',
          600: '#7B2FFF',
          700: '#6A1FF0',
        },
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'Figtree', 'system-ui', 'sans-serif'],
        sans: ['Figtree', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['Figtree', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      borderRadius: {
        control: '10px',
        panel: '16px',
        modal: '24px',
      },
      boxShadow: {
        float: '0 16px 38px -12px rgba(15, 7, 32, 0.42), 0 4px 10px -2px rgba(15, 7, 32, 0.16)',
        popover: '0 12px 30px -8px rgba(15, 7, 32, 0.34)',
        btn: '0 8px 22px -6px rgba(123, 47, 255, 0.48)',
      },
    },
  },
  plugins: [],
} satisfies Config;
