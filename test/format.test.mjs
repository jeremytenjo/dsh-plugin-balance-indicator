import {test} from 'node:test';
import assert from 'node:assert/strict';
import {formatWallet, money, resetCountdown, rowValue, windowLabel, windowsOf} from '../src/format.js';

test('collapses the tightest window to a percentage', () => {
  const entry = {status: 'ready', buckets: [{windows: [{durationMinutes: 300, remainingPercent: 68}, {durationMinutes: 10080, remainingPercent: 41}]}]};
  assert.equal(rowValue('openai', entry), '41%');
  assert.equal(windowsOf(entry).length, 2);
});

test('formats wallet balances and status text', () => {
  assert.equal(rowValue('deepseek', {status: 'ready', wallets: [{currency: 'USD', balance: '0.6726415510000000'}]}), '$0.67');
  assert.equal(rowValue('deepseek', {status: 'ready', wallets: [{currency: 'CNY', balance: '12.3'}]}), '¥12.30');
  assert.equal(money([{currency: 'CNY', balance: '5'}]), '¥5.00');
  assert.equal(rowValue('claude', {status: 'expired'}), 'Sign in');
  assert.equal(rowValue('claude', {status: 'unavailable'}), 'Unavailable');
  assert.equal(rowValue('claude', {status: 'loading'}), '…');
});

test('labels windows and reset countdowns', () => {
  assert.equal(windowLabel({durationMinutes: 300}), '5-hour');
  assert.equal(windowLabel({durationMinutes: 10080}), 'Weekly');
  assert.equal(windowLabel({durationMinutes: 10080, label: 'Opus'}), 'Opus');
  assert.equal(resetCountdown(1_800_000_000, 1_800_000_000_000), 'Resetting soon');
  assert.equal(resetCountdown(Math.floor(1_800_000_000_000 / 1000) + 3660, 1_800_000_000_000), 'Resets in 1h 1m');
});

test('formats a single wallet with two decimals', () => {
  assert.equal(formatWallet('USD', '0.4673794090000000'), '$0.47');
  assert.equal(formatWallet('CNY', '12'), '¥12.00');
  assert.equal(formatWallet('USD', 'n/a'), '$n/a');
});
