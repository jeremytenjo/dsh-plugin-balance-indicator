export const CURRENCY_SYMBOLS = {USD: '$', CNY: '¥', EUR: '€', GBP: '£'};

export function windowsOf(entry) {
  return entry?.buckets?.flatMap((bucket) => bucket.windows || []) || [];
}

export function windowLabel(window) {
  if (window.label) return window.label;
  const minutes = window.durationMinutes;
  if (minutes === 10080) return 'Weekly';
  if (minutes === 300) return '5-hour';
  if (minutes % 1440 === 0) return `${minutes / 1440}-day`;
  if (minutes % 60 === 0) return `${minutes / 60}-hour`;
  return `${minutes}-minute`;
}

export function formatWallet(currency, balance) {
  const amount = Number(balance);
  const symbol = CURRENCY_SYMBOLS[currency] ?? '';
  return Number.isFinite(amount) ? `${symbol}${amount.toFixed(2)}` : `${symbol}${balance}`;
}

export function money(wallets) {
  const wallet = wallets?.find((item) => item.currency === 'USD') || wallets?.[0];
  return wallet ? formatWallet(wallet.currency, wallet.balance) : '—';
}

export function rowValue(id, entry) {
  if (!entry || entry.status === 'loading') return '…';
  if (entry.status === 'ready') {
    if (id === 'deepseek') return money(entry.wallets);
    const windows = windowsOf(entry);
    return windows.length ? `${Math.round(Math.min(...windows.map((window) => window.remainingPercent)))}%` : '—';
  }
  if (entry.status === 'signed-out' || entry.status === 'expired') return 'Sign in';
  return 'Unavailable';
}

export function resetCountdown(resetsAt, now = Date.now()) {
  const minutes = Math.max(0, Math.ceil((resetsAt * 1000 - now) / 60000));
  if (minutes === 0) return 'Resetting soon';
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  return 'Resets in ' + [days ? `${days}d` : null, hours ? `${hours}h` : null, mins ? `${mins}m` : null]
    .filter(Boolean).join(' ');
}
