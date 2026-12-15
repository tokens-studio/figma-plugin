import { sortColors, SystemCard } from '@/utils/studioPromo/systemCard';

export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 675;

export type CardStyle = 'pink' | 'ink' | 'paper';

const STYLES: Record<CardStyle, { background: string; ink: string; soft: string }> = {
  pink: { background: '#ff709c', ink: '#2f0210', soft: '#6b1634' },
  ink: { background: '#121214', ink: '#ffffff', soft: '#a7a7b0' },
  paper: { background: '#f3f3f5', ink: '#121214', soft: '#5d5d66' },
};

const SANS = 'Inter, sans-serif';
const MARGIN = 64;
const MOSAIC_X = 736;

function fitText(ctx: CanvasRenderingContext2D, text: string, size: number, weight: number, maxWidth: number) {
  let current = size;
  do {
    ctx.font = `${weight} ${current}px ${SANS}`;
    current -= 2;
  } while (ctx.measureText(text).width > maxWidth && current > 16);
}

function drawMosaic(ctx: CanvasRenderingContext2D, colors: string[], fallback: string) {
  const width = CARD_WIDTH - MOSAIC_X;
  // Fewer colours make bigger blocks. The grid always fills the whole side.
  const list = colors.length ? sortColors(colors) : [fallback];
  const columns = Math.min(8, Math.max(1, Math.round(Math.sqrt(list.length * (width / CARD_HEIGHT)))));
  const rows = Math.min(14, Math.max(1, Math.floor(list.length / columns)));
  const cells = columns * rows;
  const step = list.length > cells ? list.length / cells : 1;
  for (let i = 0; i < cells; i += 1) {
    ctx.fillStyle = list[Math.floor(i * step) % list.length];
    const x = MOSAIC_X + (i % columns) * (width / columns);
    const y = Math.floor(i / columns) * (CARD_HEIGHT / rows);
    ctx.fillRect(Math.floor(x), Math.floor(y), Math.ceil(width / columns) + 1, Math.ceil(CARD_HEIGHT / rows) + 1);
  }
}

export function drawSystemCard(canvas: HTMLCanvasElement, card: SystemCard, name: string, style: CardStyle) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { background, ink, soft } = STYLES[style];
  const textWidth = MOSAIC_X - MARGIN * 2;

  ctx.fillStyle = background;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  drawMosaic(ctx, card.colors, soft);
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = soft;
  fitText(ctx, name, 28, 500, textWidth);
  ctx.fillText(name, MARGIN, 96);

  ctx.fillStyle = ink;
  fitText(ctx, card.archetype, 92, 700, textWidth);
  ctx.fillText(card.archetype, MARGIN, 208);
  fitText(ctx, card.line, 28, 400, textWidth);
  ctx.fillText(card.line, MARGIN, 260);

  const stats: [string, string][] = [
    [card.tokens.toLocaleString('en-US'), card.tokens === 1 ? 'token' : 'tokens'],
    [String(card.sets), card.sets === 1 ? 'set' : 'sets'],
    [`${card.connected}%`, 'linked'],
  ];
  stats.forEach(([value, label], i) => {
    const x = MARGIN + i * (textWidth / 3 + 8);
    ctx.fillStyle = ink;
    fitText(ctx, value, 64, 600, textWidth / 3 - 16);
    ctx.fillText(value, x, 420);
    ctx.fillStyle = soft;
    ctx.font = `400 24px ${SANS}`;
    ctx.fillText(label, x, 458);
  });

  if (card.busiest) {
    const text = `${card.busiest.name} carries ${card.busiest.count} ${card.busiest.count === 1 ? 'other' : 'others'}`;
    ctx.fillStyle = ink;
    fitText(ctx, text, 26, 500, textWidth);
    ctx.fillText(text, MARGIN, 536);
  }
  ctx.fillStyle = soft;
  ctx.font = `500 22px ${SANS}`;
  ctx.fillText('Made with Tokens Studio', MARGIN, CARD_HEIGHT - MARGIN);
}
