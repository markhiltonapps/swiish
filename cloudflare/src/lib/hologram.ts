// Draws the card owner as a glowing portrait standing on a projector disc: their own photo, in
// natural colour, cropped to head and shoulders, with a coloured glow and drifting specks of light.
// Cards without a photo get a glowing particle outline instead. Plain 2D canvas, so it runs
// smoothly on phones; the particle outline drops to fewer particles on slow phones.

export interface HologramOptions {
  color: string;
  /** 0..1, read every frame: how loud the pitch is right now (drives the pulse). */
  level?: () => number;
}

interface Point {
  u: number;
  v: number;
  b: number;
  ph: number;
}

interface Particle {
  tx: number;
  ty: number;
  d: number;
  b: number;
  v: number;
  ph: number;
  sx: number;
  sy: number;
  z: number;
}

interface Mote {
  x: number;
  y: number;
  s: number;
  a: number;
}

const SW = 112;
const SH = 140;
const MAX_PARTICLES = 5200;

/** A plain head-and-shoulders outline, used when a card has no photo. */
export const SILHOUETTE_SVG =
  'data:image/svg+xml;charset=utf-8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 375"><path d="M20 375C24 318 58 292 104 280L150 300 196 280C242 292 276 318 280 375Z" fill="#9aa4b1"/><path d="M128 214L172 214 176 280 150 300 124 280Z" fill="#c9cfd6"/><ellipse cx="150" cy="166" rx="56" ry="70" fill="#e2e6ea"/><path d="M92 168C86 108 118 82 152 82 190 82 216 110 208 170 204 144 196 128 182 118 160 132 128 132 108 122 98 136 94 152 92 168Z" fill="#7d8792"/></svg>',
  );

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (/^https?:/i.test(src) && !src.startsWith(window.location.origin)) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load the portrait'));
    img.src = src;
  });
}

