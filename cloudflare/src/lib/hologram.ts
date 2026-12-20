// Draws a portrait as a glowing particle hologram standing on a projector disc.
// Plain 2D canvas: a few thousand small squares a frame runs smoothly on phones, and older
// phones drop to fewer particles automatically.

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
 * A soft glowing copy of the photo, drawn faintly behind the particles so the face stays
 * recognisable. White, with the tone in the alpha channel; the hologram tints it.
 */
export function portraitGhost(src: PortraitSource, fadeOval: boolean): HTMLCanvasElement {
  const w = SW * 2;
  const h = SH * 2;
  const d = placePortrait(src, fadeOval, w, h);
  const tone = toneMap(d);
  const o = document.createElement('canvas');
  o.width = w;
  o.height = h;
  const c = o.getContext('2d')!;
  const img = c.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = 255;
    img.data[i * 4 + 3] = Math.round(d[i * 4 + 3] * (0.08 + 0.92 * tone(i)));
  }
  c.putImageData(img, 0, 0);
  return o;
}

/** Reads a portrait into brightness points. Photos without a cut-out fade into an oval. */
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
  private fig = { x: 0, y: 0, w: 0, h: 0 };
  private ghost: HTMLCanvasElement | null = null;
  private tinted: HTMLCanvasElement | null = null;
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
    this.tint();
  }

  /** Replaces the portrait and plays the build-up again. `ghost` is the faint photo behind it. */
  setPoints(pts: Point[], ghost: HTMLCanvasElement | null = null) {
    this.pts = pts;
    this.ghost = ghost;
    this.tint();
    this.layout();
    this.born = performance.now();
    this.slowFrames = 0;
    this.frames = 0;
  }

  replay() {
    this.born = performance.now();
  }

  private tint() {
    const gh = this.ghost;
    if (!gh) {
      this.tinted = null;
      return;
    }
    const t = this.tinted ?? document.createElement('canvas');
    t.width = gh.width;
    t.height = gh.height;
    const c = t.getContext('2d')!;
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, t.width, t.height);
    c.drawImage(gh, 0, 0);
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = this.opts.color;
    c.fillRect(0, 0, t.width, t.height);
    this.tinted = t;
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
    this.fig = { x: fx, y: fy, w: fw, h: fh };
    const { cx, dy, R } = this;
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
    this.dust = Array.from({ length: 46 }, () => ({
      x: cx + (Math.random() - 0.5) * R * 2.4,
      y: fy + Math.random() * (dy - fy),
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
    // The faint photo fades in once the particles have mostly arrived, and turns with them.
    if (this.tinted) {
      const f = this.fig;
      const fade = still ? 1 : Math.min(1, Math.max(0, (s - 0.9) / 1.4));
      if (fade > 0 && Math.abs(ca) > 0.05) {
        ctx.save();
        ctx.globalAlpha = 0.34 * fade * glitch * (still ? 1 : 0.93 + 0.07 * Math.sin(s * 17)) * (1 + lvl * 0.35);
        ctx.translate(cx, 0);
        ctx.scale(ca, 1);
        ctx.drawImage(this.tinted, f.x - cx, f.y, f.w, f.h);
        ctx.restore();
      }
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
