import { expect, test } from '@playwright/test';

type Counted = { started: number };

/**
 * A stranger's first minute: open the site, try the demo, speak a sentence, watch the scene
 * walkthrough, read the sample report, and never leave the site's own origin (no AppSync, Cognito, S3, Bedrock).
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
    page.getByText("This is a demo with sample data. Sign in to build your child's own board."),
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
