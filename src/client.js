/**
 * Browser half of the DeepSeek balance indicator.
 *
 * Registers one action in the left sidebar footer beside the account row. The
 * balance is a TanStack Query cache entry: it reads the loopback balance
 * route, polls on a slow interval, refreshes on focus and reconnect, and
 * exposes a manual refresh button beside the amount. Selecting the amount
 * opens the Platform usage page.
 *
 * The sidebar footer is one row shared with the shipped Plugins launcher, so
 * the action is a compact pill and renders only while the sidebar is wide.
 *
 * This file is the source; `scripts/build-client.mjs` bundles it into the
 * plugin's `client.js` so the page can load it through the module loader.
 */

import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import * as React from 'react';

const h = React.createElement;

const NS = 'deepseek-balance-indicator';
const ROUTE = '/__dsh/deepseek-balance';
const QUERY_ROOT = ['dsh-balance-indicator', 'balance'];
const POLL_MS = 60_000;
const STALE_MS = 20_000;
const GC_MS = 5 * 60_000;
const USAGE_FALLBACK = 'https://platform.deepseek.com/usage';

const EN = {
  loading: 'Balance…',
  loadingTitle: 'Reading your DeepSeek Platform balance…',
  signedOut: 'Sign in',
  signedOutTitle: 'Sign in to DeepSeek in Settings → Account to see your remaining balance.',
  signedOutAria: 'DeepSeek balance unavailable: not signed in.',
  failed: 'Balance unavailable',
  failedShort: 'Unavailable',
  failedTitle: 'Could not read your DeepSeek balance. Select to retry.',
  failedAria: 'DeepSeek balance unavailable. Select to retry.',
  label: 'DeepSeek balance',
  bonus: 'Bonus balance',
  empty: '—',
  updated: 'Updated {time}',
  openUsage: 'Select to open platform.deepseek.com/usage.',
  readyAria: 'DeepSeek balance {amount}. Select to open usage in a new tab.',
  refresh: 'Refresh balance',
  refreshing: 'Refreshing balance…',
};

const ZH = {
  loading: '余额…',
  loadingTitle: '正在读取 DeepSeek 平台余额…',
  signedOut: '未登录',
  signedOutTitle: '在“设置 → 账户”中登录 DeepSeek 后即可查看剩余余额。',
  signedOutAria: 'DeepSeek 余额不可用：尚未登录。',
  failed: '余额不可用',
  failedShort: '不可用',
  failedTitle: '无法读取 DeepSeek 余额。点击重试。',
  failedAria: 'DeepSeek 余额不可用。点击重试。',
  label: 'DeepSeek 余额',
  bonus: '赠送余额',
  empty: '—',
  updated: '更新于 {time}',
  openUsage: '点击打开 platform.deepseek.com/usage。',
  readyAria: 'DeepSeek 余额 {amount}。点击在新标签页中打开用量页面。',
  refresh: '刷新余额',
  refreshing: '正在刷新余额…',
};

const STYLES = `
.dsh-balance-seat {
  box-sizing: border-box;
  display: flex;
  flex: none;
  align-items: center;
  gap: 2px;
  min-width: 0;
  max-width: 100%;
  height: 42px;
  margin: 8px 0 0;
}
.dsh-balance-pill {
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  max-width: 100%;
  height: 42px;
  margin: 0;
  padding: 0 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #b4b4b4);
  font: inherit;
  font-size: 14px;
  line-height: 20px;
  white-space: nowrap;
}
.dsh-balance-pill svg {
  flex: none;
  width: 16px;
  height: 16px;
  color: var(--dsw-alias-label-tertiary);
}
button.dsh-balance-pill {
  cursor: pointer;
}
button.dsh-balance-pill:hover {
  background: transparent;
}
button.dsh-balance-pill:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 1px;
}
.dsh-balance-pill[data-phase='signed-out'],
.dsh-balance-pill[data-phase='loading'],
.dsh-balance-pill[data-phase='failed'] {
  color: var(--dsw-alias-label-tertiary);
}
.dsh-balance-amount {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  font-variant-numeric: tabular-nums;
}
.dsh-balance-refresh {
  box-sizing: border-box;
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--dsw-alias-label-tertiary);
  cursor: pointer;
}
.dsh-balance-refresh:hover {
  background: transparent;
  color: var(--dsw-alias-label-primary);
}
.dsh-balance-refresh:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 1px;
}
.dsh-balance-refresh svg {
  flex: none;
  width: 16px;
  height: 16px;
}
.dsh-balance-refresh[data-spinning='true'] svg {
  animation: dsh-balance-spin 900ms linear infinite;
}
@keyframes dsh-balance-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
@media (prefers-reduced-motion: reduce) {
  .dsh-balance-refresh[data-spinning='true'] svg {
    animation: none;
  }
}
`;

