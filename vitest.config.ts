import { defineConfig } from "vitest/config";
import pkg from "./package.json";

export default defineConfig({
  test: {
    environment: "node",
    dir: ".",
    typecheck: {
      enabled: true,
      include: ["**/*.test-d.ts"],
    },
    benchmark: {
      include: ["**/*.bench.ts"],
    },
  },
  define: {
    __PACKAGE_VERSION__: JSON.stringify(pkg.version),
    __PACKAGE_NAME__: JSON.stringify(pkg.name),
  },
});
