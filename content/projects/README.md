# Projects content guide

Projects are authored as Markdown with YAML front matter. The folder containing
a project decides where it appears:

- `featured/<slug>/` creates a row on `/projects/` and a standalone case study
  at `/projects/<slug>/`.
- `playground/<slug>/` creates a card that opens a sheet on `/projects/`; its
  shareable URL is `/projects/?sheet=<slug>`.

## Structure

```text
content/projects/
├── featured/
│   └── my-case-study/
│       ├── index.md
│       ├── listing/             # Images used outside the project body
│       │   ├── 01.webp
│       │   └── 02.webp
│       └── media/               # Images embedded in index.md
│           └── hero.webp
└── playground/
    └── my-experiment/
        ├── index.md
        ├── listing/cover.webp
        └── media/presentation.webp
```

Use lowercase, hyphen-separated folder names such as `my-case-study`. Slugs and
titles must be unique across both collections.

`listing/` and `media/` are deliberately separate. Listing images power cards,
featured rows, related-project cards, and social previews. Body images must come
from `media/`. Copy an image into both folders if it serves both purposes.

## Page settings

The `PROJECTS_PAGE` object near the top of `scripts/build-projects.mjs` controls
the page title and description, social metadata, hidden headings, the “All
Work” label, intro copy, and Playground copy.

Project filters are generated automatically from the `tags` in every Featured
and Playground project. A project can appear under multiple filters, and the
filter list is sorted alphabetically. The first tag is also the project's
primary label in places that show one.

## Project template

Create `<collection>/<slug>/index.md`:

```md
---
title: My Project
order: 10
description: Web Design, Art Direction
tags: [Web Design, Interaction]
year: "2026"
summary: A concise introduction used by the case study and page metadata.
note: An optional supporting sentence shown below the case-study introduction.
listing:
  images:
    - file: listing/01.webp
      alt: Homepage of the My Project website.
      main: true
    - file: listing/02.webp
      mobileFile: listing/02-mobile.webp
      alt: Mobile detail from the My Project website.
      wide: true
---

![Project overview](media/hero.webp){wide}

Write the story in its final display order.

![First detail](media/detail-01.webp)
![Second detail](media/detail-02.webp)

## Approach

Explain the work with normal Markdown.
```

### Front matter

| Field | Required | Effect |
| --- | --- | --- |
| `title` | Yes | Display title; must be unique. |
| `order` | Yes | Numeric position within its collection; lower comes first and duplicates are rejected. Spaced values such as `10`, `20`, `30` make insertion easy. |
| `description` | Yes | Short label shown on the Projects listing/card. |
| `tags` | Yes | Non-empty list used to generate filters automatically. The first tag is the project's primary label. |
| `year` | Playground | Shown in the Playground sheet. Featured projects may omit it, in which case their case-study label falls back to the first tag. |
| `summary` | No | Case-study introduction and description metadata; falls back to `description`. |
| `note` | No | Second case-study introduction paragraph; has no visible effect in Playground. |
| `pairImages` | No | Defaults to `true`; set to `false` to keep every normal body image as a centered one-column image instead of pairing consecutive images. |
| `interactive` | Playground | Optional same-site iframe demo appended after the Markdown body. |
| `listing` | Yes | One or more images from this project's `listing/` folder. |

Do not add `collection`: the `featured/` or `playground/` parent already defines
it. Quote years to keep them clearly textual. The local YAML parser supports
nested objects, lists, inline lists, strings, numbers, and booleans.

## Listing images

Featured projects normally use a list:

```yaml
listing:
  images:
    - file: listing/01.webp
      alt: Clear description of the first image.
      main: true
    - file: listing/02.gif
      mobileFile: listing/02-mobile.webp
      alt: Animated website presentation.
      wide: true
      dark: true
      framed: true
    - file: listing/03.webm
      alt: Looping animation of the final identity system.
```

Playground projects normally use the shorter single-image form:

```yaml
listing:
  image: listing/cover.png
  alt: Identity artwork for My Experiment.
```

| Option | Default | Effect |
| --- | --- | --- |
| `file` / `image` | — | Required path inside `listing/`; GIF, JPEG, PNG, WebP, and WebM are accepted for Featured projects. Playground listings accept still images and GIFs. |
| `mobileFile` | — | Optional mobile crop for a Featured listing image. At widths up to 760px it replaces `file`; without it, the main image keeps using the automatic 4:5 crop. |
| `alt` | — | Required accessible description. Describe the image, not its filename. |
| `main` | First image | Selects the social, related-project, or Playground-card preview. At most one may be `true`; image-only previews fall back to the first still when this is a WebM. |
| `wide` | `false` | Makes a featured-listing image span both columns. |
| `dark` | `false` | Gives a featured-listing image the dark media treatment. |
| `framed` | `false` | Adds the inset framed treatment to a featured-listing image. |

