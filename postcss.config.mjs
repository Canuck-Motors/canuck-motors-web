import path from "node:path";

/** @type {import('postcss-load-config').Config} */
const config = {
  plugins: {
    tailwindcss: {},
    // Full path: the bundler does not look for "./" plugins next to this file
    [path.join(process.cwd(), "postcss-px-to-rem.cjs")]: {}, // fixed sizes grow with the screen too
    autoprefixer: {},
  },
};

export default config;
