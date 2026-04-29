import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: "#9D4DFF",
          50: "#F6EEFF",
          100: "#EEDCFF",
          200: "#DDBAFF",
          300: "#CC97FF",
          400: "#BB75FF",
          500: "#9D4DFF",
          600: "#7A2CFA",
          700: "#5E1FD1",
          800: "#4315A8",
          900: "#2C0E75",
        },
        accent: {
          DEFAULT: "#C85CFF",
          50: "#FBEFFF",
          100: "#F7DFFF",
          200: "#EFBFFF",
          300: "#E69FFF",
          400: "#DD80FF",
          500: "#C85CFF",
          600: "#B238F9",
          700: "#8C22CC",
          800: "#661A99",
          900: "#401066",
        },
        success: "#4ADE80",
        warning: "#C85CFF",
        danger: "#EF4444",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
export default config;
