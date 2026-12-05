/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // TCS Vigie palette — extracted from qrcatch (see DESIGN.md).
        // `brand` and `slate` scales are mapped onto TCS Blue and crisp Swiss
        // neutral grays so existing utility classes render on-palette.
        brand: {
          50: '#eef5fc',
          100: '#dbeafa',
          200: '#b3d1f0',
          300: '#80b5e8',
          400: '#4d94db',
          500: '#1a6ec4',
          600: '#004d99',
          700: '#004d99', // tcs-blue — primary brand chrome & borders
          800: '#003a73', // tcs-blue-deep — hover/active
          900: '#002c59',
          950: '#004d99',
        },
        slate: {
          50: '#f2f2f2', // surface-muted
          100: '#e8e8e8',
          200: '#d6d6d6', // border
          300: '#c2c2c2',
          400: '#8c8c8c',
          500: '#595959',
          600: '#4a4a4a',
          700: '#333333',
          800: '#242424',
          900: '#1a1a1a', // ink
          950: '#111111',
        },
        'tcs-blue': '#004d99',
        'tcs-blue-deep': '#003a73',
        'tcs-yellow': '#ffeb00',
        'tcs-yellow-hover': '#f2df00',
        'tcs-red': '#e40000',
        'tcs-red-deep': '#b80000',
        surface: '#ffffff',
        'surface-muted': '#f2f2f2',
        border: '#d6d6d6',
        paper: '#f2f2f2',
        cream: '#e8e8e8',
        sand: '#e2e2e2',
        taupe: '#c2c2c2',
        'taupe-light': '#d6d6d6',
        ink: '#1a1a1a',
        pine: '#004d99',
        'signal-yellow': '#ffeb00',
        verdict: {
          safe: '#004d99',
          caution: '#ffeb00',
          'caution-deep': '#7a5d00',
          danger: '#e40000',
          'danger-deep': '#b80000',
        },
        'verdict-safe-soft': '#eef5fc',
        'verdict-caution-soft': '#fff8cc',
        'verdict-danger-soft': '#fdecec',
        'info-blue': '#004d99',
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
