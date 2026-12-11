import { defineConfig } from "tsup";

export default defineConfig({
  entry: {
    index: "src/index.ts",
    docx: "src/docx.ts",
    cli: "src/cli.ts",
  },
  format: ["esm", "cjs"],
  dts: {
    entry: {
      index: "src/index.ts",
      docx: "src/docx.ts",
    },
  },
  clean: true,
  sourcemap: true,
  splitting: false,
  treeshake: true,
  target: "es2022",
  outDir: "dist",
});
