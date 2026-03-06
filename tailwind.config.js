/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: '#7c3aed',
        accent: '#a78bfa',
        bg: '#0f001a',
        card: '#1a0033',
      },
    },
  },
  plugins: [],
}