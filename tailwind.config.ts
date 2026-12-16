import type { Config } from 'tailwindcss';
const config: Config = {
  content: ['./app/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: { paper: '#FAF9F6', ink: '#18181B', sand: '#B45309', muted: '#77736D' },
      fontFamily: { sans: ['Arial', 'Helvetica Neue', 'sans-serif'] },
    },
  },
  plugins: [],
};
export default config;
