import { useOutletContext } from 'react-router-dom';
import type { Box } from '../../lib/media';
import type { TileCard } from '../board/BoardGrid';
import type { ReportData } from '../report/ReportView';

export type DemoCard = TileCard & { audio: string };
export type SceneCard = {
  id: string;
  label: string;
  labelLocal: string;
  category: 'things';
  box: Box;
  imageKey: string;
  audio: string;
};

type Raw = {
  child: { name: string; language: string };
  grid: { columns: number; rows: number };
  cards: Omit<DemoCard, 'language'>[];
  scene: { photo: string; cards: SceneCard[] };
  report: ReportData;
};

export type DemoData = {
  childName: string;
  grid: { columns: number; rows: number };
  cards: DemoCard[];
  scene: { photo: string; cards: SceneCard[] };
  report: ReportData;
  /** Picture URL for every imageKey, including the scene cards' (they join the board later). */
  images: Record<string, string>;
  /** Audio file for every card id. */
  audio: Record<string, string>;
  language: string;
};

export type DemoContext = DemoData & {
  /** Things done on this page, in memory only: closing the tab forgets them. */
  usage: { taps: number; sentences: number };
  count: (what: 'tap' | 'sentence') => void;
  /** Puts scene cards in the next free cells; returns how many were new. */
  addScene: (picked: readonly SceneCard[]) => number;
  reset: () => void;
};

export const useDemo = () => useOutletContext<DemoContext>();

const url = (path: string) => `/demo/${path}`;

/** Static files only (public/demo): the demo never talks to AWS. */
export async function loadDemo(): Promise<DemoData> {
  const res = await fetch(url('demo-board.json'));
  if (!res.ok) throw new Error('demo-board.json');
  const raw: Raw = await res.json();
  const language = raw.child.language;
  const images: Record<string, string> = {};
  const audio: Record<string, string> = {};
  for (const c of [...raw.cards, ...raw.scene.cards]) {
    images[c.imageKey] = url(c.imageKey);
    audio[c.id] = url(c.audio);
  }
  return {
    childName: raw.child.name,
    grid: raw.grid,
    cards: raw.cards.map((c) => ({ ...c, language })),
    scene: { photo: url(raw.scene.photo), cards: raw.scene.cards },
    report: raw.report,
    images,
    audio,
    language,
  };
}
