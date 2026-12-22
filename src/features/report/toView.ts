import { weekday, type SavedStats } from '../../lib/stats';
import type { ReportData } from './ReportView';

const shortDate = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

/** A saved report (the parent's own, or a shared one) as the page shows it. Undefined if its stats can't be read. */
export function toView(
  report: { stats?: unknown; coachNote?: string | null },
  childName: string,
): ReportData | undefined {
  try {
    const s: SavedStats =
      typeof report.stats === 'string' ? JSON.parse(report.stats) : (report.stats as SavedStats);
    return {
      childName: childName.trim().split(/\s+/)[0],
      period: `${shortDate(s.start)} – ${shortDate(s.end)}`,
      total: s.total,
      previousTotal: s.previousTotal || undefined,
      newWords: s.newWords,
      uniqueWords: s.uniqueWords,
      sentences: s.sentences,
      longestSentence: s.longestSentence,
      daily: s.daily.map((d) => ({ day: weekday(d.date), count: d.count })),
      timeOfDay: [
        { part: 'Morning', count: s.timeOfDay.morning },
        { part: 'Afternoon', count: s.timeOfDay.afternoon },
        { part: 'Evening', count: s.timeOfDay.evening },
      ],
      topWords: s.topWords,
      unused: s.unused,
      coachNote: report.coachNote ?? '',
    };
  } catch {
    return undefined;
  }
}
