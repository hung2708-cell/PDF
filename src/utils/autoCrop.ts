import type { NormalizedCropBox, RotationAngle } from '../types';

/**
 * Draws a source image/canvas onto a new canvas with the specified clockwise rotation (0, 90, 180, 270).
 */
export function rotateCanvasOrImage(
  source: HTMLImageElement | HTMLCanvasElement,
  rotation: RotationAngle
): HTMLCanvasElement {
  const srcW = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const srcH = source instanceof HTMLImageElement ? source.naturalHeight : source.height;

  const swap = rotation === 90 || rotation === 270;
  const outW = swap ? srcH : srcW;
  const outH = swap ? srcW : srcH;

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, outW);
  canvas.height = Math.max(1, outH);

  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.drawImage(source, -srcW / 2, -srcH / 2, srcW, srcH);
  ctx.restore();

  return canvas;
}

/**
 * Detects the bounding box of actual document content on a canvas,
 * stripping both white/near-white margins AND dark/black scanner borders.
 *
 * Returns a NormalizedCropBox (0..1) relative to the canvas dimensions.
 */
export function detectContentCropBox(
  canvas: HTMLCanvasElement,
  paddingMm: number
): NormalizedCropBox {
  const width = canvas.width;
  const height = canvas.height;

  if (width < 10 || height < 10) {
    return { x: 0, y: 0, width: 1, height: 1 };
  }

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { x: 0, y: 0, width: 1, height: 1 };
  }

  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  // Step 1: Identify outer dark scan borders (rows/cols near edges that are mostly very dark)
  const isRowDarkBorder = (y: number): boolean => {
    let darkCount = 0;
    const rowOffset = y * width * 4;
    for (let x = 0; x < width; x++) {
      const i = rowOffset + x * 4;
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      if (lum < 48) darkCount++;
    }
    return darkCount / width > 0.88;
  };

  const isColDarkBorder = (x: number, yStart: number, yEnd: number): boolean => {
    let darkCount = 0;
    const span = Math.max(1, yEnd - yStart);
    for (let y = yStart; y < yEnd; y++) {
      const i = (y * width + x) * 4;
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      if (lum < 48) darkCount++;
    }
    return darkCount / span > 0.88;
  };

  const maxBorderY = Math.floor(height * 0.2);
  const maxBorderX = Math.floor(width * 0.2);

  let topLimit = 0;
  while (topLimit < maxBorderY && isRowDarkBorder(topLimit)) topLimit++;

  let bottomLimit = height - 1;
  while (bottomLimit > height - 1 - maxBorderY && isRowDarkBorder(bottomLimit)) bottomLimit--;

  let leftLimit = 0;
  while (leftLimit < maxBorderX && isColDarkBorder(leftLimit, topLimit, bottomLimit + 1)) {
    leftLimit++;
  }

  let rightLimit = width - 1;
  while (
    rightLimit > width - 1 - maxBorderX &&
    isColDarkBorder(rightLimit, topLimit, bottomLimit + 1)
  ) {
    rightLimit--;
  }

  // Step 2: Scan inward within [leftLimit..rightLimit, topLimit..bottomLimit] for non-white content.
  // A pixel is considered "content" if luminance < 240 or color saturation is noticeable.
  // Require a tiny minimum count of content pixels per row/col so 1px dust specks don't block cropping.
  const isContentPixel = (idx: number): boolean => {
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const a = data[idx + 3];
    if (a < 20) return false;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    return lum < 238;
  };

  const minPixelsRow = Math.max(2, Math.floor((rightLimit - leftLimit) * 0.003));
  const minPixelsCol = Math.max(2, Math.floor((bottomLimit - topLimit) * 0.003));

  let minY = topLimit;
  for (let y = topLimit; y <= bottomLimit; y++) {
    let count = 0;
    const rowOffset = y * width * 4;
    for (let x = leftLimit; x <= rightLimit; x++) {
      if (isContentPixel(rowOffset + x * 4)) {
        count++;
        if (count >= minPixelsRow) break;
      }
    }
    if (count >= minPixelsRow) {
      minY = y;
      break;
    }
  }

  let maxY = bottomLimit;
  for (let y = bottomLimit; y >= minY; y--) {
    let count = 0;
    const rowOffset = y * width * 4;
    for (let x = leftLimit; x <= rightLimit; x++) {
      if (isContentPixel(rowOffset + x * 4)) {
        count++;
        if (count >= minPixelsRow) break;
      }
    }
    if (count >= minPixelsRow) {
      maxY = y;
      break;
    }
  }

  let minX = leftLimit;
  for (let x = leftLimit; x <= rightLimit; x++) {
    let count = 0;
    for (let y = minY; y <= maxY; y++) {
      if (isContentPixel((y * width + x) * 4)) {
        count++;
        if (count >= minPixelsCol) break;
      }
    }
    if (count >= minPixelsCol) {
      minX = x;
      break;
    }
  }

  let maxX = rightLimit;
  for (let x = rightLimit; x >= minX; x--) {
    let count = 0;
    for (let y = minY; y <= maxY; y++) {
      if (isContentPixel((y * width + x) * 4)) {
        count++;
        if (count >= minPixelsCol) break;
      }
    }
    if (count >= minPixelsCol) {
      maxX = x;
      break;
    }
  }

  // Fallback if page is completely blank
  if (maxX <= minX + 4 || maxY <= minY + 4) {
    return { x: 0, y: 0, width: 1, height: 1 };
  }

  // Step 3: Apply safety margin in mm (assuming ~210mm width for portrait or ~297mm for landscape)
  const assumedWidthMm = width > height ? 297 : 210;
  const pxPerMm = width / assumedWidthMm;
  const padPx = Math.round(paddingMm * pxPerMm);

  const finalMinX = Math.max(leftLimit, minX - padPx);
  const finalMinY = Math.max(topLimit, minY - padPx);
  const finalMaxX = Math.min(rightLimit, maxX + padPx);
  const finalMaxY = Math.min(bottomLimit, maxY + padPx);

  return {
    x: finalMinX / width,
    y: finalMinY / height,
    width: Math.max(0.05, (finalMaxX - finalMinX + 1) / width),
    height: Math.max(0.05, (finalMaxY - finalMinY + 1) / height),
  };
}

/**
 * Crops a canvas using a NormalizedCropBox.
 */
export function cropCanvasByNormalizedBox(
  source: HTMLCanvasElement,
  box: NormalizedCropBox
): HTMLCanvasElement {
  const sx = Math.max(0, Math.floor(box.x * source.width));
  const sy = Math.max(0, Math.floor(box.y * source.height));
  const sw = Math.max(1, Math.min(source.width - sx, Math.round(box.width * source.width)));
  const sh = Math.max(1, Math.min(source.height - sy, Math.round(box.height * source.height)));

  const out = document.createElement('canvas');
  out.width = sw;
  out.height = sh;
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, sw, sh);
    ctx.drawImage(source, sx, sy, sw, sh, 0, 0, sw, sh);
  }
  return out;
}
