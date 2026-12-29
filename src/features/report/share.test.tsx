import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReportView, type ReportData } from './ReportView';
import { canShare, reportSummary, shareReport, whatsAppLink } from './share';

const data: ReportData = {
  childName: 'Arjun Rao',
  period: '6 Jan – 12 Jan',
  total: 214,
  newWords: 11,
  uniqueWords: 18,
  sentences: 17,
  longestSentence: 3,
  daily: [{ day: 'Mon', count: 214 }],
  timeOfDay: [
    { part: 'Morning', count: 96 },
    { part: 'Afternoon', count: 71 },
    { part: 'Evening', count: 47 },
  ],
  topWords: [],
  coachNote: '',
};

afterEach(() => vi.unstubAllGlobals());

describe('reportSummary', () => {
  it('says the week, new words, longest sentence and time of day, by first name only', () => {
    expect(reportSummary(data)).toBe(
      [
        "Arjun's week on Bol (6 Jan – 12 Jan)",
        'New words: 11',
        'Longest sentence: 3 cards',
        'Time of day: morning 96, afternoon 71, evening 47',
      ].join('\n'),
    );
  });

  it('adds a therapist link only when the report has one', () => {
    expect(reportSummary(data)).not.toContain('http');
    expect(reportSummary({ ...data, shareLink: 'https://example.test/s/1' })).toMatch(
      /Board and report: https:\/\/example\.test\/s\/1$/,
    );
  });

  it('copes with one card and no dates', () => {
    const text = reportSummary({ ...data, period: undefined, longestSentence: 1 });
    expect(text).toContain("Arjun's week on Bol\n");
    expect(text).toContain('Longest sentence: 1 card\n');
  });
});

describe('Share report button', () => {
  const html = (allowShare?: boolean) =>
    renderToStaticMarkup(<ReportView data={data} allowShare={allowShare} />);

  it('shows beside Print when the phone can share', () => {
    vi.stubGlobal('navigator', { share: vi.fn() });
    expect(canShare()).toBe(true);
    expect(html()).toContain('Share report');
    expect(html()).toContain('Print or save as PDF');
  });

  it('is hidden, and Print stays, when the browser cannot share', () => {
    vi.stubGlobal('navigator', {});
    expect(canShare()).toBe(false);
    expect(html()).not.toContain('Share report');
    expect(html()).toContain('Print or save as PDF');
  });

  it('is hidden where sharing is not allowed, such as a therapist view', () => {
    vi.stubGlobal('navigator', { share: vi.fn() });
    expect(html(false)).not.toContain('Share report');
  });
});

describe('Share on WhatsApp', () => {
  const html = (allowShare?: boolean) =>
    renderToStaticMarkup(<ReportView data={data} allowShare={allowShare} />);

  it('opens WhatsApp with exactly the summary typed, and names no number', () => {
    const url = new URL(whatsAppLink({ ...data, childName: 'मुन्नी' }));
    expect(url.origin + url.pathname).toBe('https://wa.me/');
    expect([...url.searchParams.keys()]).toEqual(['text']);
    expect(url.searchParams.get('text')).toBe(reportSummary({ ...data, childName: 'मुन्नी' }));
  });

  it('is offered even where the browser has no share sheet', () => {
    vi.stubGlobal('navigator', {});
    expect(html()).toContain('Share on WhatsApp');
    expect(html()).toContain('rel="noopener noreferrer"');
    expect(html()).toContain('<svg aria-hidden="true"'); // The icon adds nothing to the spoken name.
  });

  it('is hidden on a therapist view', () => {
    expect(html(false)).not.toContain('wa.me');
  });
});

describe('shareReport', () => {
  const failing = (name: string) => {
    const error = Object.assign(new Error(name), { name });
    vi.stubGlobal('navigator', { share: vi.fn().mockRejectedValue(error) });
  };

  it('hands the summary to the share sheet', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { share });
    await expect(shareReport(data)).resolves.toBe(true);
    expect(share).toHaveBeenCalledWith({ title: 'Bol weekly report', text: reportSummary(data) });
  });

  it('stays quiet when the person closes the share sheet', async () => {
    failing('AbortError');
    await expect(shareReport(data)).resolves.toBe(true);
  });

  it('reports a real failure', async () => {
    failing('NotAllowedError');
    await expect(shareReport(data)).resolves.toBe(false);
  });
});
