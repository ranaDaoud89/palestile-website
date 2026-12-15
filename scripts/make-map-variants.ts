import sharp from 'sharp';

// The historical map is 7677x24094 px. WebP tops out at 16383 px, so "full" is 3840 px wide; phones get 480/960/1920.
const SRC = 'https://palestile.com/wp-content/uploads/2026/02/palestine_map.png';
const buf = Buffer.from(await (await fetch(SRC)).arrayBuffer());
const jobs: [string, number, number][] = [['480', 480, 70], ['960', 960, 70], ['1920', 1920, 72], ['full', 3840, 72]];
for (const [name, width, quality] of jobs) {
  const out = `public/uploads/2026/02/palestine_map-${name}.webp`;
  const info = await sharp(buf, { limitInputPixels: false }).resize({ width }).webp({ quality }).toFile(out);
  console.log(out, info.width + 'x' + info.height, Math.round(info.size / 1024) + ' KB');
}
