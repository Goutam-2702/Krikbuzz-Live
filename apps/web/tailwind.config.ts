import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './hooks/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        pitch: {
          bg: '#F5F5EF',
          surface: '#FFFFFF',
          muted: '#EEF1EB',
          green: '#176B45',
          forest: '#17241D',
          text: '#202820',
          secondary: '#66736A',
          border: '#E2E6DF',
          live: '#E5484D',
          amber: '#E5A33B',
        },
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', '-apple-system', 'sans-serif'],
      },
      borderRadius: {
        card: '10px',
        panel: '12px',
      },
      boxShadow: {
        subtle: '0 1px 2px 0 rgba(23, 36, 29, 0.05)',
        card: '0 2px 8px -2px rgba(23, 36, 29, 0.06)',
      },
    },
  },
  plugins: [],
};

export default config;
