import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BoardGrid, type TileCard } from './BoardGrid';

const card = (id: string, row: number, col: number, isCore = false): TileCard => ({
  id,
  label: id,
  language: 'en',
  category: 'things',
  imageKey: isCore ? 'builtin:more' : `media/x/${id}`,
  gridRow: row,
  gridCol: col,
  isCore,
});
// Deliberately out of reading order, with a gap, so a re-sort would show.
const cards = [card('more', 0, 0, true), card('tv', 1, 2), card('water', 0, 1), card('milk', 2, 0)];

const html = (glowIds?: ReadonlySet<string>) =>
  renderToStaticMarkup(
    <BoardGrid cards={cards} columns={3} rows={3} images={{}} onTap={() => {}} glowIds={glowIds} />,
  );
const order = (markup: string) => [...markup.matchAll(/aria-label="([^"]+)"/g)].map((m) => m[1]);

describe('BoardGrid at 2 × 2', () => {
  const two = renderToStaticMarkup(
    <BoardGrid
      cards={[card('more', 0, 0, true), card('cup', 1, 0), card('tv', 0, 1)]}
      columns={2}
      rows={2}
      images={{}}
      onTap={() => {}}
    />,
  );
  const button = (name: string) =>
    new RegExp(`<button[^>]*aria-label="${name}"[\\s\\S]*?</button>`).exec(two)![0];

  it('keeps each card in its cell, two to a row', () => {
    const picture = two.slice(two.indexOf('aria-label="Picture cards"'));
    expect(picture).toContain('repeat(2, minmax(0, 1fr))');
    expect(order(picture)).toEqual(['Picture cards', 'tv', 'cup']);
    expect(picture.match(/border-dashed/g)).toHaveLength(2);
  });

  it('gives picture cards extra-large words and leaves the core row as it was', () => {
    expect(button('tv')).toContain('sm:text-5xl');
    expect(button('cup')).toContain('sm:text-5xl');
    expect(button('more')).not.toContain('sm:text-5xl');
    expect(html()).not.toContain('sm:text-5xl');
  });
});

describe('BoardGrid glow', () => {
  it('lights up only the chosen cards', () => {
    const glowing = [...html(new Set(['water', 'tv'])).matchAll(/<button[^>]*>/g)]
      .map((m) => m[0])
      .filter((tag) => tag.includes('rgba(251,191,36'))
      .map((tag) => /aria-label="([^"]+)"/.exec(tag)![1]);
    expect(glowing).toEqual(['water', 'tv']);
    expect(html()).not.toContain('rgba(251,191,36');
  });

  it('never moves a card', () => {
    const plain = order(html());
    expect(order(html(new Set(['milk'])))).toEqual(plain);
    expect(order(html(new Set(['more', 'tv', 'water'])))).toEqual(plain);
    expect(plain).toEqual(['Core words', 'more', 'Picture cards', 'water', 'tv', 'milk']);
  });
});
