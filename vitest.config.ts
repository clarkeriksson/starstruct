import { defineConfig } from "vitest/config";
import pkg from "./package.json";

export default defineConfig({
  test: {
    environment: "node",
    dir: "test",
    typecheck: {
      enabled: true,
      include: ["**/*.test-d.ts"],
    },
    benchmark: {
      include: ["benchmarks/**/*.bench.ts"],
    },
  },
  define: {
    __PACKAGE_VERSION__: JSON.stringify(pkg.version),
  },
});
