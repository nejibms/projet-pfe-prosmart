/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        syne: ['"Plus Jakarta Sans"', 'sans-serif'],
        dm: ['Manrope', 'sans-serif'],
      },
      colors: {
        brand: {
          DEFAULT: '#A78BFA',
          50: '#F5F3FF',
          100: '#EDE9FE',
          500: '#A78BFA',
          600: '#7C3AED',
          700: '#6D28D9',
        },
        dark: {
          900: '#09090B',
          800: '#111113',
          700: '#18181B',
          600: '#27272A',
          500: '#3F3F46',
          400: '#71717A',
        },
      },
    },
  },
  plugins: [],
}
