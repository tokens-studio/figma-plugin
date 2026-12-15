import chroma from 'chroma-js';

export type FoundColor = { name: string; hex: string; count: number; merged: string[] };

// Closer than this, most people can't tell two colours apart.
const SAME_TO_THE_EYE = 2.5;
const HUES: [number, string][] = [[15, 'red'], [45, 'orange'], [70, 'yellow'], [165, 'green'], [195, 'teal'], [255, 'blue'], [290, 'purple'], [345, 'pink'], [360, 'red']];

function colorFamily(hex: string) {
  const [h, s, l] = chroma(hex).hsl();
  if (Number.isNaN(h) || s < 0.1 || l < 0.04 || l > 0.97) return 'gray';
  return HUES.find(([limit]) => h <= limit)![1];
}

// 50 for the lightest to 950 for the darkest, like the scales people already use.
function colorStep(hex: string) {
  const lightness = chroma(hex).lab()[0];
  return Math.min(950, Math.max(50, Math.round((100 - lightness) / 10) * 100));
}

// Turns loose colours into tokens worth keeping: near-identical ones become one, named by hue and lightness.
export function nameFoundColors(colors: { hex: string; count: number }[]): FoundColor[] {
  const groups: Omit<FoundColor, 'name'>[] = [];
  [...colors].sort((a, b) => b.count - a.count).forEach(({ hex, count }) => {
    const match = groups.find((group) => chroma.deltaE(group.hex, hex) < SAME_TO_THE_EYE);
    if (match) {
      match.merged.push(hex);
      match.count += count;
    } else groups.push({ hex, count, merged: [] });
  });

  const taken = new Set<string>();
  return groups.map((group) => {
    const family = colorFamily(group.hex);
    let step = colorStep(group.hex);
    while (taken.has(`${family}.${step}`)) step += 10;
    taken.add(`${family}.${step}`);
    return { ...group, name: `color.${family}.${step}` };
  });
}
