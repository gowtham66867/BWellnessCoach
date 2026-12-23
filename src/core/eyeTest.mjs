/**
 * Yearly eye-test reminder. The user says when their last test was; the date
 * stays on the phone. Nothing is booked or sent.
 */
export const EYE_TEST_MONTHS = 12;
export const STORE_LOCATOR_URL = 'https://www.lenskart.com/stores';
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** "March 2026", "in june", "3 months ago", "last year" → { year, month } (month 0-11). */
export function parseEyeTestDate(text, now = new Date()) {
  const t = String(text || '').toLowerCase();
  const ago = t.match(/(\d+)\s*(month|year)s?\s*ago/);
  if (ago) {
    const d = new Date(now.getFullYear(), now.getMonth() - Number(ago[1]) * (ago[2] === 'year' ? 12 : 1), 1);
    return { year: d.getFullYear(), month: d.getMonth() };
  }
  if (/\blast year\b/.test(t)) return { year: now.getFullYear() - 1, month: now.getMonth() };
  if (/\bthis month\b|\btoday\b|\bjust now\b/.test(t)) return { year: now.getFullYear(), month: now.getMonth() };
  const m = t.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b(?:\s*,?\s*(20\d\d))?/);
  const y = t.match(/\b(20\d\d)\b/);
  if (m) {
    const month = MONTHS.indexOf(m[1]);
    let year = m[2] ? Number(m[2]) : y ? Number(y[1]) : now.getFullYear();
    if (!m[2] && !y && month > now.getMonth()) year -= 1; // "in October" said in March means last October
    return { year, month };
  }
  if (y) return { year: Number(y[1]), month: 0, monthUnknown: true };
  return null;
}

export function eyeTestStatus(last, now = new Date()) {
  if (!last) return { known: false };
  const due = new Date(last.year, last.month + EYE_TEST_MONTHS, 1);
  const monthsLeft = (due.getFullYear() - now.getFullYear()) * 12 + (due.getMonth() - now.getMonth());
  const label = (d) => d.toLocaleString('en-IN', { month: 'long', year: 'numeric' });
  return { known: true, lastLabel: label(new Date(last.year, last.month, 1)), dueLabel: label(due), monthsLeft, overdue: monthsLeft < 0, dueSoon: monthsLeft >= 0 && monthsLeft <= 1 };
}

export function eyeTestReply(status) {
  if (!status.known) return "You haven't told me when your last eye test was. Tell me, for example: My last eye test was in March 2026.";
  const when = status.overdue
    ? `Your yearly eye test was due in ${status.dueLabel}, so it is overdue.`
    : status.dueSoon
    ? `Your yearly eye test is due in ${status.dueLabel}, which is soon.`
    : `Your next yearly eye test is due in ${status.dueLabel}.`;
  const nudge = status.overdue || status.dueSoon ? ' Lenskart stores offer a free eye test. You can find one near you in the Lenskart store locator.' : '';
  return `${when} Your last test was in ${status.lastLabel}.${nudge}`;
}
