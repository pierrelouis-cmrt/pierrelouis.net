import {
  cp,
  mkdir,
  readdir,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildPhotos } from "./build-photos.mjs";
import { buildProjects } from "./build-projects.mjs";
import { buildLinks } from "./build-links.mjs";
import { hashStaticAssets } from "./hash-static-assets.mjs";
import { syncSharedComponents } from "./shared-components.mjs";
import { syncAndBuildLists } from "./vault-lists.mjs";
import { syncAndBuildPosts } from "./vault-posts.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const WORKER = process.argv.includes("--worker");
const ASSEMBLE_ONLY = process.argv.includes("--assemble-only");
const DIST_DIR = path.join(ROOT, WORKER ? ".worker-dist" : "dist");
const SITE_URL = "https://pierrelouis.net";
const TEMP_DIST_DIR = path.join(ROOT, `.dist-tmp-${process.pid}`);
const PUBLIC_DIRECTORIES = ["api", "assets", "favicon"];
const NON_PAGE_DIRECTORIES = new Set([
  "content",
  "dist",
  "node_modules",
  "output",
  "scripts",
  "src",
]);
const PUBLIC_ROOT_FILES = [
  ".htaccess",
  "404.html",
  "base.css",
  "footer.js",
  "home.css",
  "index.html",
  "robots.txt",
  "script.js",
];

const isBuildCache = (source) => path.basename(source) === ".build-cache.json";

const isAuthoringSource = (source) => {
  const relativePath = path.relative(ROOT, source).split(path.sep).join("/");

  return (
    relativePath === "lists/sheets" ||
    relativePath.startsWith("lists/sheets/")
  );
};

const getPageDirectories = async () => {
  const entries = await readdir(ROOT, { withFileTypes: true });
  const pageDirectories = [];

  for (const entry of entries) {
    if (
      !entry.isDirectory() ||
      entry.name.startsWith(".") ||
      PUBLIC_DIRECTORIES.includes(entry.name) ||
      NON_PAGE_DIRECTORIES.has(entry.name)
    ) {
      continue;
    }

    try {
      const index = await stat(path.join(ROOT, entry.name, "index.html"));

      if (index.isFile()) {
        pageDirectories.push(entry.name);
      }
    } catch (error) {
      if (error.code !== "ENOENT") {
        throw error;
      }
    }
  }

  return pageDirectories.sort();
};

const copyPublicPath = async (relativePath) => {
  await cp(
    path.join(ROOT, relativePath),
    path.join(TEMP_DIST_DIR, relativePath),
    {
      filter: (source) =>
        !isBuildCache(source) && !isAuthoringSource(source) &&
        !(WORKER && (/\.php$/i.test(source) || path.basename(source) === ".htaccess")) &&
        source !== path.join(ROOT, "now", "now.js"),
      recursive: true,
    },
  );
};

// Every directory with an index.html in the assembled site is a page; list them
// all in sitemap.xml, except the non-page folders (API proxies, assets, icons).
const findPageUrls = async (directory, relativeDirectory = "") => {
  const entries = await readdir(directory, { withFileTypes: true });
  const urls = [];

  for (const entry of entries) {
    if (entry.isFile() && entry.name === "index.html") {
      urls.push(`${SITE_URL}/${relativeDirectory}`);
    } else if (
      entry.isDirectory() &&
      !entry.name.startsWith(".") &&
      !(relativeDirectory === "" && PUBLIC_DIRECTORIES.includes(entry.name))
    ) {
      urls.push(
        ...(await findPageUrls(
          path.join(directory, entry.name),
          `${relativeDirectory}${entry.name}/`,
        )),
      );
    }
  }

  return urls;
};

