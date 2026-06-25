/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "Noto Sans Thai", "system-ui", "sans-serif"],
        display: ["Fraunces", "Noto Serif Thai", "serif"]
      },
      boxShadow: {
        booth: "0 20px 50px rgba(31, 41, 55, 0.14)"
      }
    }
  },
  plugins: []
};
