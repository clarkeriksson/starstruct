import { defineConfig } from "vitest/config";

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
});
