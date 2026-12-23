import type { Category } from './markers';

// Each kind of place is a small cement tile: its own colour AND its own pattern, so the map reads without colour.
export const TILE_COLOR: Record<Category, string> = { house: '#b3141c', artist: '#ee8a2e', factory: '#15110d', cultural: '#349f61' };
const CREAM = '#f6efe1';
const INK = '#15110d';

function pattern(ctx: CanvasRenderingContext2D, cat: Category, s: number) {
  const c = TILE_COLOR[cat];
  ctx.fillStyle = CREAM;
  ctx.fillRect(0, 0, s, s);
  ctx.fillStyle = c;
  if (cat === 'house') { // four quarter circles meeting in the middle: the classic encaustic rose
    for (const [x, y] of [[0, 0], [s, 0], [0, s], [s, s]]) { ctx.beginPath(); ctx.arc(x, y, s / 2, 0, Math.PI * 2); ctx.fill(); }
    ctx.beginPath(); ctx.arc(s / 2, s / 2, s * 0.1, 0, Math.PI * 2); ctx.fill();
  } else if (cat === 'artist') { // nested diamonds
    const diamond = (k: number, fill: string) => {
      ctx.fillStyle = fill; ctx.beginPath();
      ctx.moveTo(s / 2, s / 2 - (s / 2) * k); ctx.lineTo(s / 2 + (s / 2) * k, s / 2);
      ctx.lineTo(s / 2, s / 2 + (s / 2) * k); ctx.lineTo(s / 2 - (s / 2) * k, s / 2); ctx.closePath(); ctx.fill();
    };
    diamond(1, c); diamond(0.58, CREAM); diamond(0.26, c);
  } else if (cat === 'factory') { // two opposed triangles, like a kiln door
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(s, 0); ctx.lineTo(0, s); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(s, s); ctx.lineTo(s * 0.42, s); ctx.lineTo(s, s * 0.42); ctx.closePath(); ctx.fill();
  } else { // cultural: four dots
    for (const [x, y] of [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]]) { ctx.beginPath(); ctx.arc(x * s, y * s, s * 0.17, 0, Math.PI * 2); ctx.fill(); }
  }
}

/** A tile drawn at `size` CSS px (times `ratio` device pixels). `on` adds a hard offset shadow for the open place. */
export function tileCanvas(cat: Category, size: number, ratio = 2, on = false): HTMLCanvasElement {
  const shadow = on ? Math.round(size * 0.14) : 0;
  const px = Math.round(size * ratio);
  const sh = Math.round(shadow * ratio);
  const canvas = document.createElement('canvas');
  canvas.width = px + sh; canvas.height = px + sh;
  const ctx = canvas.getContext('2d')!;
  if (on) { ctx.fillStyle = INK; ctx.fillRect(sh, sh, px, px); }
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, px, px); ctx.clip();
  pattern(ctx, cat, px);
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(2, px * (on ? 0.1 : 0.07));
  ctx.strokeRect(ctx.lineWidth / 2, ctx.lineWidth / 2, px - ctx.lineWidth, px - ctx.lineWidth);
  return canvas;
}
