import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const { outputFiles } = await build({
  entryPoints: ["src/app.ts"],
  bundle: true,
  write: false,
  target: "es2022",
  minify: true,
  legalComments: "none",
  charset: "utf8",
});
const html = await readFile("src/index.html", "utf8");
let fonts = "";
let licenses = "";
for (const family of ["manrope", "fraunces"]) {
  const dir = "node_modules/@fontsource-variable/" + family;
  const file = await readFile(`${dir}/files/${family}-latin-wght-normal.woff2`);
  fonts += `@font-face{font-family:${family};font-style:normal;font-weight:200 800;src:url(data:font/woff2;base64,${file.toString("base64")}) format('woff2');}`;
  licenses += "\n" + (await readFile(dir + "/LICENSE", "utf8"));
}
const css = fonts + (await readFile("src/style.css", "utf8"));

const code = outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const page = html
  .replace("<!-- FONT LICENSES -->", () => "<!--" + licenses + "-->")
  .replace("/* STYLE */", () => css)
  .replace("/* SCRIPT */", () => code);
await mkdir("dist", { recursive: true });
await writeFile("dist/index.html", page);
if (process.argv.includes("--snapshot")) {
  await mkdir("docs", { recursive: true });
  await writeFile("docs/index.html", page);
}
console.log(
  "Built dist/index.html (" +
    Math.round(Buffer.byteLength(page) / 1024) +
    " KiB)",
);
