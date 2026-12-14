/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/app/**/*.{ts,tsx}', './src/components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // "Chart" design system.
      fontFamily: {
        gtr: ['"Schibsted Grotesk Variable"', 'system-ui', 'sans-serif'],
      },
      colors: {
        gtr: {
          paper: '#FFFFFF',
          ink: '#16181D',
          text: '#3D414A',
          muted: '#5B606B',
          faint: '#9AA0AB',
          rule: '#E3E5EA',
          rule2: '#D5D8DF',
          wire: '#C9CCD3',
          soft: '#F1F2F5',
          cobalt: '#2C46F0',
          'cobalt-hover': '#1A2FC4',
          mistake: '#C2410C',
        },
      },
    },
  },
  plugins: [],
};
