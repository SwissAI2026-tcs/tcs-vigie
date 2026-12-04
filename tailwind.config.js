/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eef7fb',
          100: '#d8edf6',
          200: '#b3dcec',
          300: '#7fc3dd',
          400: '#4aa6c9',
          500: '#2a8ab1',
          600: '#1e6e92',
          700: '#1b5976',
          800: '#1a4a61',
          900: '#193e51',
          950: '#0f2836',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
