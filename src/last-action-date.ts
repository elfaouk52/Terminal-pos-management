import type { Event } from './engine';

export const recentPeriods = { day: 1, week: 7, month: 30 } as const;
export type ActionPeriod = 'all' | keyof typeof recentPeriods | 'custom';
export type DateRange = { from: number; to: number };

function riyadhTime(value: string) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value)) return NaN;
  return Date.parse(value + ':00+03:00');
}

export function actionDateRange(period: ActionPeriod, from: string, to: string, now: number): DateRange | null {
  if (period === 'all') return null;
  if (period !== 'custom') return { from: now - recentPeriods[period] * 86_400_000, to: now };
  const start = riyadhTime(from);
  const end = riyadhTime(to);
  return start <= end ? { from: start, to: end + 59_999 } : null;
}

export function latestEventTimes(events: Pick<Event, 'device' | 'at'>[]) {
  const times = new Map<string, number>();
  for (const event of events) {
    const time = Date.parse(event.at);
    if (time > (times.get(event.device) ?? -Infinity)) times.set(event.device, time);
  }
  return times;
}

export function matchesActionDate(range: DateRange | null, eventTime: number | undefined, updated: string) {
  if (!range) return true;
  const updatedTime = Date.parse(updated);
  const lastAction = Math.max(eventTime ?? -Infinity, Number.isNaN(updatedTime) ? -Infinity : updatedTime);
  return lastAction >= range.from && lastAction <= range.to;
}
