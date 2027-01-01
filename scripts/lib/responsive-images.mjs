import { access } from "node:fs/promises";
import path from "node:path";
import { getImageDimensions } from "./image-dimensions.mjs";

// Smaller copies generated beside each full-size image. The full-size file is
// always the last candidate, so dense screens never get less than before.
// 720px covers 2x laptop grids; 1200px covers the widest 3x phones, which would
// otherwise skip up to the full-size file.
export const RESPONSIVE_STEPS = [720, 1200];

// A copy close to the full size costs storage without saving a download.
const MAX_STEP_RATIO = 0.85;

export const getResponsiveSteps = (fullSize) =>
  RESPONSIVE_STEPS.filter((step) => step <= fullSize * MAX_STEP_RATIO);

export const getResponsiveFilename = (filename, step) => {
  const extension = path.extname(filename);
  return `${filename.slice(0, -extension.length)}-${step}${extension}`;
};

// Spaces separate srcset fields, so they have to be encoded.
const toSrcsetUrl = (url) => encodeURI(url).replaceAll(",", "%2C");

// List the generated copies of an image, with their real pixel widths.
// Returns "" when the full-size file is the only one.
export const readSrcset = async (filePath, url) => {
  const candidates = [];

  for (const step of RESPONSIVE_STEPS) {
    const stepPath = getResponsiveFilename(filePath, step);

    try {
      await access(stepPath);
    } catch {
      continue;
    }

    const { width } = await getImageDimensions(stepPath);
    candidates.push(`${toSrcsetUrl(getResponsiveFilename(url, step))} ${width}w`);
  }

  if (candidates.length === 0) {
    return "";
  }

  const { width } = await getImageDimensions(filePath);
  return [...candidates, `${toSrcsetUrl(url)} ${width}w`].join(", ");
};
