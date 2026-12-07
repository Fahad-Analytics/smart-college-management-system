/** Tailwind configuration - custom "Pine & Marigold" palette and fonts */
module.exports = {
  darkMode: 'class',
  content: ['./views/**/*.html', './public/js/**/*.js', './controllers/printController.js'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        display: ['Fraunces', 'Georgia', 'serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        pine: { 50: '#EEF8F6', 100: '#D3EEE8', 200: '#A8DDD2', 300: '#6FC4B4', 400: '#3AA593', 500: '#1E8A79', 600: '#146F62', 700: '#125A50', 800: '#114841', 900: '#0F3B36', 950: '#062320' },
        marigold: { 50: '#FFF8EB', 100: '#FEEDC7', 200: '#FDD98A', 300: '#FCC24D', 400: '#F9AE25', 500: '#F2900C', 600: '#D66C07', 700: '#B24B0A' },
        coral: { 50: '#FEF2F2', 100: '#FDE3E3', 400: '#F0707A', 500: '#E5484D', 600: '#C9363C' },
        paper: { DEFAULT: '#F6F4EF', 100: '#FBFAF7', 200: '#EFECE4', 300: '#E4DFD3' },
        night: { DEFAULT: '#0E1116', 800: '#151A21', 700: '#1C222B', 600: '#272E39', 500: '#3A4250' },
      },
      boxShadow: {
        soft: '0 1px 2px rgba(16,24,40,.04), 0 6px 24px -6px rgba(16,24,40,.08)',
        lift: '0 2px 4px rgba(16,24,40,.06), 0 18px 40px -12px rgba(16,24,40,.18)',
        glow: '0 0 0 1px rgba(242,144,12,.25), 0 10px 30px -10px rgba(242,144,12,.45)',
      },
      borderRadius: { xl2: '1.15rem' },
    },
  },
  plugins: [],
};
