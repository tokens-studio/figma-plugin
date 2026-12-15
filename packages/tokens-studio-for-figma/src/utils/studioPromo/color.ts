import chroma from 'chroma-js';

export function toRgba(value: unknown): [number, number, number, number] | null {
  if (typeof value !== 'string' || !chroma.valid(value)) return null;
  return chroma(value).rgba();
}

// Hex for display, or null when the value is not a plain colour (a gradient, a broken reference).
export function toHex(value: unknown): string | null {
  return toRgba(value) ? chroma(value as string).hex() : null;
}
