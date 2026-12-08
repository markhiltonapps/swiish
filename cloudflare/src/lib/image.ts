function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('This image format could not be read by your browser'));
    };
    img.src = url;
  });
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

/**
 * Downscales a photo to fit `maxSize` (longest side) and re-encodes it as JPEG.
 * With `square`, the image is center-cropped to a square first (profile photos);
 * with `aspect` (width ÷ height), to that shape (banner images).
 * Browsers apply EXIF orientation when drawing, so phone photos come out upright.
 */
export async function resizeImage(file: Blob, opts: { maxSize: number; quality?: number; square?: boolean; aspect?: number }): Promise<string> {
  const img = await loadImage(file);
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;
  const aspect = opts.square ? 1 : opts.aspect;
  if (aspect) {
    if (sw / sh > aspect) {
      const w = sh * aspect;
      sx = (sw - w) / 2;
      sw = w;
    } else {
      const h = sw / aspect;
      sy = (sh - h) / 2;
      sh = h;
    }
  }
  const scale = Math.min(1, opts.maxSize / Math.max(sw, sh));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(sw * scale);
  canvas.height = Math.round(sh * scale);
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', opts.quality ?? 0.85);
}

/**
 * Places a whole image (a logo, a wide graphic) on a 3:1 banner without cropping it.
 * It sits in the top part of the strip, clear of the profile photo that overlaps the
 * bottom middle, on a background matching the image's corner (white if transparent).
 */
export async function fitBanner(file: Blob): Promise<string> {
  const img = await loadImage(file);
  const W = 1200;
  const H = 400;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d')!;

  // Background: the colour of the image's top-left pixel, if it's solid.
  const probe = document.createElement('canvas');
  probe.width = probe.height = 1;
  const pg = probe.getContext('2d', { willReadFrequently: true })!;
  pg.drawImage(img, 0, 0, 1, 1, 0, 0, 1, 1);
  const [r, gr, b, a] = pg.getImageData(0, 0, 1, 1).data;
  g.fillStyle = a > 250 ? `rgb(${r},${gr},${b})` : '#ffffff';
  g.fillRect(0, 0, W, H);

  // Safe area: the top ~half of the strip, with side margins.
  const boxW = W - 160;
  const boxH = 170;
  const iw = img.naturalWidth || 300;
  const ih = img.naturalHeight || 100;
  const scale = Math.min(boxW / iw, boxH / ih);
  const w = iw * scale;
  const h = ih * scale;
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, (W - w) / 2, 28 + (boxH - h) / 2, w, h);
  return canvas.toDataURL('image/jpeg', 0.88);
}

/** Prepares a business-card photo for OCR; falls back to the original file (e.g. HEIC on desktop). */
export async function prepareScanImage(file: File): Promise<string> {
  try {
    return await resizeImage(file, { maxSize: 1600, quality: 0.85 });
  } catch (err) {
    if (/heic|heif/i.test(file.type) && file.size < 6 * 1024 * 1024) return readAsDataUrl(file);
    throw err;
  }
}