`wide`, `dark`, and `framed` are presentation controls for featured listings.
A WebM listing is copied through unchanged and displayed muted, inline, and
looping. It is press to play: the first frame shows until a visitor clicks it. Keep at least one still image in every Featured
project for social metadata and related-project previews.
A Playground card displays only its selected `main` image even if the long
`images` form is used.

## Body Markdown

Write blocks in their final visual order. Standard GitHub-flavored Markdown is
accepted for paragraphs, emphasis, links, lists, quotes, and code:

```md
## Responsibilities

The interface is **quiet by design** and follows the
[brand system](https://example.com).

- Art direction
- Interaction design

> One short project principle.
```

Plain text occupies columns two and three on desktop. A heading starts a titled
text block: the heading uses column one while the content following it starts on
the same row. Both stack in reading order on mobile. An image ends the current
text block; another heading starts a new one.

Markdown links automatically use the shared styles from `base.css`: relative,
root-relative, and hash links receive `internal-link`; protocol and `//` links
receive `external-link`.

### Image layouts

Every Markdown image must:

1. be alone on its line;
2. use non-empty alt text;
3. point to a file inside that project's `media/` folder.

| Syntax | Layout |
| --- | --- |
| `![Detail](media/detail.webp)` | Consecutive normal images pair into two columns by default and keep their aspect ratios; the last image in an odd run is centered at one-column width with the normal 4:5 crop. |
| `![Overview](media/overview.webp){wide}` | Full-width 16:9 crop. |
| `![Artwork](media/artwork.webp){contained}` | Full-width gray presentation area with the complete image centered and uncropped. |
| `![Slide](media/slide.webp){carousel}` | Uncropped slide in an edge-running project carousel. |
| `![Slide](media/slide.webp){carousel-contained}` | Uncropped slide inset inside a gray presentation field in a project carousel. |
| `![Detail](media/detail.webp){natural}` | Keeps an individual image's aspect ratio while remaining eligible for automatic pairing. |
| `![Detail](media/detail.webp){stacked}` | Full-width natural-aspect-ratio image that opts out of automatic pairing. |

Automatic pairing is enabled unless a project sets `pairImages: false` in its
front matter. When pairing is disabled, each normal image uses the same
centered one-column treatment as the last image in an odd run. Paired images
keep their aspect ratios automatically. Use `{natural}` for an individual image
that should keep its aspect ratio, or use `{stacked}` when only one image should
opt out of pairing.

A carousel works in Featured and Playground projects and needs at least two
consecutive images, all marked `{carousel}` or `{carousel-contained}`:

```md
![First experiment](media/01.webp){carousel}
![Second experiment](media/02.webp){carousel}
![Third experiment](media/03.webp){carousel}
```

Text or a differently modified image ends the carousel group; blank lines
between carousel images do not. Use `{carousel-contained}` for white or visually
edge-less slides that need separation from the sheet. Carousel captions are not
visible, but alt text remains available to assistive technology. On mobile,
normal pairs become a single column; contained and isolated images remain
size-limited, while `{stacked}` images remain full-width and natural.

### Interactive demos

Playground projects can append a same-site interactive app after their Markdown
body:

```yaml
interactive:
  src: /path/to/demo.html
  title: Accessible title for the embedded demo
```

`src` must begin with `/` and resolve to an existing public file in the site.
The iframe automatically expands to its same-site document height so the page
or sheet remains the only vertical scroller. Links or other supporting controls
should be authored explicitly in Markdown.

## Build, validation, and generated files

```bash
npm run build:projects   # Rebuild only Projects
npm run dev              # Build, serve, watch, and live reload
npm run build            # Build the complete production site
npm run preview          # Serve the existing production build
```

The build validates required metadata, tags, unique
slugs/titles/orders, paths, file types, file existence, alt text, image
placement, modifiers, and carousel rules. Unreferenced project images produce a
warning without failing the build.

Referenced images are optimized to WebP in `assets/projects/`, with 720 and
1200 px copies (`name-720.webp`) for smaller screens. Body GIFs become looping
MP4 videos (this needs FFmpeg); GIFs in listings and carousels become animated
WebP. Featured-listing WebM files are copied through. The build
also regenerates `projects/index.html`, standalone
featured case studies, and their related-project links. Treat those as outputs:
make content changes here, then rebuild.