const writeSitemap = async (directory) => {
  const urls = (await findPageUrls(directory)).sort();
  const body = urls.map((url) => `  <url><loc>${url}</loc></url>`).join("\n");

  await writeFile(
    path.join(directory, "sitemap.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
      `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
      `${body}\n</urlset>\n`,
  );

  return urls.length;
};

const assembleDist = async () => {
  const publicPaths = [
    ...PUBLIC_ROOT_FILES,
    ...PUBLIC_DIRECTORIES,
    ...(await getPageDirectories()),
  ].filter((entry) => !WORKER || !["api", ".htaccess"].includes(entry));

  await rm(TEMP_DIST_DIR, { force: true, recursive: true });
  await mkdir(TEMP_DIST_DIR, { recursive: true });

  try {
    await Promise.all(publicPaths.map(copyPublicPath));
    await writeSitemap(TEMP_DIST_DIR);
    await rm(DIST_DIR, { force: true, recursive: true });
    await rename(TEMP_DIST_DIR, DIST_DIR);
  } finally {
    await rm(TEMP_DIST_DIR, { force: true, recursive: true });
  }

  return publicPaths.length;
};

if (!ASSEMBLE_ONLY) {
  const lists = await syncAndBuildLists();
  const projects = await buildProjects();
  const photos = await buildPhotos();
  const links = await buildLinks();
  const posts = await syncAndBuildPosts();
  const sharedComponents = await syncSharedComponents();

  console.log(
    `Built Lists page: ${lists.sheets} sheet(s), ${lists.sources} Markdown source(s)${
      lists.changed ? "" : " (unchanged)"
    }.`,
  );
  if (lists.source) {
    console.log(`Synced ${lists.synced} list source(s) from ${lists.source}.`);
  }
  console.log(
    `Built projects page: ${projects.featured} featured, ` +
      `${projects.playground} playground (${projects.total} total), ` +
      `${projects.assets.generated} generated, ${projects.assets.skipped} cached, ` +
      `${projects.assets.removed} stale asset(s) removed, ` +
      `${projects.caseStudies.total} project page(s).`,
  );
  console.log(
    `Built photos page: ${photos.collections} collection(s), ${photos.photos} photo(s), ` +
      `${photos.assets.generated} generated asset(s), ` +
      `${photos.assets.skipped} cached asset(s), ` +
      `${photos.assets.removed} stale item(s) removed.`,
  );
  console.log(
    `Built Links carousel: ${links.projects} project, ` +
      `${links.photos} favorite photo image(s) (${links.total} total).`,
  );
  console.log(
    `Built posts: ${posts.posts} page(s), ${posts.removed} stale page(s) removed, ` +
      `${posts.warnings.length} warning(s).`,
  );
  if (posts.source) {
    console.log(`Synced ${posts.synced} post(s) from ${posts.source}.`);
  }
  console.log(
    `Synced shared components: ${sharedComponents.length} file(s) updated.`,
  );
}

const copiedPaths = await assembleDist();
const hashedAssets = await hashStaticAssets(DIST_DIR);

if (WORKER) {
  const rules = ["/*", "  X-Robots-Tag: notranslate", "  X-Content-Type-Options: nosniff"];
  for (const asset of hashedAssets.values()) {
    rules.push(`/${asset}`, "  Cache-Control: public, max-age=31536000, immutable");
  }
  // The ASSETS binding can omit Content-Length until after the Worker runs.
  for (const file of await readdir(DIST_DIR, { recursive: true })) {
    if (!/\.(mp3|mp4|webm|m4a|ogg|wav)$/i.test(file)) continue;
    const { size } = await stat(path.join(DIST_DIR, file));
    rules.push(`/${file.split(path.sep).join("/")}`, `  X-Media-Size: ${size}`);
  }
  await writeFile(path.join(DIST_DIR, "_headers"), rules.join("\n") + "\n");
}

console.log(`Built ${path.basename(DIST_DIR)}/: ${copiedPaths} public path(s) copied.`);
console.log(`Hashed production assets: ${hashedAssets.size} CSS/JS file(s).`);
