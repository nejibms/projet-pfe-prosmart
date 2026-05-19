/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        syne: ['Syne', 'sans-serif'],
        dm: ['DM Sans', 'sans-serif'],
      },
      colors: {
        brand: {
          DEFAULT: '#6EE7B7',
          50: '#F0FDF9',
          100: '#CCFBEF',
          500: '#6EE7B7',
          600: '#34D399',
          700: '#10B981',
        },
        dark: {
          900: '#080C10',
          800: '#0D1117',
          700: '#161B22',
          600: '#21262D',
          500: '#30363D',
          400: '#484F58',
        },
      },
    },
  },
  plugins: [],
}
