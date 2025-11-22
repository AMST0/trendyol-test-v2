/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        bg: '#0b101b',
        card: '#121826',
        text: '#e5e7eb',
        accent: '#22c55e'
      }
    },
  },
  darkMode: 'class',
  plugins: [],
}
