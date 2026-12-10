/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)',
        surface: 'var(--surface)',
        'surface-2': 'var(--surface-2)',
        border: 'var(--border)',
        text: 'var(--text)',
        'text-muted': 'var(--text-muted)',
        primary: 'var(--primary)',
        'primary-hover': 'var(--primary-hover)',
        'primary-soft': 'var(--primary-soft)',
        'primary-contrast': 'var(--primary-contrast)',
        violet: 'var(--violet)',
        accent: 'var(--accent)',
        success: 'var(--success)',
        danger: 'var(--danger)',
        ring: 'var(--ring)',
      },
      fontFamily: {
        sans: ['Inter', 'Noto Sans Devanagari', 'sans-serif'],
        display: ['Inter', 'Noto Sans Devanagari', 'sans-serif'],
      },
      fontSize: {
        'display': ['1.75rem', { lineHeight: '1.2', letterSpacing: '-0.02em', fontWeight: '700' }],
        'title': ['1.25rem', { lineHeight: '1.3', letterSpacing: '-0.02em', fontWeight: '700' }],
        'body': ['1rem', { lineHeight: '1.6', fontWeight: '400' }],
        'caption': ['0.75rem', { lineHeight: '1.5', fontWeight: '500' }],
      },
      spacing: {
        'sidebar': '15rem',
        'header': '4rem',
        'touch': '2.75rem',
      },
      maxWidth: {
        content: '48rem',
        shell: '80rem',
      },
      borderRadius: {
        '2xl': '1rem',
        'xl': '0.75rem',
      },
      boxShadow: {
        card: 'var(--shadow)',
        soft: 'var(--shadow-sm)',
      },
      transitionDuration: {
        DEFAULT: '150ms',
        motion: '200ms',
      },
      ringColor: {
        DEFAULT: 'var(--ring)',
      },
      outlineColor: {
        ring: 'var(--ring)',
      },
    },
  },
  plugins: [],
}