function rgba(hex: string, a: number): string {
  const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

type PortraitSource = CanvasImageSource & { naturalWidth?: number; naturalHeight?: number; width?: number | SVGAnimatedLength; height?: number | SVGAnimatedLength };

/** Draws the portrait into a w×h box the way the hologram frames it, and returns its pixels. */
function placePortrait(src: PortraitSource, fadeOval: boolean, w: number, h: number): Uint8ClampedArray {
  const o = document.createElement('canvas');
  o.width = w;
  o.height = h;
  const c = o.getContext('2d', { willReadFrequently: true })!;
  const iw = src.naturalWidth || (typeof src.width === 'number' ? src.width : 0) || 300;
  const ih = src.naturalHeight || (typeof src.height === 'number' ? src.height : 0) || 375;
  const k = Math.max(w / iw, h / ih);
  const dw = iw * k;
  const dh = ih * k;
  c.drawImage(src, (w - dw) / 2, fadeOval ? (h - dh) * 0.3 : h - dh, dw, dh);
  if (fadeOval) {
    c.globalCompositeOperation = 'destination-in';
    c.save();
    c.translate(w / 2, h * 0.46);
    c.scale(1, (h * 0.54) / (w * 0.47));
    const g = c.createRadialGradient(0, 0, 0, 0, 0, w * 0.47);
    g.addColorStop(0, '#000');
    g.addColorStop(0.72, '#000');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(-w, -w, w * 2, w * 2);
    c.restore();
  }
  return c.getImageData(0, 0, w, h).data; // throws if the image is from another site without CORS
}

/**
 * Auto-levels: stretches the subject's own tones to the full range, so a face reads clearly even
 * in a dim photo, and dark hair or a dark suit stay dark beside it. Returns tone(i) for pixel i.
 */
function toneMap(d: Uint8ClampedArray): (i: number) => number {
  const lum = (i: number) => (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255;
  const tones: number[] = [];
  for (let i = 0; i < d.length / 4; i += 3) if (d[i * 4 + 3] > 128) tones.push(lum(i));
  tones.sort((p, q) => p - q);
  const lo = tones.length ? tones[Math.floor(tones.length * 0.04)] : 0;
  const hi = tones.length ? tones[Math.floor(tones.length * 0.97)] : 1;
  const span = Math.max(0.15, hi - lo);
  return (i) => Math.min(1, Math.max(0, (lum(i) - lo) / span)) ** 0.85;
}

/**
 * Dark colours (navy, dark blue) barely show as a glow on black, so lighten them while keeping
 * their hue. Light colours are returned unchanged.
 */
export function glowColor(hex: string): string {
  const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  let r = (n >> 16) / 255;
  let g = ((n >> 8) & 255) / 255;
  let b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (l >= 0.6) return hex;
  const d = max - min;
  const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  const L = 0.64;
  const S = Math.min(1, Math.max(sat, 0.55));
  const c = (1 - Math.abs(2 * L - 1)) * S;
  const x = c * (1 - Math.abs(((h % 6) + 6) % 2 - 1));
  const m = L - c / 2;
  const hh = ((h % 6) + 6) % 6;
  [r, g, b] = hh < 1 ? [c, x, 0] : hh < 2 ? [x, c, 0] : hh < 3 ? [0, c, x] : hh < 4 ? [0, x, c] : hh < 5 ? [x, 0, c] : [c, 0, x];
  const to = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}

/**
 * Prepares the photo for the stage. A cut-out is cropped to head and shoulders, so a waist-up
 * photo still shows the face large; a photo with its background still on is faded into an oval.
 */
export function framePortrait(img: HTMLImageElement, cutout: boolean): HTMLCanvasElement {
  const iw = img.naturalWidth || 400;
  const ih = img.naturalHeight || 400;
  let crop = { sx: 0, sy: 0, sw: iw, sh: ih };
  if (cutout) {
    try {
      crop = headAndShoulders(img, iw, ih);
    } catch {
      // A photo from another site without CORS can't be measured; show it whole.
    }
  }
  const k = Math.min(1, 720 / Math.max(crop.sw, crop.sh));
  const o = document.createElement('canvas');
  o.width = Math.max(1, Math.round(crop.sw * k));
  o.height = Math.max(1, Math.round(crop.sh * k));
  const c = o.getContext('2d')!;
  c.imageSmoothingQuality = 'high';
  c.drawImage(img, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, o.width, o.height);
  if (!cutout) {
    const w = o.width;
    const h = o.height;
    c.globalCompositeOperation = 'destination-in';
    c.translate(w / 2, h * 0.5);
    c.scale(1, h / w);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, w * 0.5);
    g.addColorStop(0, '#000');
    g.addColorStop(0.7, '#000');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(-w, -w, w * 2, w * 2);
  }
  return o;
}

/** Finds the head in a cut-out by its outline: where the figure widens past the head is the shoulders. */
function headAndShoulders(img: HTMLImageElement, iw: number, ih: number) {
  const k = Math.min(1, 400 / Math.max(iw, ih));
  const w = Math.max(1, Math.round(iw * k));
  const h = Math.max(1, Math.round(ih * k));
  const o = document.createElement('canvas');
  o.width = w;
  o.height = h;
  const c = o.getContext('2d', { willReadFrequently: true })!;
  c.drawImage(img, 0, 0, w, h);
  const d = c.getImageData(0, 0, w, h).data;
  const rows: { width: number; mid: number }[] = [];
  for (let y = 0; y < h; y++) {
    let left = -1;
    let right = -1;
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > 128) {
        if (left < 0) left = x;
        right = x;
      }
    }
    rows.push({ width: left < 0 ? 0 : right - left + 1, mid: left < 0 ? w / 2 : (left + right) / 2 });
  }
  const y0 = rows.findIndex((r) => r.width > w * 0.02);
  let y1 = h - 1;
  while (y1 > y0 && rows[y1].width <= w * 0.02) y1--;
  const whole = { sx: 0, sy: 0, sw: iw, sh: ih };
  if (y0 < 0) return whole;
  const fh = y1 - y0 + 1;
  const head = rows.slice(y0 + Math.round(fh * 0.06), y0 + Math.round(fh * 0.16) + 1).filter((r) => r.width);
  if (!head.length) return whole;
  const headW = head.map((r) => r.width).sort((a, b) => a - b)[Math.floor(head.length / 2)];
  const headX = head.reduce((t, r) => t + r.mid, 0) / head.length;
  let shoulderY = -1;
  for (let y = y0 + Math.round(fh * 0.12); y <= y1; y++) {
    if (rows[y].width > headW * 1.8) {
      shoulderY = y;
      break;
    }
  }
  if (shoulderY < 0) return whole;
  const ch = Math.min(fh, Math.max(fh * 0.45, (shoulderY - y0) * 1.9));
  const top = Math.max(0, y0 - ch * 0.05);
  const sh = Math.min(h - top, ch * 1.05);
  const sw = Math.min(w, sh * 1.08);
  const sx = Math.min(w - sw, Math.max(0, headX - sw / 2));
  return { sx: sx / k, sy: top / k, sw: sw / k, sh: sh / k };
}

