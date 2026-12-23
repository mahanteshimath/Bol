/**
 * docs/proof/before-after.png (1600×900) and docs/proof/cover.png (1200×630): two real screenshots
 * of the live /demo board, side by side. Both boards hold the same four words from the demo's
 * breakfast photo, so only the pictures differ:
 *   left   stock icons (Twemoji, CC-BY 4.0, the set the demo already uses for its other cards)
 *   right  the cards Bol made from that one photo (public/demo/images/<id>.webp, crops of the boxes
 *          Rekognition and Nova Lite returned; see scripts/build-demo-assets.ts)
 * Only demo-board.json is swapped, through Playwright routing; the page, grid and tiles are the app's.
 *
 *   npx tsx scripts/capture-before-after.ts [https://preview-hyw5--bol.amplify.app]
 */
import { mkdirSync } from 'node:fs';
import { chromium, type Page } from '@playwright/test';
import sharp from 'sharp';

const SITE = (process.argv[2] ?? 'https://preview-hyw5--bol.amplify.app').replace(/\/+$/, '');
const CAPTION = "Left: stock symbols. Right: one photo of Arjun's breakfast table.";
// Twemoji code points for the same four things.
const STOCK: Record<string, string> = {
  pancake: '1f95e',
  pitcher: '1fad7',
  'hot-chocolate': '2615',
  fork: '1f374',
};

const demo = await (await fetch(`${SITE}/demo/demo-board.json`)).json();
const boardWith = (stock: boolean) => ({
  ...demo,
  grid: { columns: 2, rows: 2 },
  cards: [
    ...demo.cards.filter((c: { isCore: boolean }) => c.isCore),
    ...demo.scene.cards.map((s: { id: string; imageKey: string }, i: number) => ({
      ...s,
      imageKey: stock ? `images/stock-${s.id}.svg` : s.imageKey,
      gridRow: Math.floor(i / 2),
      gridCol: i % 2,
      isCore: false,
    })),
  ],
});

async function shot(page: Page, stock: boolean) {
  await page.route('**/demo/demo-board.json', (r) => r.fulfill({ json: boardWith(stock) }));
  await page.route('**/demo/images/stock-*.svg', async (r) => {
    const id = /stock-(.+)\.svg$/.exec(r.request().url())![1];
    const res = await fetch(
      `https://raw.githubusercontent.com/jdecked/twemoji/main/assets/svg/${STOCK[id]}.svg`,
    );
    await r.fulfill({ body: await res.text(), contentType: 'image/svg+xml' });
  });
  await page.goto(`${SITE}/demo`);
  await page
    .getByRole('button', { name: /fork|काँटा/ })
    .first()
    .waitFor();
  await page.waitForLoadState('networkidle');
  // From the sentence bar to the last card: the board itself, without the demo's banner and tabs.
  const top = (await page.getByRole('button', { name: 'Speak' }).boundingBox())!.y - 12;
  const last = (await page
    .getByRole('button', { name: /fork|काँटा/ })
    .last()
    .boundingBox())!;
  const png = await page.screenshot({
    clip: { x: 0, y: top, width: 1000, height: last.y + last.height + 16 - top },
  });
  await page.unrouteAll();
  return sharp(png).resize(790, 790, { fit: 'contain', background: '#f8fafc' }).png().toBuffer();
}

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1000, height: 1400 },
  deviceScaleFactor: 2,
});
const [left, right] = [await shot(page, true), await shot(page, false)];
await browser.close();

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/'/g, '&#39;');
const caption = (w: number, h: number, size: number) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#111827"/><text x="${w / 2}" y="${h * 0.62}" font-family="Segoe UI, Arial, sans-serif" font-size="${size}" fill="#fff" text-anchor="middle">${esc(CAPTION)}</text></svg>`,
  );
const half = (png: Buffer, side: number) =>
  sharp(png).resize(side, side, { fit: 'contain', background: '#111827' }).toBuffer();
mkdirSync('docs/proof', { recursive: true });
const full = await sharp({
  create: { width: 1600, height: 900, channels: 3, background: '#111827' },
})
  .composite([
    { input: left, left: 5, top: 5 },
    { input: right, left: 805, top: 5 },
    { input: caption(1600, 100, 34), left: 0, top: 800 },
  ])
  .png()
  .toBuffer();
await sharp(full).toFile('docs/proof/before-after.png');
// Cover: the same layout at 1200×630, so nothing is cropped.
await sharp({ create: { width: 1200, height: 630, channels: 3, background: '#111827' } })
  .composite([
    { input: await half(left, 555), left: 22, top: 4 },
    { input: await half(right, 555), left: 623, top: 4 },
    { input: caption(1200, 70, 28), left: 0, top: 560 },
  ])
  .png()
  .toFile('docs/proof/cover.png');
console.log('docs/proof/before-after.png, docs/proof/cover.png');
