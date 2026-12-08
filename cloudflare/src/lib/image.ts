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

/** Prepares a business-card photo for OCR; falls back to the original file (e.g. HEIC on desktop). */
export async function prepareScanImage(file: File): Promise<string> {
  try {
    return await resizeImage(file, { maxSize: 1600, quality: 0.85 });
  } catch (err) {
    if (/heic|heif/i.test(file.type) && file.size < 6 * 1024 * 1024) return readAsDataUrl(file);
    throw err;
  }
}
