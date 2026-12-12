import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../.worker-dist/", import.meta.url));
const maxBytes = 25 * 1024 * 1024;

for (const name of ["index.html", "_headers", "robots.txt"]) {
  const file = await stat(path.join(root, name));
  if (!file.isFile() || !file.size) throw new Error(`Invalid Worker asset: ${name}`);
}

for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
  const file = path.join(entry.parentPath, entry.name);
  const relative = path.relative(root, file);
  if (relative === "api" || /\.php$/i.test(entry.name) || entry.name === ".htaccess") {
    throw new Error(`Unexpected server file in Worker assets: ${relative}`);
  }
  if (entry.isFile() && (await stat(file)).size > maxBytes) {
    throw new Error(`Worker asset exceeds 25 MiB: ${relative}`);
  }
}

const sitemap = await readFile(path.join(root, "sitemap.xml"), "utf8");
if (!sitemap.includes("<loc>https://pierrelouis.net/</loc>")) {
  throw new Error("Missing homepage in sitemap");
}
const now = await readFile(path.join(root, "now/index.html"), "utf8");
if (now.includes("data-listening-widget")) {
  throw new Error("The paused listening widget is still present");
}
