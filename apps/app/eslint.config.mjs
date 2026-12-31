import { createRequire } from "node:module";
import expoConfig from "eslint-config-expo/flat.js";

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve("eslint-config-expo/package.json"));
const typescriptResolver = expoRequire.resolve("eslint-import-resolver-typescript");

function withoutTypescriptResolver(config) {
  const resolver = config.settings?.["import/resolver"];
  if (!resolver) {
    return config;
  }
  return {
    ...config,
    settings: {
      ...config.settings,
      "import/resolver": Object.fromEntries(
        Object.entries(resolver).filter(([name]) => name !== "typescript"),
      ),
    },
  };
}

export default [
  ...expoConfig.map(withoutTypescriptResolver),
  {
    ignores: ["dist/**", "node_modules/**", ".expo/**"],
  },
  {
    settings: {
      "import/resolver": {
        [typescriptResolver]: { project: "./tsconfig.json" },
      },
    },
  },
];