/** Reads a portrait into brightness points. Photos without a cut-out fade into an oval. Photos without a cut-out fade into an oval. */
export function samplePortrait(src: PortraitSource, fadeOval: boolean): Point[] {
  const d = placePortrait(src, fadeOval, SW, SH);
  const A = (x: number, y: number) => d[(y * SW + x) * 4 + 3] / 255;
  const tone = toneMap(d);
  const T = (x: number, y: number) => tone(y * SW + x);
  const out: Point[] = [];
  for (let y = 0; y < SH - 1; y++) {
    for (let x = 0; x < SW - 1; x++) {
      const a = A(x, y);
      if (a < 0.08) continue;
      const l = T(x, y);
      // Edges (outline, eyes, mouth) glow brighter, which is what makes a face readable as dots.
      const e = Math.max(Math.abs(a - A(x + 1, y)), Math.abs(a - A(x, y + 1)), Math.abs(l - T(x + 1, y)) * 1.2 * a, Math.abs(l - T(x, y + 1)) * 1.2 * a);
      const v = Math.min(1, a * (0.14 + 0.8 * l) + e * 0.9);
      if (Math.random() > 0.45 + v * 0.55) continue;
      out.push({ u: (x + 0.5) / SW, v: (y + 0.5) / SH, b: v, ph: Math.random() * 6.283 });
    }
  }
  for (let i = out.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out.slice(0, MAX_PARTICLES);
}

export class Hologram {
  private ctx: CanvasRenderingContext2D;
  private pts: Point[] = [];
  private parts: Particle[] = [];
  private dust: Mote[] = [];
  private W = 0;
  private H = 0;
  private dpr = 1;
  private cx = 0;
  private dy = 0;
  private R = 0;
  private figTop = 0;
  private photo: HTMLCanvasElement | null = null;
  private box = { x: 0, y: 0, w: 0, h: 0 };
  private sprite: HTMLCanvasElement | null = null;
  private halo: HTMLCanvasElement | null = null;
  private pad = 0;
  private born = performance.now();
  private lvl = 0;
  private spin = 0;
  private dragging = false;
  private raf = 0;
  private visible = true;
  private slowFrames = 0;
  private frames = 0;
  private lastT = 0;
  private reduced: MediaQueryList;
  private ro: ResizeObserver;
  private io: IntersectionObserver;
  private cleanups: (() => void)[] = [];

  constructor(private canvas: HTMLCanvasElement, private opts: HologramOptions) {
    this.ctx = canvas.getContext('2d')!;
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.io = new IntersectionObserver((entries) => {
      this.visible = entries.some((e) => e.isIntersecting);
      if (this.visible) this.start();
    });
    this.io.observe(canvas);
    this.bindDrag();
    this.resize();
    this.start();
  }

  setColor(color: string) {
    this.opts.color = color;
    this.prerender();
  }

  /** Shows a photo (from framePortrait) and plays the rise-up again. */
  setPhoto(photo: HTMLCanvasElement) {
    this.photo = photo;
    this.pts = [];
    this.layout();
    this.born = performance.now();
  }

  /** Shows a particle outline (cards without a photo) and plays the build-up again. */
  setPoints(pts: Point[]) {
    this.pts = pts;
    this.photo = null;
    this.layout();
    this.born = performance.now();
    this.slowFrames = 0;
    this.frames = 0;
  }

  replay() {
    this.born = performance.now();
  }

  /**
   * Draws the photo once, at screen resolution, with its glow and tint, so each frame only has
   * to copy two images.
   */
  private prerender() {
    const photo = this.photo;
    const { w, h } = this.box;
    if (!photo || !w || !h) {
      this.sprite = this.halo = null;
      return;
    }
    const dpr = this.dpr;
    const col = this.opts.color;
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    const pad = Math.round(34 * dpr);
    this.pad = pad / dpr;
    const body = document.createElement('canvas');
    body.width = pw;
    body.height = ph;
    const b = body.getContext('2d')!;
    b.imageSmoothingQuality = 'high';
    b.drawImage(photo, 0, 0, pw, ph);
    // A wash of the glow colour, stronger towards the disc, ties the photo into the light.
    b.globalCompositeOperation = 'source-atop';
    const tint = b.createLinearGradient(0, 0, 0, ph);
    tint.addColorStop(0, rgba(col, 0.06));
    tint.addColorStop(0.55, rgba(col, 0.14));
    tint.addColorStop(1, rgba(col, 0.4));
    b.fillStyle = tint;
    b.fillRect(0, 0, pw, ph);
    // Fade into the beam at the bottom, so it looks projected rather than pasted on.
    b.globalCompositeOperation = 'destination-out';
    const fade = b.createLinearGradient(0, ph * 0.78, 0, ph);
    fade.addColorStop(0, 'rgba(0,0,0,0)');
    fade.addColorStop(1, 'rgba(0,0,0,1)');
    b.fillStyle = fade;
    b.fillRect(0, ph * 0.78, pw, ph * 0.22 + 1);

    // The glow: only the shadow of the photo's outline, in the glow colour.
    const halo = document.createElement('canvas');
    halo.width = pw + pad * 2;
    halo.height = ph + pad * 2;
    const hc = halo.getContext('2d')!;
    hc.shadowColor = rgba(col, 0.9);
    hc.shadowBlur = 26 * dpr;
    hc.shadowOffsetX = halo.width * 2;
    hc.drawImage(body, pad - halo.width * 2, pad);
    hc.drawImage(body, pad - halo.width * 2, pad);
    // Keep the glow around the outline only, so it never washes over the face.
    hc.shadowColor = 'transparent';
    hc.shadowOffsetX = 0;
    hc.globalCompositeOperation = 'destination-out';
    hc.drawImage(body, pad, pad);

    const sprite = document.createElement('canvas');
    sprite.width = halo.width;
    sprite.height = halo.height;
    const sc = sprite.getContext('2d')!;
    sc.drawImage(halo, 0, 0);
    sc.drawImage(body, pad, pad);
    this.sprite = sprite;
    this.halo = halo;
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.io.disconnect();
    this.cleanups.forEach((f) => f());
  }

  private bindDrag() {
    const cv = this.canvas;
    let x0 = 0;
    let s0 = 0;
    const down = (e: PointerEvent) => {
      this.dragging = true;
      x0 = e.clientX;
      s0 = this.spin;
      try {
        cv.setPointerCapture(e.pointerId);
      } catch {
        /* not supported */
      }
    };
    const move = (e: PointerEvent) => {
      if (this.dragging) this.spin = s0 + (e.clientX - x0) * 0.012;
    };
    const up = () => {
      this.dragging = false;
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') this.spin -= 0.35;
      else if (e.key === 'ArrowRight') this.spin += 0.35;
      else return;
      e.preventDefault();
    };
    cv.addEventListener('pointerdown', down);
    cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('keydown', key);
    this.cleanups.push(() => {
      cv.removeEventListener('pointerdown', down);
      cv.removeEventListener('pointermove', move);
      cv.removeEventListener('pointerup', up);
      cv.removeEventListener('pointercancel', up);
      cv.removeEventListener('keydown', key);
    });
  }

  private start() {
    if (!this.raf) this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  private resize() {
    const r = this.canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = r.width;
    this.H = r.height;
    this.canvas.width = Math.round(this.W * this.dpr);
    this.canvas.height = Math.round(this.H * this.dpr);
    this.layout();
  }

  private layout() {
    const { W, H } = this;
    if (!W || !H) return;
    this.cx = W / 2;
    this.dy = H * 0.87;
    this.R = Math.min(W * 0.36, 140);
    let fh = this.dy - H * 0.03;
    let fw = fh * 0.8;
    if (fw > W * 0.74) {
      fw = W * 0.74;
      fh = fw / 0.8;
    }
    const fx = this.cx - fw / 2;
    const fy = this.dy - this.R * 0.06 - fh;
    const cell = fw / SW;
    this.figTop = fy;
    const { cx, dy, R } = this;
    if (this.photo) {
      // Fit the photo above the disc, as large as the space allows.
      const aspect = this.photo.width / this.photo.height;
      let bh = dy - H * 0.05;
      let bw = bh * aspect;
      const maxW = Math.min(W * 0.86, 340);
      if (bw > maxW) {
        bw = maxW;
        bh = bw / aspect;
      }
      this.box = { x: cx - bw / 2, y: dy - R * 0.04 - bh, w: bw, h: bh };
      this.figTop = this.box.y;
      this.prerender();
    }
    this.parts = this.pts.map((p) => {
      const a = Math.random() * 6.283;
      const rr = Math.sqrt(Math.random());
      return {
        tx: fx + p.u * fw + (Math.random() - 0.5) * cell,
        ty: fy + p.v * fh + (Math.random() - 0.5) * cell,
        d: Math.sqrt(Math.max(0, 1 - ((p.u - 0.5) * 2) ** 2)) * fw * 0.22,
        b: p.b,
        v: p.v,
        ph: p.ph,
        sx: cx + Math.cos(a) * R * rr,
        sy: dy + Math.sin(a) * R * 0.24 * rr,
        z: 0.8 + Math.random() * 0.9,
      };
    });
    const top = this.figTop;
    this.dust = Array.from({ length: this.photo ? 64 : 46 }, () => ({
      x: cx + (Math.random() - 0.5) * R * 2.4,
      y: top + Math.random() * (dy - top),
      s: 6 + Math.random() * 12,
      a: 0.12 + Math.random() * 0.35,
    }));
  }

  private frame(t: number) {
    this.raf = 0;
    if (!this.visible || document.hidden) {
      // Wake again when the tab or the canvas comes back.
      if (document.hidden) document.addEventListener('visibilitychange', () => this.start(), { once: true });
      return;
    }
    this.raf = requestAnimationFrame((n) => this.frame(n));
    // Older phones: if frames keep taking too long, draw half as many particles.
    if (this.lastT && this.frames < 90) {
      this.frames++;
      if (t - this.lastT > 30) this.slowFrames++;
      if (this.frames === 90 && this.slowFrames > 45 && this.parts.length > 1200) {
        this.parts = this.parts.filter((_, i) => i % 2 === 0);
        this.parts.forEach((p) => (p.z *= 1.3));
      }
    }
    this.lastT = t;
    const target = Math.max(0, Math.min(1, this.opts.level?.() ?? 0));
    this.lvl += (target - this.lvl) * 0.3;
    if (!this.dragging) this.spin += (0 - this.spin) * 0.07;
    this.draw((t - this.born) / 1000, this.reduced.matches);
  }

  private draw(s: number, still: boolean) {
    const { ctx, W, H, cx, dy, R, figTop, lvl } = this;
    if (!W) return;
    const col = this.opts.color;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#03060a';
    ctx.beginPath();
    ctx.ellipse(cx, dy, R * 1.08, R * 0.27, 0, 0, 6.283);
    ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    // Beam of light rising from the disc.
    const g = ctx.createLinearGradient(0, dy, 0, figTop - 20);
    g.addColorStop(0, rgba(col, 0.2 + lvl * 0.12));
    g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx - R * 0.95, dy);
    ctx.lineTo(cx - R * 1.45, figTop - 20);
    ctx.lineTo(cx + R * 1.45, figTop - 20);
    ctx.lineTo(cx + R * 0.95, dy);
    ctx.closePath();
    ctx.fill();
    // Projector rings, plus one that ripples outward.
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.2;
    for (let k = 0; k < 6; k++) {
      const f = 1 - k * 0.16;
      ctx.globalAlpha = 0.55 - k * 0.06;
      ctx.beginPath();
      ctx.ellipse(cx, dy, R * f, R * 0.24 * f, 0, 0, 6.283);
      ctx.stroke();
    }
    if (!still) {
      const pr = (s * 0.5) % 1;
      ctx.globalAlpha = (1 - pr) * (0.3 + lvl * 0.6);
      ctx.beginPath();
      ctx.ellipse(cx, dy, R * (1 + pr * 0.35), R * 0.24 * (1 + pr * 0.35), 0, 0, 6.283);
      ctx.stroke();
    }
    const cg = ctx.createRadialGradient(cx, dy, 0, cx, dy, R * 0.35);
    cg.addColorStop(0, rgba(col, 0.9));
    cg.addColorStop(1, rgba(col, 0));
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(cx, dy, R * 0.35, R * 0.09, 0, 0, 6.283);
    ctx.fill();
    // The figure.
    ctx.fillStyle = col;
    const ca = Math.cos(this.spin);
    const sa = Math.sin(this.spin);
    const scanY = still ? -999 : dy - ((s * 0.28) % 1.15) * (dy - figTop + 60);
    const glitch = !still && Math.random() < 0.006 ? 0.55 : 1;
    if (this.sprite && this.halo) {
      const bx = this.box;
      const pad = this.pad;
      // Rises out of the disc on arrival, with a bright line at the edge of the light.
      const pr = still ? 1 : Math.min(1, Math.max(0, (s - 0.15) / 1.3));
      const rise = 1 - (1 - pr) ** 3;
      const shown = (bx.h + pad) * rise;
      if (shown > 0 && Math.abs(ca) > 0.04) {
        ctx.save();
        ctx.translate(cx + (glitch < 1 ? 3 : 0), 0);
        ctx.scale(ca, 1);
        ctx.beginPath();
        ctx.rect(bx.x - cx - pad, bx.y + bx.h - shown, bx.w + pad * 2, shown + pad);
        ctx.clip();
        ctx.globalCompositeOperation = 'source-over';
        // Turned away (dragged past a quarter turn), it reads as the back of a projection: dimmer.
        ctx.globalAlpha = (ca < 0 ? 0.55 : 1) * glitch * (still ? 1 : 0.95 + 0.05 * Math.sin(s * 13));
        ctx.drawImage(this.sprite, bx.x - cx - pad, bx.y - pad, bx.w + pad * 2, bx.h + pad * 2);
        // The glow swells with the voice while the pitch plays.
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(1, 0.15 + lvl * 0.85);
        ctx.drawImage(this.halo, bx.x - cx - pad, bx.y - pad, bx.w + pad * 2, bx.h + pad * 2);
        ctx.restore();
        if (pr < 1) {
          const ey = bx.y + bx.h - shown;
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.85 * (1 - pr * 0.6);
          const lg = ctx.createLinearGradient(cx - bx.w * 0.6, 0, cx + bx.w * 0.6, 0);
          lg.addColorStop(0, rgba(col, 0));
          lg.addColorStop(0.5, rgba(col, 1));
          lg.addColorStop(1, rgba(col, 0));
          ctx.fillStyle = lg;
          ctx.fillRect(cx - bx.w * 0.6 * Math.abs(ca), ey - 1, bx.w * 1.2 * Math.abs(ca), 2);
        }
      }
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = col;
    }
    for (const p of this.parts) {
      let e = 1;
      if (!still) {
        const pr = (s - (1 - p.v) * 0.9) / 0.9;
        if (pr <= 0) continue;
        e = pr >= 1 ? 1 : 1 - (1 - pr) ** 3;
      }
      let x = cx + (p.tx - cx) * ca + p.d * sa;
      let y = p.ty;
      if (!still) x += Math.sin(s * 0.9 + p.v * 2.4) * 1.4 * (1 - p.v);
      if (lvl > 0.01 && p.v < 0.55) {
        x += Math.sin(p.ph + s * 40) * lvl * 1.6;
        y += Math.cos(p.ph * 1.7 + s * 37) * lvl * 1.2;
      }
      if (e < 1) {
        x = p.sx + (x - p.sx) * e;
        y = p.sy + (y - p.sy) * e;
      }
      const fl = still ? 1 : 0.82 + 0.18 * Math.sin(s * 22 + p.ph);
      const near = Math.abs(y - scanY) < 9 ? 0.7 : 0;
      ctx.globalAlpha = Math.min(1, (p.b * (0.78 + lvl * 0.45) + near * p.b) * fl * glitch);
      const z = (0.95 + p.b * 0.75) * p.z;
      ctx.fillRect(x, y, z, z);
    }
    if (!still) {
      for (const m of this.dust) {
        m.y -= m.s / 60;
        if (m.y < figTop - 10) {
          m.y = dy;
          m.x = cx + (Math.random() - 0.5) * R * 2.4;
        }
        ctx.globalAlpha = m.a * (0.6 + 0.4 * Math.sin(s * 2 + m.x));
        ctx.fillRect(m.x, m.y, 1.6, 1.6);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    void H;
  }
}
