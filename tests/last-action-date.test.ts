import assert from 'node:assert/strict';
import { test } from 'node:test';
import { actionDateRange, latestEventTimes, matchesActionDate } from '../src/last-action-date';

const now = Date.parse('2026-11-23T10:00:00Z');

test('relative date filters use rolling 24-hour, 7-day, and 30-day windows', () => {
  assert.equal(actionDateRange('day', '', '', now)?.from, Date.parse('2026-11-22T10:00:00Z'));
  assert.equal(actionDateRange('week', '', '', now)?.from, Date.parse('2026-11-16T10:00:00Z'));
  assert.equal(actionDateRange('month', '', '', now)?.from, Date.parse('2026-10-24T10:00:00Z'));
  assert.equal(actionDateRange('all', '', '', now), null);
});

test('custom range uses Riyadh time and includes the entire final minute', () => {
  const range = actionDateRange('custom', '2026-11-23T09:00', '2026-11-23T10:00', now);
  assert.equal(matchesActionDate(range, undefined, '2026-11-23T06:00:00Z'), true);
  assert.equal(matchesActionDate(range, undefined, '2026-11-23T07:00:59Z'), true);
  assert.equal(matchesActionDate(range, undefined, '2026-11-23T07:01:00Z'), false);
  assert.equal(actionDateRange('custom', '2026-11-23T11:00', '2026-11-23T10:00', now), null);
  assert.equal(actionDateRange('custom', '', '2026-11-23T10:00', now), null);
});

test('only the latest event or device update determines whether the device matches', () => {
  const recentEvent = '2026-11-23T08:00:00Z';
  const olderEvent = '2026-11-14T08:00:00Z';
  const latest = latestEventTimes([
    { device: 'a', at: olderEvent },
    { device: 'a', at: recentEvent },
    { device: 'a', at: 'invalid' },
    { device: 'b', at: olderEvent },
  ]);
  assert.equal(latest.get('a'), Date.parse(recentEvent));
  const range = actionDateRange('day', '', '', now);
  assert.equal(matchesActionDate(range, latest.get('a'), olderEvent), true);
  assert.equal(matchesActionDate(range, latest.get('b'), 'invalid'), false);
  assert.equal(matchesActionDate(range, undefined, recentEvent), true);
  assert.equal(matchesActionDate(range, latest.get('a'), '2026-11-23T10:00:01Z'), false);
});
