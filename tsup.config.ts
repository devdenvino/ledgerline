import { copyFileSync } from "node:fs";
import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/grid/index.ts"],
  format: ["esm"],
  target: "es2020",
  dts: true,
  clean: true,
  external: ["react", "react-dom"],
  onSuccess: async () => copyFileSync("src/grid/styles.css", "dist/styles.css"),
});
