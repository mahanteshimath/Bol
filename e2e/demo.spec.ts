import { expect, test } from '@playwright/test';

type Counted = { started: number };

/**
 * A stranger's first minute: open the site, try the demo, speak a sentence, watch the scene
 * walkthrough, read the sample report, and never leave the site's own origin (no Data API, auth, S3, Bedrock).
 */
test('the demo works logged out and makes no backend or AI calls', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const outside: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith(origin) && !/^(data|blob):/.test(r.url())) outside.push(r.url());
  });
  // Counts sounds played from memory (the board's own recordings), not the phone's built-in voice.
  await page.addInitScript(() => {
    const w = window as unknown as Counted;
    w.started = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      w.started++;
      return start.apply(this, args);
    };
  });

  await page.goto('/');
  await page.getByRole('link', { name: 'Try the demo' }).click();
  await expect(
    page.getByText(
      'This is a demo with sample data. Sign in to build a board for the person you care for.',
    ),
  ).toBeVisible();
  await page.waitForLoadState('networkidle'); // Every voice is decoded before the first tap.

  // A three-card sentence: three taps, then Speak says all three again.
  for (const word of [/I want/, /water/, /banana/])
    await page.getByRole('button', { name: word }).first().click();
  await expect(page.getByRole('list', { name: 'Sentence' }).getByRole('listitem')).toHaveCount(3);
  await page.getByRole('button', { name: 'Speak', exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as Counted).started))
    .toBeGreaterThanOrEqual(6);

  // The scripted scene walkthrough puts four new cards in the free spaces.
  await page.getByRole('link', { name: 'Snap a scene' }).click();
  await page.getByRole('button', { name: 'Find the things in this photo' }).click();
  await expect(
    page.getByRole('list', { name: 'Suggested cards' }).getByRole('listitem'),
  ).toHaveCount(4);
  await page.getByRole('button', { name: /^Add 4 cards/ }).click();
  await page.getByRole('link', { name: 'Open the board' }).click();
  for (const word of ['pancake', 'pitcher', 'hot chocolate', 'fork'])
    await expect(page.getByRole('button', { name: new RegExp(word) })).toBeVisible();

  await page.getByRole('link', { name: 'Weekly report' }).click();
  await expect(page.getByText('This week Arjun communicated 214 times')).toBeVisible();

  expect(outside).toEqual([]);
});

/** Someone who can't tap: one switch (any key) walks the board, and quick needs and HELP are there. */
test('switch scanning picks a quick need with two presses', async ({ page }) => {
  await page.goto('/demo?scan=3000&needs=1&help=1&big=1');
  const needs = page.getByRole('group', { name: 'Quick needs' });
  await expect(needs.getByRole('button')).toHaveCount(8);
  await expect(page.getByRole('button', { name: /HELP/ })).toBeVisible();
  // The first row is lit; the first press enters it, the second picks its first card.
  await expect(needs.getByRole('button').first()).toHaveClass(/scan-on/);
  await page.keyboard.press('Space');
  await page.keyboard.press('Space');
  await expect(page.getByRole('list', { name: 'Sentence' }).getByRole('listitem')).toHaveCount(1);
  // After a pick, scanning starts again at the top row, which now has Speak in it.
  await expect(page.getByRole('button', { name: 'Speak', exact: true })).toHaveClass(/scan-on/);
  // A tap anywhere is the switch too, so it never picks the card under the finger by itself.
  await page.getByRole('button', { name: /water/ }).last().click();
  await expect(page.getByRole('list', { name: 'Sentence' }).getByRole('listitem')).toHaveCount(1);
});

/**
 * First load shows Hindi (Devanagari) with the English word under it, as in docs/illustrations/
 * bol-before-after.png, and still requests nothing from outside the site's own origin.
 * One tap on a language button relabels the board, also with no request.
 */
test('the demo opens with Hindi + English labels and switches language with no outside requests', async ({
  page,
  baseURL,
}) => {
  const origin = new URL(baseURL!).origin;
  const outside: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith(origin) && !/^(data|blob):/.test(r.url())) outside.push(r.url());
  });
  await page.goto('/demo');
  await page.waitForLoadState('networkidle');
  const water = page.getByRole('button', { name: 'पानी water' });
  await expect(water).toBeVisible();
  await expect(water).toContainText(/[\u0900-\u097F]/); // Devanagari
  await expect(water).toContainText('water');
  await expect(page.getByRole('button', { name: 'मुझे चाहिए I want' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hindi + English' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const seen = new Map([
    ['Kannada', { name: 'ನೀರು water', script: /[\u0C80-\u0CFF]/ }],
    ['Tamil', { name: 'தண்ணீர் water', script: /[\u0B80-\u0BFF]/ }],
    ['Telugu', { name: 'నీళ్లు water', script: /[\u0C00-\u0C7F]/ }],
    ['Marathi', { name: 'पाणी water', script: /[\u0900-\u097F]/ }],
  ]);
  for (const [language, { name, script }] of seen) {
    await page.getByRole('button', { name: language, exact: true }).click();
    const tile = page.getByRole('button', { name });
    await expect(tile).toBeVisible();
    await expect(tile).toContainText(script);
  }
  await page.getByRole('button', { name: 'English only' }).click();
  await expect(page.getByRole('button', { name: 'water', exact: true })).toBeVisible();
  // Reloading a language link works from the SPA rewrite, and back to the default.
  await page.goto('/demo?lang=kn');
  await expect(page.getByRole('button', { name: 'ನೀರು water' })).toBeVisible();
  await page.goto('/demo');
  await expect(page.getByRole('button', { name: 'पानी water' })).toBeVisible();
  expect(outside).toEqual([]);
});
