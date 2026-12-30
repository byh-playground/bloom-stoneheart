import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { singleHtmlScript } from "./single-html.mjs";
import { readFile, writeFile, readdir, mkdir } from "node:fs/promises";
process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const js = async (path) =>
  (
    await build({
      entryPoints: [path],
      bundle: true,
      format: "esm",
      target: "es2022",
      minify: true,
      write: false,
    })
  ).outputFiles[0].text;
const assets = {};
for (const file of await readdir("assets"))
  if (file.endsWith(".png") && !["jade-bg.png", "prop-support.png", "prop-cart.png", "prop-lantern.png"].includes(file))
    assets[file.slice(0, -4)] = "data:image/png;base64," + (await readFile("assets/" + file)).toString("base64");
for (const file of await readdir("assets/baked"))
  if (file.endsWith(".webp"))
    assets[file.slice(0, -5)] = "data:image/webp;base64," + (await readFile("assets/baked/" + file)).toString("base64");
if (Object.keys(assets).filter((s) => s.startsWith("land")).length !== 40)
  throw Error("Bake required: 40 authoritative terrain tiles for full world");
let [main, world, host, html] = await Promise.all([
  js("src/main.js"),
  js("src/runtime.js"),
  js("src/gamekit/simulation-host-worker.js"),
  readFile("index.html", "utf8"),
]);
const script = "globalThis.STONE_WATER_GALLERY=true;globalThis.STONE_WATER_REEF=true;" + singleHtmlScript(assets, world, host, main);
await mkdir("release", { recursive: true });
await writeFile(
  "release/stoneheart-v183-snake-recovery-integrated.html",
  html.replace("/* GAME */", () => script),
);
await writeFile(
  "release/stoneheart-v183-snake-recovery-integrated-formlab.html",
  html.replace("/* GAME */", () => "globalThis.STONE_FORM_LAB=true;" + script),
);
console.log("v0.183 physical snake reformation and verified optimizations HTML ready");
