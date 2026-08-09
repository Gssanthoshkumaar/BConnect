export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        primary: '#dc2626',
        danger: '#b91c1c',
        surface: '#ffffff',
        overlay: '#111827',
      },
      boxShadow: {
        glow: '0 40px 120px rgba(220, 38, 38, 0.12)',
      },
    },
  },
  plugins: [],
}
