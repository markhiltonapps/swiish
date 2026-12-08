// Ready-made banner images (public/banners/*.webp, 1200x400). A card's `cover` stores
// the path, e.g. "/banners/ocean.webp", instead of an uploaded image.
export const BANNER_PRESETS = [
  { id: 'skyline', label: 'Skyline' },
  { id: 'aurora', label: 'Aurora' },
  { id: 'ocean', label: 'Ocean' },
  { id: 'sunset', label: 'Sunset' },
  { id: 'network', label: 'Network' },
  { id: 'facets', label: 'Facets' },
  { id: 'topo', label: 'Topographic' },
  { id: 'linen', label: 'Linen' },
  { id: 'bokeh', label: 'Lights' },
  { id: 'graphite', label: 'Graphite' },
] as const;

export const bannerPath = (id: string) => `/banners/${id}.webp`;

export function isBannerPreset(value: string): boolean {
  return BANNER_PRESETS.some((b) => bannerPath(b.id) === value);
}
