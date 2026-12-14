/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/app/**/*.{ts,tsx}', './src/components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // "Celluloid" design system: a quiet case-lining ground, and the color lives
      // in the celluloid. Celluloid colors are fills only, never text.
      fontFamily: {
        gtr: ['"Lexend Variable"', 'system-ui', 'sans-serif'],
        display: ['"Gabarito Variable"', '"Lexend Variable"', 'system-ui', 'sans-serif'],
      },
      colors: {
        gtr: {
          // The case
          lining: '#EEEAF3', // ground
          card: '#FFFFFF', // raised surfaces, lane, lists
          ink: '#1E1B2E', // text, primary button, pick outlines
          text: '#3C3852', // secondary text
          muted: '#615D77', // labels, hints, miss marks (5.3:1 on lining)
          faint: '#8E89A3', // placeholders and disabled only
          rule: '#DAD5E3', // dividers, tracks
          rule2: '#C9C2D6', // stronger dividers, empty bars
          wire: '#B7B1C6', // strings and fret wire
          soft: '#F4F1F8', // quiet fill on cards
          tint: '#FCEFD9', // the current row or step, an amber wash
          // The celluloid
          tortoise: '#8B4A1C', // earned picks
          amber: '#E0942F', // XP fill, current, early or late
          cherry: '#D7263D', // streak, rewards
          mint: '#33BFA0', // hit, in tune, clean bar
          'mint-soft': '#8FD9C6', // no-guitar steps
          pearloid: '#F6F1EA', // style check, open picks
          // Text-safe red for a wrong answer (6.4:1 on card)
          mistake: '#B3152B',
          // Legacy aliases from "Chart". The tuner (PR #14) still uses them; remove
          // after the tuner is restyled.
          paper: '#EEEAF3',
          cobalt: '#1E1B2E',
          'cobalt-hover': '#3C3852',
        },
      },
      borderRadius: {
        tile: '20px',
        btn: '16px',
      },
      transitionTimingFunction: {
        flick: 'cubic-bezier(.2, 1.6, .4, 1)',
        settle: 'cubic-bezier(.2, .8, .2, 1)',
      },
    },
  },
  plugins: [],
};
