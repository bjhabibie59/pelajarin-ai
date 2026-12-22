import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  // Toggle tema manual menambahkan class "dark" di <html>.
  darkMode: 'class',
  theme: {
    extend: {},
  },
  plugins: [],
};

export default config;
