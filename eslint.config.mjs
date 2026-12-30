import base from "@chalte/config/eslint";

export default [
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/build/**",
      "**/coverage/**",
      "**/.expo/**",
      "**/.next/**",
      "apps/**",
      "firebase/**",
    ],
  },
  ...base,
];
