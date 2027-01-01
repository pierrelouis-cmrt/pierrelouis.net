# pierrelouis.net

Personal site: static HTML, CSS, and vanilla JavaScript, with a small Node.js build and a Cloudflare Worker.

[Live site](https://pierrelouis.net)

![Homepage](./assets/readme-homepage.png)

## Stack

- **Pages:** one HTML document per route (`about/index.html`, …), shared `base.css` / `script.js` / `image-skeletons.js` / `footer.js`, page-level CSS and JS
- **Build:** Node.js ES modules, Eleventy + markdown-it (posts), KaTeX, Highlight.js
- **Images:** ImageMagick → WebP, with smaller copies for `srcset`; FFmpeg → MP4 for animated GIFs
- **Server:** Cloudflare Workers Static Assets and JavaScript proxies for weather and ListenBrainz

## Development

Use Node.js 24 as in CI. Image rebuilds require ImageMagick (`magick`).

```bash
npm ci
npm run dev      # build, serve on :8000 (PORT to override), watch, live reload
```

| Command | Purpose |
| --- | --- |
| `npm run build` | Full build into `dist/` |
| `npm run build:deploy` | Assemble `dist/` only, skipping source builds |
| `npm run build:worker` | Run tests, assemble committed files and verify `.worker-dist/` for Wrangler |
| `npm run build:posts` | Compile posts from `content/posts/` |
| `npm run build:lists` | Sync Obsidian lists and build the Lists page |
| `npm run preview` | Serve `dist/` on port 4173 |
| `npm test` | Run the test suite |
| `npm run qa:posts` | Browser-test every post at desktop and mobile sizes |

## Build

`scripts/build-site.mjs` runs, in order:

1. **Lists:** sync Obsidian `Portfolio/Lists`, compile sheets from `lists/sheets/`
2. **Projects:** `content/projects/` → resized WebP in `assets/projects/` + project listing
3. **Photos:** `content/photos/` → thumbnails (1040 and 720 px) in `assets/photos/`, full-size (2560 px) in `assets/photos-full/`
4. **Links:** build the Links carousel
5. **Posts:** import Obsidian posts into `content/posts/`, compile with Eleventy
6. **Shared components:** write header and footer into every page
7. **Assemble:** copy public files into `dist/` and hash CSS/JS

Image builds are cached by source signature. Unchanged images are skipped and stale outputs are pruned. Generated HTML and assets are committed.

## Cloudflare deployment

Push source changes to `main`. [GitHub Actions](.github/workflows/deploy.yml) checks out the deployable files without the original images in `content/`. It runs `npm run build:worker` with mandatory Chrome and FFmpeg tests. The build assembles the committed pages without accessing Obsidian, then validates the public files.

After all checks pass, the workflow replaces `dist` with a single commit containing `.worker-dist/`, the Worker, its runtime imports and Wrangler configuration. Do not edit `dist` directly. Cloudflare Workers Builds watches `dist` and runs `npx wrangler deploy` without rebuilding. Only `.worker-dist/` is served as static content.

Run `REQUIRE_MEDIA_TESTS=1 npm run build:worker` locally with Chrome and FFmpeg installed to reproduce the deployment checks. The build writes cache rules for versioned CSS and JS and media sizes to `.worker-dist/_headers`. The Worker uses these sizes to handle byte-range requests on the media routes in `wrangler.jsonc`.

Feature branches use `npm run build:worker` and `npx wrangler preview`. Cloudflare Access restricts the preview URLs to the owner.

`/api/weather` and the existing footer URL `/api/weather.php` serve Lyon weather from Open-Meteo. The Worker caches validated data for 15 minutes and can serve stale data for up to three hours during outages. The local server shares the upstream request and validation code.

`/api/listening` gives the Now page its most played track of the last 7 days, counted from the public ListenBrainz listens (imported from Last.fm). The Worker refreshes it hourly in the background and keeps the last good result for three days. The `LISTENBRAINZ_TOKEN` secret, set in the Cloudflare dashboard, authenticates its requests. Failures appear in the Worker logs.

## Editing content

| What | Where | Docs |
| --- | --- | --- |
| Header / footer | `scripts/shared-components.mjs` (generated copies get overwritten) | |
| Projects | `content/projects/`, page settings in `scripts/build-projects.mjs` | [README](./content/projects/README.md) |
| Photos | `content/photos/`, page settings in `scripts/build-photos.mjs` | [README](./content/photos/README.md) |
| Posts | Obsidian vault | [README](./content/posts/README.md) |
| Lists | Obsidian `Portfolio/Lists/` + `lists/sheets/` | [README](./lists/sheets/README.md) |

## License

Code is [MIT](./LICENSE). The design, writing, photography, and other personal or third-party media are not covered.
