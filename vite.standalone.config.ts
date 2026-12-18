import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import fs from "node:fs";

/**
 * Separate build for the standalone storefront that ships inside the exported .zip.
 * Output goes to public/standalone so the main app can serve it and the ZIP exporter can read it.
 * Run with: bun run build:standalone
 */
export default defineConfig({
  root: path.resolve(__dirname, "standalone"),
  base: "./",
  plugins: [
    react(),
    {
      name: "standalone-manifest",
      apply: "build",
      closeBundle() {
        const out = path.resolve(__dirname, "public/standalone");
        const files: string[] = [];
        const walk = (dir: string) => {
          for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
            const p = path.join(dir, f.name);
            if (f.isDirectory()) walk(p);
            else files.push(path.relative(out, p).replace(/\\/g, "/"));
          }
        };
        walk(out);
        fs.writeFileSync(
          path.join(out, "manifest.json"),
          JSON.stringify({
            files: files.filter((f) => f !== "manifest.json"),
            builtAt: new Date().toISOString(),
          }),
        );
      },
    },
  ],
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  build: {
    outDir: path.resolve(__dirname, "public/standalone"),
    emptyOutDir: true,
    chunkSizeWarningLimit: 1500,
  },
});
