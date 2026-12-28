import type { ReportData } from './ReportView';

/** A short plain-text week for the phone's share sheet (WhatsApp, email, messages). */
export function reportSummary(data: ReportData) {
  const name = data.childName.trim().split(/\s+/)[0];
  return [
    `${name}'s week on Bol${data.period ? ` (${data.period})` : ''}`,
    `New words: ${data.newWords}`,
    `Longest sentence: ${data.longestSentence} ${data.longestSentence === 1 ? 'card' : 'cards'}`,
    `Time of day: ${data.timeOfDay.map((t) => `${t.part.toLowerCase()} ${t.count}`).join(', ')}`,
    ...(data.shareLink ? [`Board and report: ${data.shareLink}`] : []),
  ].join('\n');
}

/**
 * Opens WhatsApp with the summary already typed, also where there is no share sheet. The person
 * still picks the chat and presses send.
 */
export const whatsAppLink = (data: ReportData) =>
  `https://wa.me/?text=${encodeURIComponent(reportSummary(data))}`;

export const canShare = () =>
  typeof navigator !== 'undefined' && typeof navigator.share === 'function';

/** False only for a real failure: closing the share sheet without sending is not one. */
export async function shareReport(data: ReportData) {
  try {
    await navigator.share({ title: 'Bol weekly report', text: reportSummary(data) });
    return true;
  } catch (e) {
    return (e as Error | undefined)?.name === 'AbortError';
  }
}
