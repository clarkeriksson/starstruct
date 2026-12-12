/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import dts from "vite-plugin-dts";
import pkg from "./package.json" with { type: "json" };

export default defineConfig({
  plugins: [
    dts({
      tsconfigPath: "./tsconfig.build.json",
      entryRoot: "src",
      outDirs: "dist",
    }),
  ],
  build: {
    lib: {
      entry: "src/index.ts",
      formats: ["es"],
    },
    outDir: "./dist/",
    rolldownOptions: {
      output: {
        comments: false,
        minify: {
          compress: true,
        },
      },
    },
  },
  define: {
    __PACKAGE_VERSION__: JSON.stringify(pkg.version),
    __PACKAGE_NAME__: JSON.stringify(pkg.name),
  },
});
