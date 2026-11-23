/**
 * B Connect — blood donation coordination for India.
 * Author: mukikabi2003b · flashbytes.dev
 */
// Design tokens. Palette inspired by BookMyShow: neutral white/grey surfaces,
// one strong red. The coral accent (#F84464) is only 3.5:1 on white, so it is
// used for highlights, icons and active indicators; buttons and text links use
// the deeper brand reds, which meet WCAG AA (4.9:1 and 5.8:1 on white).
const brandRed = {
  50: '#FEF1F3',
  100: '#FDE2E6',
  200: '#FBC5CE',
  300: '#F99AAB',
  400: '#F84464', // coral accent
  500: '#EC2D45',
  600: '#DF1827', // brand / primary buttons
  700: '#C4242B', // pressed state, red text links
  800: '#A11A22',
  900: '#7F161C',
  950: '#45080C',
}

// Neutral greys (BookMyShow uses warm-neutral, not blue-tinted, greys).
const neutral = {
  50: '#F5F5F5', // page background / secondary nav
  100: '#EEEEEE',
  200: '#E5E5E5', // card borders
  300: '#D4D4D4',
  400: '#A5A5A5', // footer text
  500: '#737373',
  600: '#666666', // secondary text
  700: '#4D4D4D',
  800: '#3A3A3A',
  900: '#333333', // main text
  950: '#1F1F1F',
}

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      screens: {
        // Short windows: most Windows laptops (1366x768, or 1920x1080 at 125-150%
        // scaling) leave only 600-660px of page height in the browser.
        short: { raw: '(max-height: 760px)' },
        // Very short windows, e.g. 360x640 phones.
        tiny: { raw: '(max-height: 680px)' },
      },
      colors: {
        red: brandRed,
        rose: brandRed,
        slate: neutral,
        brand: { DEFAULT: '#DF1827', dark: '#C4242B', coral: '#F84464', soft: '#FEF1F3' },
        ink: { DEFAULT: '#333333', muted: '#666666' },
        strip: '#333545', // dark promo / emergency strip
        footer: { DEFAULT: '#333338', text: '#A5A5A5' },
        // Sign-in card: warm paper and a soft filled field.
        paper: '#FAF8F4',
        field: { DEFAULT: '#EEEBE5', focus: '#E7E3DC' },
      },
      borderRadius: {
        // Calmer, more professional corners than the previous pill-heavy look.
        '2xl': '0.75rem',
        '3xl': '1rem',
      },
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Noto Sans', 'Noto Sans Tamil', 'Nirmala UI', 'Latha', 'sans-serif'],
        tamil: ['"Noto Sans Tamil"', '"Nirmala UI"', 'Latha', '"Tamil Sangam MN"', 'sans-serif'],
        // Editorial headline serif (self-hosted, loaded only by the sign-in page).
        serif: ['"Source Serif 4 Variable"', 'Georgia', '"Times New Roman"', 'serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(0, 0, 0, 0.04), 0 1px 3px rgba(0, 0, 0, 0.06)',
        lift: '0 8px 24px -8px rgba(0, 0, 0, 0.15)',
      },
      maxWidth: {
        site: '1240px',
      },
    },
  },
  plugins: [],
}
