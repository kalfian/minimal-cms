/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          975: '#08080a',
          950: '#0a0a0c',
          925: '#0d0d10',
          900: '#101013',
          850: '#15151a',
          800: '#1a1a20',
          750: '#212129',
          700: '#2a2a33',
        },
        cream: {
          50: '#f4f4f5',
          100: '#e9e9ec',
          200: '#d4d4d8',
          300: '#b6b6bd',
          400: '#9a9aa3',
          500: '#71717a',
          600: '#52525b',
          700: '#3f3f46',
        },
        accent: {
          DEFAULT: '#d4a574',
          soft: '#e7c89b',
          deep: '#a87f4f',
          ink: '#1a1107',
        },
        rule: {
          DEFAULT: 'rgba(255,255,255,0.06)',
          strong: 'rgba(255,255,255,0.10)',
          contrast: 'rgba(255,255,255,0.14)',
        },
      },
      fontFamily: {
        sans: ['Geist', 'ui-sans-serif', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        serif: ['"Source Serif 4"', '"Source Serif Pro"', 'Georgia', 'ui-serif', 'serif'],
        display: ['"Source Serif 4"', '"Source Serif Pro"', 'Georgia', 'ui-serif', 'serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      boxShadow: {
        'rule-inset': 'inset 0 0 0 1px rgba(255,255,255,0.06)',
        'rule-focus': '0 0 0 3px rgba(212, 165, 116, 0.18)',
        'rule-focus-rose': '0 0 0 3px rgba(248, 113, 113, 0.18)',
        'panel': '0 1px 0 rgba(255,255,255,0.04), 0 12px 36px -16px rgba(0,0,0,0.6)',
        'btn-accent': '0 1px 0 rgba(255,255,255,0.18) inset, 0 6px 14px -6px rgba(212,165,116,0.35)',
      },
      letterSpacing: {
        'editorial': '-0.018em',
      },
      animation: {
        'fade-in': 'fadeIn 200ms ease-out',
        'slide-up': 'slideUp 240ms cubic-bezier(0.2,0.8,0.2,1)',
        'pulse-soft': 'pulseSoft 2s ease-in-out infinite',
      },
      keyframes: {
        fadeIn: { '0%': { opacity: 0 }, '100%': { opacity: 1 } },
        slideUp: { '0%': { opacity: 0, transform: 'translateY(6px)' }, '100%': { opacity: 1, transform: 'translateY(0)' } },
        pulseSoft: { '0%,100%': { opacity: 1 }, '50%': { opacity: 0.55 } },
      },
    },
  },
  plugins: [],
};
