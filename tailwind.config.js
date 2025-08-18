/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: { primary: { DEFAULT: '#5562FF', dark: '#3d49b0' } },
    },
  },
  plugins: [],
};
