import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const source = (name) =>
  readFile(new URL("src/" + name, import.meta.url), "utf8");
const result = await build({
  entryPoints: [fileURLToPath(new URL("src/main.js", import.meta.url))],
  bundle: true,
  format: "iife",
  minify: true,
  loader: { ".jpg": "dataurl", ".webp": "dataurl", ".glb": "dataurl" },
  legalComments: "inline",
  write: false,
});
const css = (await Promise.all(["style.css", "summer.css", "summer-editor.css", "game-shell.css", "scene-templates.css", "scene-interaction.css", "part-editor.css", "asset-studio-tools.css", "pose-editor.css", "asset-editor.css", "mobile.css"].map(source))).join(
  "\n",
);
const html = (await source("template.html"))
  .replace("/*STYLES*/", () => css)
  .replace("/*BUNDLE*/", () =>
    result.outputFiles[0].text.replace(/<\/script/gi, "<\\/script"),
  );
await mkdir(new URL("dist/", import.meta.url), { recursive: true });
await writeFile(new URL("dist/index.html", import.meta.url), html);
