/**
 * docs/illustrations/bol-before-after.png (1600×900, palette PNG): the article's before/after.
 *   left   "A stock-symbol board": a generic 3×4 grid of Twemoji symbols (CC-BY 4.0) with English-only
 *          labels, drawn here at the same phone width as the right side
 *   right  "Bol, from one photo": a real screenshot of the live /demo board in Hindi, phone viewport,
 *          after clicking through /demo/snap (Find the things → Add 4 cards → Open the board).
 *          Nothing is routed or mocked; the cards are what /demo already ships for its CC0
 *          breakfast photo.
 * An earlier version of this script made docs/proof/before-after.png and docs/proof/cover.png
 * (commit c7f6231); those files are unchanged.
 *
 *   npx tsx scripts/capture-before-after.ts [https://preview-hyw5--bol.amplify.app]
 */
import { mkdirSync, statSync } from 'node:fs';
import { chromium, type Locator } from '@playwright/test';
import sharp from 'sharp';

const SITE = (process.argv[2] ?? 'https://preview-hyw5--bol.amplify.app').replace(/\/+$/, '');
const OUT = 'docs/illustrations/bol-before-after.png';
const CAPTION =
  'Left: Twemoji (CC-BY 4.0). Right: real Bol screenshot, /demo, 23 Dec 2026. Breakfast photo: CC0, Wikimedia Commons.';
const PHONE = { width: 412, height: 915 };
const STOCK: [string, string][] = [
  ['yes', '1f44d'],
  ['no', '1f44e'],
  ['more', '2795'],
  ['stop', '270b'],
  ['help', '1f198'],
  ['eat', '1f37d'],
  ['drink', '1f964'],
  ['pancake', '1f95e'],
  ['jug', '1fad7'],
  ['hot drink', '2615'],
  ['fork', '1f374'],
  ['all done', '1f3c1'],
];

const svgs = await Promise.all(
  STOCK.map(async ([label, code]) => {
    const res = await fetch(
      `https://raw.githubusercontent.com/jdecked/twemoji/main/assets/svg/${code}.svg`,
    );
    if (!res.ok) throw new Error(`Twemoji ${code} (${label}): ${res.status}`);
    return `data:image/svg+xml;base64,${Buffer.from(await res.text()).toString('base64')}`;
  }),
);
const stockHtml = `<!doctype html><html><body style="margin:0;background:#f8fafc;font-family:Segoe UI,Arial,sans-serif">
<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;padding:14px">
${STOCK.map(
  ([label], i) =>
    `<div style="background:#fff;border:3px solid #cbd5e1;border-radius:14px;padding:10px;text-align:center">
<img src="${svgs[i]}" style="width:72px;height:72px"><div style="font-size:20px;font-weight:700;margin-top:6px">${label}</div></div>`,
).join('')}
</div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: PHONE, deviceScaleFactor: 2 });

await page.setContent(stockHtml);
const left = await page.locator('body > div').screenshot();

await page.goto(`${SITE}/demo/snap`);
await page.getByRole('button', { name: 'Find the things in this photo' }).click();
await page.getByRole('button', { name: /^Add \d+ cards? to/ }).click();
await page.getByRole('link', { name: 'Open the board' }).click();
// The phone screen from the sentence bar down to the last photo card (the demo's banner and tabs
// sit above it), so the four new cards are in frame.
const demo = await (await fetch(`${SITE}/demo/demo-board.json`)).json();
const sceneCards = demo.scene.cards.map((c: { labelLocal: string }) =>
  page.getByRole('button', { name: c.labelLocal }).first(),
);
await sceneCards[0].waitFor();
await page.waitForLoadState('networkidle');
const top = (await page.getByRole('button', { name: 'Speak' }).boundingBox())!.y - 10;
const bottom = Math.max(
  ...(await Promise.all(
    sceneCards.map(async (c: Locator) => {
      const b = (await c.boundingBox())!;
      return b.y + b.height;
    }),
  )),
);
const right = await page.screenshot({
  fullPage: true,
  clip: { x: 0, y: top, width: PHONE.width, height: bottom + 10 - top },
});
await browser.close();

// Each side fits a 790×730 panel under its title.
const panel = (png: Buffer) =>
  sharp(png).resize(790, 730, { fit: 'contain', background: '#111827' }).toBuffer();
const text = (w: number, h: number, size: number, s: string, weight = 400) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><text x="${w / 2}" y="${h * 0.68}" font-family="Segoe UI, Arial, sans-serif" font-size="${size}" font-weight="${weight}" fill="#fff" text-anchor="middle">${s.replace(/&/g, '&amp;')}</text></svg>`,
  );

mkdirSync('docs/illustrations', { recursive: true });
await sharp({ create: { width: 1600, height: 900, channels: 3, background: '#111827' } })
  .composite([
    { input: text(790, 70, 36, 'A stock-symbol board', 700), left: 5, top: 0 },
    { input: text(790, 70, 36, 'Bol, from one photo', 700), left: 805, top: 0 },
    { input: await panel(left), left: 5, top: 70 },
    { input: await panel(right), left: 805, top: 70 },
    { input: text(1600, 100, 22, CAPTION), left: 0, top: 800 },
  ])
  .png({ palette: true, colors: 256, effort: 10 })
  .toFile(OUT);
console.log(OUT, `${Math.round(statSync(OUT).size / 1024)} KB`);