function ensureStyles() {
  if (typeof document === 'undefined') return () => {};
  const style = document.createElement('style');
  style.dataset.dshDeepseekBalance = '';
  style.textContent = STYLES;
  document.head.appendChild(style);
  return () => {
    style.remove();
  };
}

function activeLocale(clientCtx) {
  try {
    const locale = clientCtx?.locale?.getSnapshot?.().active;
    if (typeof locale === 'string' && locale.length > 0) return locale;
  } catch {
    // Fall through to English when the locale service is unavailable.
  }
  return 'en';
}

function readClientVersion() {
  try {
    const version = window.__DSH_BOOT__?.release?.version;
    if (typeof version === 'string' && version.length > 0) return version;
  } catch {
    // Older shells have no boot manifest; the Host falls back to Electron.
  }
  return '';
}

function timezoneOffsetSeconds() {
  return -new Date().getTimezoneOffset() * 60;
}

function currencySymbol(currency) {
  if (currency === 'CNY') return '¥';
  if (currency === 'USD') return '$';
  return `${currency} `;
}

function formatAmount(wallet, lang) {
  const value = Number(wallet.balance);
  if (!Number.isFinite(value)) return `${wallet.balance} ${wallet.currency}`;
  let text;
  try {
    text = new Intl.NumberFormat(lang, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    text = value.toFixed(2);
  }
  return `${currencySymbol(wallet.currency)}${text}`;
}

function formatTime(at, lang) {
  try {
    return new Date(at).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' });
  } catch {
    return new Date(at).toLocaleTimeString();
  }
}

function walletList(data, key) {
  const list = data?.[key];
  if (!Array.isArray(list)) return [];
  return list.filter(
    (wallet) =>
      wallet !== null &&
      typeof wallet === 'object' &&
      typeof wallet.currency === 'string' &&
      typeof wallet.balance === 'string',
  );
}

function primaryWallet(data, lang) {
  const wallets = walletList(data, 'wallets');
  if (wallets.length === 0) return null;
  const preferred = /^zh/i.test(lang) ? 'CNY' : 'USD';
  return wallets.find((wallet) => wallet.currency === preferred) ?? wallets[0];
}

function tooltip(t, state, lang) {
  if (state.phase === 'loading') return t('loadingTitle');
  if (state.phase === 'signed-out') return t('signedOutTitle');
  if (state.phase !== 'ready') return t('failedTitle');
  const lines = [t('label')];
  for (const wallet of walletList(state.data, 'wallets')) {
    lines.push(`${formatAmount(wallet, lang)} ${wallet.currency}`);
  }
  const bonus = walletList(state.data, 'bonusWallets').filter((wallet) => Number(wallet.balance) > 0);
  if (bonus.length > 0) {
    lines.push(t('bonus'));
    for (const wallet of bonus) {
      lines.push(`${formatAmount(wallet, lang)} ${wallet.currency}`);
    }
  }
  if (typeof state.data?.fetchedAt === 'number') {
    lines.push(t('updated', { time: formatTime(state.data.fetchedAt, lang) }));
  }
  lines.push(t('openUsage'));
  return lines.join('\n');
}

async function requestBalance(signal, force, clientCtx) {
  const url = new URL(ROUTE, window.location.origin);
  url.searchParams.set('locale', activeLocale(clientCtx));
  url.searchParams.set('tz', String(timezoneOffsetSeconds()));
  const version = readClientVersion();
  if (version !== '') url.searchParams.set('v', version);
  if (force) url.searchParams.set('refresh', '1');
  const response = await fetch(url, {
    method: 'GET',
    headers: { accept: 'application/json' },
    credentials: 'same-origin',
    cache: 'no-store',
    signal,
  });
  let body;
  try {
    body = await response.json();
  } catch {
    throw new Error('The balance endpoint returned an unreadable response.');
  }
  if (!response.ok || body === null || body.ok !== true) {
    throw new Error('The balance request failed.');
  }
  return body;
}

function balancePhase(body) {
  return body?.status === 'ready' || body?.status === 'signed-out' ? body.status : 'failed';
}

/**
 * One cache entry per language and timezone. A successful response carrying a
 * `failed` status stays data (not an error) so the previous amount can keep
 * rendering while the Host retries on the next poll.
 */
function useBalanceQuery(clientCtx, lang, forceRef) {
  return useQuery({
    queryKey: [...QUERY_ROOT, lang, timezoneOffsetSeconds()],
    queryFn: ({ signal }) => {
      const force = forceRef.current;
      forceRef.current = false;
      return requestBalance(signal, force, clientCtx);
    },
    staleTime: STALE_MS,
    gcTime: GC_MS,
    refetchInterval: POLL_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: false,
    placeholderData: (previous) => previous,
  });
}

function DeepSeekIcon() {
 return h('svg',{viewBox:'145.467 11.5215 23.16 17.0435',fill:'currentColor',stroke:'none','aria-hidden':true,style:{width:22,height:22,color:'inherit'}},h('path',{d:"M168.384 12.9517C168.138 12.8317 168.033 13.0607 167.889 13.1767C167.84 13.2142 167.799 13.2632 167.757 13.3082C167.399 13.6912 166.98 13.9427 166.433 13.9127C165.632 13.8677 164.949 14.1192 164.345 14.7312C164.217 13.9767 163.79 13.5262 163.141 13.2372C162.802 13.0872 162.458 12.9367 162.22 12.6102C162.054 12.3776 162.009 12.1186 161.926 11.8631C161.873 11.7091 161.82 11.5516 161.643 11.5251C161.45 11.4951 161.375 11.6566 161.299 11.7916C160.997 12.3436 160.88 12.9517 160.892 13.5677C160.918 14.9532 161.503 16.0568 162.666 16.8418C162.798 16.9318 162.832 17.0218 162.79 17.1533C162.711 17.4238 162.617 17.6863 162.534 17.9568C162.481 18.1293 162.402 18.1673 162.217 18.0918C161.579 17.8253 161.028 17.4308 160.541 16.9543C159.714 16.1548 158.967 15.2722 158.035 14.5812C157.816 14.4197 157.597 14.2697 157.37 14.1267C156.419 13.2032 157.495 12.4446 157.744 12.3546C158.004 12.2606 157.834 11.9376 156.993 11.9416C156.151 11.9451 155.381 12.2271 154.4 12.6027C154.256 12.6592 154.105 12.7002 153.951 12.7342C153.06 12.5652 152.135 12.5277 151.169 12.6367C149.35 12.8392 147.897 13.6992 146.829 15.1672C145.546 16.9318 145.244 18.9368 145.613 21.0279C146.002 23.232 147.127 25.0565 148.855 26.4831C150.648 27.9621 152.713 28.6871 155.068 28.5481C156.499 28.4656 158.091 28.2741 159.888 26.7536C160.341 26.9791 160.816 27.0691 161.605 27.1366C162.212 27.1931 162.797 27.1066 163.25 27.0126C163.96 26.8626 163.911 26.2056 163.654 26.0851C161.575 25.1165 162.031 25.5105 161.616 25.1915C162.673 23.9415 164.287 21.7194 164.785 18.6938C164.834 18.3598 164.896 17.8893 164.889 17.6188C164.885 17.4538 164.923 17.3898 165.111 17.3708C165.632 17.3108 166.138 17.1683 166.603 16.9128C167.95 16.1768 168.494 14.9677 168.622 13.5187C168.641 13.2972 168.618 13.0682 168.384 12.9517ZM156.642 25.9951C154.626 24.4105 153.649 23.889 153.245 23.9115C152.868 23.934 152.936 24.366 153.019 24.6475C153.106 24.9255 153.219 25.117 153.377 25.361C153.487 25.5225 153.562 25.7625 153.268 25.9431C152.619 26.3446 151.49 25.808 151.437 25.7815C150.124 25.008 149.025 23.987 148.251 22.5905C147.504 21.2464 147.07 19.8044 146.998 18.2653C146.979 17.8938 147.089 17.7623 147.459 17.6948C147.946 17.6048 148.448 17.5858 148.934 17.6573C150.992 17.9578 152.743 18.8773 154.211 20.3344C155.049 21.1639 155.683 22.1554 156.336 23.124C157.03 24.1525 157.777 25.1325 158.729 25.9361C159.065 26.2176 159.333 26.4316 159.589 26.5896C158.816 26.6761 157.525 26.6946 156.642 25.9961V25.9951ZM157.608 19.7814C157.608 19.6164 157.74 19.4849 157.906 19.4849C157.943 19.4849 157.977 19.4924 158.008 19.5034C158.049 19.5184 158.087 19.5409 158.117 19.5749C158.17 19.6274 158.2 19.7024 158.2 19.7814C158.2 19.9464 158.068 20.0779 157.902 20.0779C157.736 20.0779 157.608 19.9464 157.608 19.7814ZM160.608 21.3204C160.416 21.3994 160.223 21.4669 160.038 21.4744C159.751 21.4894 159.438 21.3729 159.268 21.2304C159.004 21.0089 158.815 20.8849 158.736 20.4984C158.702 20.3334 158.721 20.0779 158.751 19.9314C158.819 19.6159 158.744 19.4134 158.521 19.2294C158.34 19.0793 158.11 19.0378 157.857 19.0378C157.762 19.0378 157.676 18.9963 157.611 18.9628C157.506 18.9103 157.419 18.7788 157.502 18.6173C157.528 18.5648 157.657 18.4373 157.687 18.4148C158.03 18.2193 158.426 18.2833 158.793 18.4298C159.132 18.5688 159.389 18.8238 159.759 19.1844C160.136 19.6199 160.204 19.7399 160.419 20.0669C160.589 20.3224 160.744 20.5849 160.85 20.8854C160.914 21.0729 160.831 21.2264 160.608 21.3204Z",fill:'currentColor',stroke:'none'}));
}

function RefreshIcon() {
  return h(
    'svg',
    {
      viewBox: '0 0 16 16',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.25,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': true,
    },
    h('path', { d: 'M14 8a6 6 0 1 1-6-6c1.68 0 3.29.67 4.49 1.83L14 5.33' }),
    h('path', { d: 'M14 2v3.33h-3.33' }),
  );
}

function BalanceIndicator(props) {
  const { t, clientCtx } = props;
  const lang = activeLocale(clientCtx);
  const forceRef = React.useRef(false);
  const query = useBalanceQuery(clientCtx, lang, forceRef);
  const data = query.data ?? null;
  const phase = data === null ? (query.isError ? 'failed' : 'loading') : balancePhase(data);
  const state = { phase, data };

  const wallet = primaryWallet(data, lang);
  const amount = wallet === null ? null : formatAmount(wallet, lang);
  let text;
  if (phase === 'ready') text = amount ?? t('empty');
  else if (phase === 'signed-out') text = t('signedOut');
  else if (phase === 'failed') text = t('failedShort');
  else text = t('loading');

  let ariaLabel;
  if (phase === 'ready') ariaLabel = t('readyAria', { amount: amount ?? t('empty') });
  else if (phase === 'signed-out') ariaLabel = t('signedOutAria');
  else if (phase === 'failed') ariaLabel = t('failedAria');
  else ariaLabel = t('loadingTitle');

  const interactive = phase === 'ready' || phase === 'failed';
  const onClick = () => {
    if (phase === 'ready') {
      const usageUrl = data?.links?.usageUrl;
      window.open(typeof usageUrl === 'string' && usageUrl !== '' ? usageUrl : USAGE_FALLBACK, '_blank', 'noopener,noreferrer');
      return;
    }
    forceRef.current = true;
    query.refetch();
  };

  const refreshBusy = query.isFetching;
  const refreshLabel = refreshBusy ? t('refreshing') : t('refresh');
  const onRefresh = () => {
    // Always flag the next query run as forced. If a poll is already in
    // flight, refetch() cancels it and starts a fresh read, so a manual click
    // is never dropped and never returns the Host's cached amount.
    forceRef.current = true;
    query.refetch();
  };

  const pillProps = {
    className: 'dsh-balance-pill',
    'data-phase': phase,
    title: tooltip(t, state, lang),
    'aria-label': ariaLabel,
  };
  if (refreshBusy) pillProps['aria-busy'] = 'true';
  if (interactive) {
    pillProps.type = 'button';
    pillProps.onClick = onClick;
  }

  return h(
    'span',
    { className: 'dsh-balance-seat' },
    h(interactive ? 'button' : 'span', pillProps, h(DeepSeekIcon), h('span', { className: 'dsh-balance-amount' }, text)),
    h(
      'button',
      {
        type: 'button',
        className: 'dsh-balance-refresh',
        'data-spinning': refreshBusy ? 'true' : undefined,
        'aria-busy': refreshBusy ? 'true' : undefined,
        'aria-label': refreshLabel,
        title: refreshLabel,
        onClick: onRefresh,
      },
      h(RefreshIcon),
    ),
  );
}

/**
 * The sidebar footer renders one row shared with the shipped Plugins launcher.
 * The rail (56px) cannot host a second action beside it, so the balance only
 * renders while the sidebar is wide; the cached query survives the collapse.
 */
function BalanceSlot(props) {
  const { wide, clientCtx, queryClient } = props;
  if (!wide) return null;
  return h(
    QueryClientProvider,
    { client: queryClient },
    h(BalanceIndicator, { ...props, clientCtx }),
  );
}

export const inject = ['slots', 'locale'];

export function apply(ctx) {
  const queryClient = new QueryClient({
    // The query owns its polling and refetch behavior; the client only stops
    // React Query's default exponential retry from delaying the honest
    // failure state.
    defaultOptions: { queries: { retry: false } },
  });
  const Balance = (props) => h(BalanceSlot, { ...props, clientCtx: ctx, queryClient });

  ctx.effect(() => ensureStyles(), 'deepseek-balance: styles');
  ctx.effect(() => ctx.locale.register(NS, 'en', EN), 'deepseek-balance: en locale');
  ctx.effect(() => ctx.locale.register(NS, 'zh', ZH), 'deepseek-balance: zh locale');
  ctx.effect(
    () => () => {
      // Drops cached balances and stops every observer's poll timer on dispose.
      queryClient.clear();
    },
    'deepseek-balance: query cache',
  );
  ctx.effect(
    () =>
      ctx.slots.inject('sidebar.footer.action', () =>
        ctx.slots.register(
          {
            name: 'sidebar.footer.action',
            id: 'deepseek-balance',
            // The shipped Plugins launcher claims the full row width, so the
            // compact balance sits before it instead of after it.
            order: -1,
            locale: NS,
          },
          Balance,
        ),
      ),
    'deepseek-balance: sidebar footer',
  );
}
