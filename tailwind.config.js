/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // TCS Vigie palette — "The Trusted Noticeboard" (see DESIGN.md).
        // `brand` and `slate` scales are remapped onto the warm paper/green
        // system so existing utility classes render on-palette.
        brand: {
          50: '#f4f9ea',
          100: '#e7f2d1',
          200: '#d0e5a5',
          300: '#b3d374',
          400: '#97bd4b',
          500: '#7fa632',
          600: '#69a023', // tcs-green — decorative/large fills
          700: '#567f22', // tcs-green-deep — interactive: buttons, links, active states (AA on paper/white)
          800: '#47691a', // hover/active
          900: '#3a5717',
          950: '#1b4d47', // pine — high-emphasis surfaces (header)
        },
        slate: {
          50: '#f5f1e9', // paper
          100: '#ede1cd', // cream
          200: '#d6cebc', // taupe-light — borders/dividers
          300: '#cbbba5', // taupe
          400: '#a3977f',
          500: '#686868', // helper text — darkened for AA on paper/white
          600: '#575757', // slate
          700: '#3a3a3a', // ink-soft
          800: '#2b2b2b',
          900: '#222222', // ink
          950: '#191919',
        },
        paper: '#f5f1e9',
        cream: '#ede1cd',
        sand: '#e3ddd3',
        taupe: '#cbbba5',
        'taupe-light': '#d6cebc',
        ink: '#222222',
        pine: '#1b4d47',
        'signal-yellow': '#ffeb00',
        verdict: {
          safe: '#567f22',
          caution: '#b07c00',
          'caution-deep': '#8a5f00',
          danger: '#cd0046',
          'danger-deep': '#a8003a',
        },
        'verdict-safe-soft': '#eef4e2',
        'verdict-caution-soft': '#fdf3df',
        'verdict-danger-soft': '#fdf0f4',
        'info-blue': '#005aa0',
      },
      fontFamily: {
        sans: ['Source Sans 3', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: ['Zilla Slab', 'Georgia', 'serif'],
      },
      fontSize: {
        // Raised floor for the low-vision audience: labels ≥15px, body ≥17px.
        xs: ['0.875rem', { lineHeight: '1.4' }],
        sm: ['0.9375rem', { lineHeight: '1.45' }],
        base: ['1.0625rem', { lineHeight: '1.55' }],
        lg: ['1.125rem', { lineHeight: '1.4' }],
        xl: ['1.25rem', { lineHeight: '1.35' }],
        '2xl': ['1.5rem', { lineHeight: '1.3' }],
        '3xl': ['1.875rem', { lineHeight: '1.25' }],
        '4xl': ['2.25rem', { lineHeight: '1.2' }],
        '5xl': ['3rem', { lineHeight: '1.15' }],
      },
      borderRadius: {
        sm: '4px',
        md: '6px',
        lg: '12px',
        xl: '12px',
        '2xl': '16px',
        '3xl': '20px',
      },
    },
  },
  plugins: [],
};
