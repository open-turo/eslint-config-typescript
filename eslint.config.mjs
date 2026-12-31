import openTuroTypescriptConfig from "./index.mjs";

export default [
  ...openTuroTypescriptConfig({ typescript: true }),
  // oxfmt formats this repo (`npm run format`), so ESLint no longer runs Prettier on it.
  { rules: { "prettier/prettier": "off" } },
];
