// Cuts the person out of a photo, in the browser, for the hologram card. Uses MediaPipe's selfie
// segmenter (Apache 2.0); its Wasm files are copied to /mediapipe/ at build time and the model is
// served from /models/. Nothing leaves the device. The library (about 13 MB with its Wasm) loads
// only when someone asks for a cutout.

import type { ImageSegmenter } from '@mediapipe/tasks-vision';
import { loadImage } from './hologram';

let segmenter: Promise<ImageSegmenter> | null = null;

function getSegmenter(): Promise<ImageSegmenter> {
  segmenter ??= (async () => {
    const { FilesetResolver, ImageSegmenter } = await import('@mediapipe/tasks-vision');
    const fileset = await FilesetResolver.forVisionTasks('/mediapipe');
    return ImageSegmenter.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: '/models/selfie_segmenter.tflite' },
      runningMode: 'IMAGE',
      outputConfidenceMasks: true,
      outputCategoryMask: false,
    });
  })();
  segmenter.catch(() => {
    segmenter = null;
  });
  return segmenter;
}

/** Thrown when the photo has no clear person in it. */
export class NoPersonError extends Error {}

/**
 * Returns a transparent WebP (or PNG, where the browser can't write WebP) data URL of the person
 * in `src`, cropped to them with a little room around, at most `maxSize` pixels on its long side.
 */
export async function cutOutPerson(src: string | Blob, maxSize = 640): Promise<string> {
  const url = typeof src === 'string' ? src : URL.createObjectURL(src);
  let img: HTMLImageElement;
  try {
    img = await loadImage(url);
  } finally {
    if (typeof src !== 'string') URL.revokeObjectURL(url);
  }

  // Draw at working size first: the segmenter's mask matches the size of the image it is given.
  const scale = Math.min(1, maxSize / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const g = work.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, w, h);

  const seg = await getSegmenter();
  const result = seg.segment(work);
  const mask = result.confidenceMasks?.[0];
  if (!mask) throw new NoPersonError('No person found');
  const conf = mask.getAsFloat32Array();
  const mw = mask.width;
  const mh = mask.height;
  result.close();

  const px = g.getImageData(0, 0, w, h);
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  let covered = 0;
  for (let y = 0; y < h; y++) {
    const my = Math.min(mh - 1, Math.floor((y * mh) / h));
    for (let x = 0; x < w; x++) {
      const mx = Math.min(mw - 1, Math.floor((x * mw) / w));
      // Soften the edge: below 0.25 is background, above 0.75 is the person, a ramp between.
      const c = Math.min(1, Math.max(0, (conf[my * mw + mx] - 0.25) / 0.5));
      px.data[(y * w + x) * 4 + 3] = Math.round(c * 255);
      if (c > 0.5) {
        covered++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (covered < w * h * 0.04 || maxX < 0) throw new NoPersonError('No person found');
  g.putImageData(px, 0, 0);

  const pad = Math.round(Math.max(maxX - minX, maxY - minY) * 0.06);
  const cx = Math.max(0, minX - pad);
  const cy = Math.max(0, minY - pad);
  const cw = Math.min(w, maxX + pad + 1) - cx;
  const ch = Math.min(h, maxY + pad + 1) - cy;
  const out = document.createElement('canvas');
  out.width = cw;
  out.height = ch;
  out.getContext('2d')!.drawImage(work, cx, cy, cw, ch, 0, 0, cw, ch);
  const webp = out.toDataURL('image/webp', 0.9);
  return webp.startsWith('data:image/webp') ? webp : out.toDataURL('image/png');
}
