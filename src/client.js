import * as React from 'react';
import {createPortal} from 'react-dom';
import paths from './paths.json';
import {formatWallet, money, resetCountdown, rowValue, windowLabel, windowsOf} from './format.js';

const h = React.createElement;

const PROVIDERS = [
  {id: 'openai', name: 'OpenAI', route: '/__dsh/chatgpt', headers: {'x-dsh-chatgpt': '1'}, manage: 'https://chatgpt.com/codex/settings/usage'},
  {id: 'claude', name: 'Claude', route: '/__dsh/claude', headers: {'x-dsh-claude': '1'}, manage: 'https://claude.ai/settings/usage'},
  {id: 'deepseek', name: 'DeepSeek', route: '/__dsh/deepseek-balance', headers: {}, manage: 'https://platform.deepseek.com/usage'},
];

const ICON_COLOR = '#9a9a9a';
const TEXT_COLOR = '#d0d0d0';
const MUTED_COLOR = '#8a8a8a';
const ROW_GLASS = 'linear-gradient(180deg, rgba(255,255,255,0.075) 0%, rgba(255,255,255,0.025) 100%)';
const ROW_GLASS_HOVER = 'linear-gradient(180deg, rgba(255,255,255,0.11) 0%, rgba(255,255,255,0.045) 100%)';
function openaiIcon() {
  return h('svg', {width: 22, height: 22, viewBox: '0 0 21 21', fill: 'currentColor', 'aria-hidden': true, style: {display: 'block', color: ICON_COLOR}},
    h('path', {d: paths.openai}));
}

function claudeIcon() {
  return h('svg', {width: 22, height: 22, viewBox: '0 0 22 22', fill: 'none', 'aria-hidden': true, style: {display: 'block', color: ICON_COLOR}},
    h('g', {stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round'},
      h('path', {d: 'M11 3.5V18.5'}),
      h('path', {d: 'M4.5 7.25 17.5 14.75'}),
      h('path', {d: 'M17.5 7.25 4.5 14.75'})));
}

function deepseekIcon() {
  return h('svg', {width: 22, height: 22, viewBox: '145.467 11.5215 23.16 17.0435', fill: 'currentColor', 'aria-hidden': true, style: {display: 'block', color: ICON_COLOR}},
    h('path', {d: paths.deepseek}));
}

function refreshIcon() {
  return h('svg', {width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true, style: {display: 'block'}},
    h('path', {d: 'M13 8a5 5 0 1 1-1.6-3.7', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round'}),
    h('path', {d: 'M13.2 2.6v3.2H10', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round'}));
}

function chevron(direction = 'right') {
  return h('svg', {width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true, style: {display: 'block', color: '#707070', flexShrink: 0}},
    h('path', {
      d: direction === 'right' ? 'M6 3.5 10.5 8 6 12.5' : 'M10 3.5 5.5 8l4.5 4.5',
      stroke: 'currentColor',
      strokeWidth: 1.6,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
    }));
}

function walletIcon() {
  return h('svg', {width: 22, height: 22, viewBox: '0 0 22 22', fill: 'currentColor', 'aria-hidden': true, style: {display: 'block', color: 'inherit'}},
    h('rect', {x: 3, y: 4.6, width: 16, height: 3.6, rx: 1.8}),
    h('rect', {x: 3, y: 9.2, width: 16, height: 3.6, rx: 1.8}),
    h('rect', {x: 3, y: 13.8, width: 16, height: 3.6, rx: 1.8}));
}

async function loadProvider(provider, force) {
  if (provider.id === 'deepseek') {
    const query = `?v=1.0.0&locale=en&tz=0${force ? '&refresh=1' : ''}`;
    const res = await fetch(`${provider.route}${query}`, {headers: provider.headers, credentials: 'same-origin'});
    if (!res.ok) throw Error();
    const data = await res.json();
    return {
      status: data.status === 'failed' ? 'unavailable' : data.status,
      wallets: data.wallets || [],
      bonusWallets: data.bonusWallets || [],
      links: data.links || {},
      fetchedAt: data.fetchedAt ?? null,
    };
  }
  const res = await fetch(`${provider.route}?usage=1${force ? '&refresh=1' : ''}`, {headers: provider.headers, credentials: 'same-origin'});
  if (!res.ok) throw Error();
  return res.json();
}

const rowBase = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 10,
  width: '100%',
  height: 32,
  padding: '0 8px',
  boxSizing: 'border-box',
  border: '1px solid rgba(255,255,255,0.09)',
  borderRadius: 14,
  background: ROW_GLASS,
  backdropFilter: 'blur(12px) saturate(160%)',
  WebkitBackdropFilter: 'blur(12px) saturate(160%)',
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.12), inset 0 -1px 0 rgba(0,0,0,0.18), 0 1px 2px rgba(0,0,0,0.25)',
  color: TEXT_COLOR,
  font: 'inherit',
  cursor: 'pointer',
  textAlign: 'left',
  marginTop: 6,
};

const staticRow = {...rowBase, cursor: 'default'};

function Balances(props) {
  const [data, setData] = React.useState({});
  const [busy, setBusy] = React.useState(false);
  const [detail, setDetail] = React.useState(null);
  const [anchor, setAnchor] = React.useState({left: 12, bottom: 60});
  const popover = React.useRef(null);
  const card = React.useRef(null);

  const load = React.useCallback(async (force = false) => {
    setBusy(true);
    setData((current) => {
      const next = {...current};
      for (const provider of PROVIDERS) if (!next[provider.id]) next[provider.id] = {status: 'loading'};
      return next;
    });
    try {
      const results = await Promise.all(PROVIDERS.map(async (provider) => {
        try {
          return [provider.id, await loadProvider(provider, force)];
        } catch {
          return [provider.id, {status: 'unavailable'}];
        }
      }));
      setData(Object.fromEntries(results));
    } finally {
      setBusy(false);
    }
  }, []);

  React.useEffect(() => {
    if (props?.wide === false) return;
    load();
    const timer = setInterval(() => load(true), 60_000);
    return () => clearInterval(timer);
  }, [load, props?.wide]);

  React.useEffect(() => {
    if (detail === null) return;
    const dismiss = (event) => {
      if (popover.current?.contains(event.target)) return;
      // Rows live in the card; their own click toggles the dialog.
      if (card.current?.contains(event.target)) return;
      setDetail(null);
    };
    const key = (event) => { if (event.key === 'Escape') setDetail(null); };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', key);
    window.addEventListener('resize', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', key);
      window.removeEventListener('resize', dismiss);
    };
  }, [detail]);

  if (props?.wide === false) return null;

  const headerButton = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: 24,
    height: 24,
    padding: 0,
    border: 0,
    borderRadius: 8,
    background: 'transparent',
    color: MUTED_COLOR,
    cursor: 'pointer',
  };

  const openDetail = (provider, event) => {
    if (detail === provider.id) {
      setDetail(null);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    setAnchor({
      left: Math.max(10, Math.min(rect.left, window.innerWidth - 350)),
      bottom: window.innerHeight - rect.top + 8,
    });
    setDetail(provider.id);
  };

  const selected = detail === null ? null : PROVIDERS.find((provider) => provider.id === detail);

  return h('section', {
    ref: card,
    'aria-label': 'Balances',
    style: {
      flex: '1 1 auto',
      minWidth: 0,
      boxSizing: 'border-box',
      margin: '8px 8px 2px',
      color: TEXT_COLOR,
      fontFamily: 'inherit',
    },
  },
  h('div', {style: {display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '0 8px 6px'}},
    h('span', {style: {lineHeight: '20px', whiteSpace: 'nowrap', color: 'var(--dsw-alias-label-tertiary)'}}, 'Balances'),
    h('button', {
      type: 'button',
      title: 'Refresh balances',
      'aria-label': 'Refresh balances',
      onClick: () => load(true),
      style: {...headerButton, opacity: busy ? 0.45 : 1, pointerEvents: busy ? 'none' : 'auto'},
    }, refreshIcon())),
  ...PROVIDERS.map((provider, index) => {
    const entry = data[provider.id] || {status: 'loading'};
    return h('button', {
      key: provider.id,
      type: 'button',
      'aria-haspopup': 'dialog',
      'aria-expanded': detail === provider.id,
      onClick: (event) => openDetail(provider, event),
      onMouseEnter: (event) => { event.currentTarget.style.background = ROW_GLASS_HOVER; },
      onMouseLeave: (event) => { event.currentTarget.style.background = ROW_GLASS; },
      style: {...rowBase, marginTop: index === 0 ? 4 : 6},
    },
    h('span', {style: {display: 'flex', alignItems: 'center', gap: 8, minWidth: 0}},
      h('span', {style: {display: 'flex', width: 20, height: 20}}, providerIcon(provider)),
      h('span', {style: {fontSize: 14, color: TEXT_COLOR}}, provider.name)),
    h('span', {style: {display: 'flex', alignItems: 'center', gap: 4}},
      h('span', {style: {fontSize: 14, color: TEXT_COLOR, fontVariantNumeric: 'tabular-nums'}}, rowValue(provider.id, entry)),
      chevron('right')));
  }),
  selected && createPortal(h('section', {
    ref: popover,
    role: 'dialog',
    'aria-label': `${selected.name} usage`,
    style: {
      position: 'fixed',
      ...anchor,
      width: 320,
      maxWidth: 'calc(100vw - 20px)',
      maxHeight: '70vh',
      overflowY: 'auto',
      boxSizing: 'border-box',
      padding: '12px 14px 10px',
      borderRadius: 16,
      border: '1px solid rgba(255,255,255,0.10)',
      // The rows composite their glass over the opaque sidebar; a floating
      // dialog has nothing behind it, so it needs its own near-opaque base or
      // the page shows straight through.
      background: `${ROW_GLASS}, rgba(28,28,28,0.94)`,
      backdropFilter: 'blur(24px) saturate(160%)',
      WebkitBackdropFilter: 'blur(24px) saturate(160%)',
      color: TEXT_COLOR,
      boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.12), inset 0 -1px 0 rgba(0,0,0,0.18), 0 16px 48px rgba(0,0,0,0.45)',
      zIndex: 2000,
      fontFamily: 'inherit',
    },
  },
  h('div', {style: {display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10}},
    h('span', {style: {display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, color: TEXT_COLOR}},
      h('span', {style: {display: 'flex', width: 20, height: 20}}, providerIcon(selected)),
      h('span', null, selected.name)),
    h('button', {
      type: 'button',
      title: 'Close',
      'aria-label': 'Close',
      onClick: () => setDetail(null),
      style: headerButton,
    }, closeIcon())),
  h(ProviderDetail, {provider: selected, entry: data[selected.id] || {status: 'loading'}, onRefresh: () => load(true)})), document.body));
}

function closeIcon() {
  return h('svg', {width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true, style: {display: 'block'}},
    h('path', {d: 'M4 4l8 8M12 4l-8 8', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round'}));
}

function providerIcon(provider) {
  if (provider.id === 'openai') return openaiIcon();
  if (provider.id === 'claude') return claudeIcon();
  return deepseekIcon();
}

function ProviderDetail({provider, entry, onRefresh}) {
  if (provider.id === 'deepseek') {
    return h(DeepSeekDetail, {entry: entry || {status: 'loading'}, links: entry?.links});
  }
  return h(PlanDetail, {provider, entry: entry || {status: 'loading'}, onRefresh});
}

function StatusLine({entry}) {
  if (entry.status === 'loading' || !entry.status) return h('p', {style: {margin: '10px 0 0', color: MUTED_COLOR}}, 'Loading…');
  if (entry.status === 'signed-out') return h('p', {style: {margin: '10px 0 0', color: MUTED_COLOR}}, 'Not signed in.');
  if (entry.status === 'expired') return h('p', {style: {margin: '10px 0 0', color: MUTED_COLOR}}, 'Sign-in expired.');
  if (entry.status === 'unavailable') return h('p', {style: {margin: '10px 0 0', color: MUTED_COLOR}}, 'Usage unavailable. Try again shortly.');
  return null;
}

function WindowList({windows}) {
  if (!windows.length) return h('p', {style: {margin: '10px 0 0', color: MUTED_COLOR}}, 'No usage windows reported for this account.');
  return h('div', {style: {marginTop: 8}},
    ...windows.map((window) => h('div', {
      key: `${window.id ?? window.durationMinutes}-${window.label ?? ''}`,
      style: {...staticRow, height: 'auto', padding: '10px 12px', flexDirection: 'column', alignItems: 'stretch', gap: 2},
    },
    h('div', {style: {display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 14}},
      h('span', {style: {color: TEXT_COLOR}}, `${windowLabel(window)} limit`),
      h('span', {style: {color: TEXT_COLOR, fontVariantNumeric: 'tabular-nums'}}, `${Math.round(window.remainingPercent)}% left`)),
    window.resetsAt && h('div', {style: {fontSize: 12, color: MUTED_COLOR}}, resetCountdown(window.resetsAt)))));
}

function PlanDetail({provider, entry, onRefresh}) {
  const [auth, setAuth] = React.useState({status: 'idle', notices: [], prompt: undefined, error: '', value: ''});

  const post = async (action, value) => {
    const res = await fetch(provider.route, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', ...provider.headers},
      credentials: 'same-origin',
      body: JSON.stringify({action, value}),
    });
    const data = await res.json();
    if (!res.ok) throw Error(data.error || 'Sign-in failed');
    return data;
  };

  const startLogin = async () => {
    setAuth((current) => ({...current, status: 'starting', error: ''}));
    try {
      const next = await post('login');
      setAuth((current) => ({...current, status: next.status || 'pending', notices: next.notices || [], prompt: next.prompt}));
    } catch (error) {
      setAuth((current) => ({...current, status: 'idle', error: error.message}));
    }
  };
  const cancelLogin = async () => {
    try { await post('cancel'); } catch {}
    setAuth((current) => ({...current, status: 'idle', prompt: undefined, error: ''}));
  };
  const answerLogin = async (event) => {
    event.preventDefault();
    const value = auth.value;
    setAuth((current) => ({...current, error: '', value: ''}));
    try {
      const next = await post('answer', value);
      setAuth((current) => ({...current, status: next.status || 'pending', notices: next.notices || [], prompt: next.prompt}));
    } catch (error) {
      setAuth((current) => ({...current, error: error.message}));
    }
  };

  React.useEffect(() => {
    if (auth.status !== 'pending') return;
    let active = true;
    const tick = async () => {
      try {
        const res = await fetch(provider.route, {headers: provider.headers, credentials: 'same-origin'});
        if (!res.ok) throw Error();
        const next = await res.json();
        if (!active) return;
        if (next.status === 'pending') {
          setAuth((value) => ({...value, notices: next.notices || [], prompt: next.prompt}));
        } else if (next.status === 'authorized') {
          setAuth((value) => ({...value, status: 'idle', prompt: undefined, notices: [], error: ''}));
          onRefresh();
        } else if (next.status === 'cancelled') {
          setAuth((value) => ({...value, status: 'idle', prompt: undefined, notices: [], error: 'Sign-in was cancelled.'}));
        } else {
          setAuth((value) => ({...value, status: 'idle', prompt: undefined, notices: [], error: next.error || 'Sign-in did not complete. Try again.'}));
        }
      } catch {}
    };
    tick();
    const timer = setInterval(tick, 1500);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [auth.status, provider.route, onRefresh]);

  const windows = windowsOf(entry);
  const canSignIn = entry.status === 'signed-out' || entry.status === 'expired';
  const link = {
    display: 'block',
    padding: '6px 0',
    fontSize: 14,
    lineHeight: '22px',
    color: MUTED_COLOR,
    textDecoration: 'none',
  };

  return h('div', null,
    h(StatusLine, {entry}),
    auth.error && h('p', {role: 'alert', style: {margin: '8px 0 0', fontSize: 13, color: '#e5a145'}}, auth.error),
    canSignIn && h(LoginFlow, {
      auth,
      onStart: startLogin,
      onCancel: cancelLogin,
      onAnswer: answerLogin,
      onValue: (value) => setAuth((current) => ({...current, value})),
      label: entry.status === 'expired' ? 'Sign in again' : 'Sign in',
    }),
    windows.length > 0 && h(WindowList, {windows}),
    h('div', {style: {height: 1, background: 'var(--dsw-alias-border-l1, #3a3a3a)', margin: '12px 0'}}),
    h('a', {href: provider.manage, target: '_blank', rel: 'noopener noreferrer', style: link}, 'Manage usage'));
}

function DeepSeekDetail({entry}) {
  const wallets = entry.wallets || [];
  const bonus = (entry.bonusWallets || []).filter((wallet) => Number(wallet.balance) > 0);
  const links = entry.links || {};
  const link = {
    display: 'block',
    padding: '6px 0',
    fontSize: 14,
    lineHeight: '22px',
    color: MUTED_COLOR,
    textDecoration: 'none',
  };
  return h('div', null,
    h(StatusLine, {entry}),
    wallets.length > 0 && h('div', {style: {marginTop: 8}},
      ...wallets.map((wallet) => h('div', {key: wallet.currency, style: {...staticRow, cursor: 'default'}},
        h('span', {style: {fontSize: 14, color: MUTED_COLOR}}, wallet.currency),
        h('span', {style: {fontSize: 15, color: TEXT_COLOR, fontVariantNumeric: 'tabular-nums'}}, formatWallet(wallet.currency, wallet.balance)))),
      ...bonus.map((wallet) => h('div', {key: `bonus-${wallet.currency}`, style: {...staticRow, cursor: 'default'}},
        h('span', {style: {fontSize: 14, color: MUTED_COLOR}}, `Bonus ${wallet.currency}`),
        h('span', {style: {fontSize: 15, color: TEXT_COLOR, fontVariantNumeric: 'tabular-nums'}}, formatWallet(wallet.currency, wallet.balance))))),
    entry.fetchedAt && h('p', {style: {margin: '10px 0 0', fontSize: 12, color: MUTED_COLOR}}, `Updated ${new Date(entry.fetchedAt).toLocaleTimeString()}`),
    h('div', {style: {height: 1, background: 'var(--dsw-alias-border-l1, #3a3a3a)', margin: '12px 0'}}),
    h('a', {href: links.usageUrl || 'https://platform.deepseek.com/usage', target: '_blank', rel: 'noopener noreferrer', style: link}, 'Manage usage'),
    links.topUpUrl && h('a', {href: links.topUpUrl, target: '_blank', rel: 'noopener noreferrer', style: link}, 'Top up'));
}

function LoginFlow({auth, onStart, onCancel, onAnswer, onValue, label}) {
  const button = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: 32,
    marginTop: 10,
    padding: '0 12px',
    border: '1px solid var(--dsw-alias-border-l1, #454545)',
    borderRadius: 8,
    background: 'transparent',
    color: TEXT_COLOR,
    font: 'inherit',
    fontSize: 13,
    cursor: 'pointer',
  };
  const field = {
    width: '100%',
    boxSizing: 'border-box',
    marginTop: 6,
    padding: '7px 10px',
    borderRadius: 8,
    border: '1px solid var(--dsw-alias-border-l1, #454545)',
    background: 'transparent',
    color: TEXT_COLOR,
    font: 'inherit',
    fontSize: 13,
  };
  if (auth.status === 'idle') return h('button', {type: 'button', style: button, onClick: onStart}, label);
  return h('div', {style: {marginTop: 10, fontSize: 13, lineHeight: '19px', color: MUTED_COLOR}},
    auth.status === 'starting' && h('p', {style: {margin: 0}}, 'Starting sign-in…'),
    ...auth.notices.map((notice, index) => h('div', {key: index, style: {marginTop: 6}},
      (notice.message || notice.instructions) && h('div', null, notice.message || notice.instructions),
      notice.code && h('pre', {
        style: {margin: '6px 0 0', padding: '8px 10px', borderRadius: 8, background: '#00000040', fontSize: 12, lineHeight: '17px', whiteSpace: 'pre-wrap', wordBreak: 'break-all', userSelect: 'all'},
      }, notice.code),
      notice.url && /^https:\/\//.test(notice.url) && h('a', {
        href: notice.url,
        target: '_blank',
        rel: 'noopener noreferrer',
        style: {display: 'inline-block', marginTop: 6, color: TEXT_COLOR},
      }, 'Continue sign-in'))),
    auth.prompt && h('form', {onSubmit: onAnswer, style: {marginTop: 8}},
      h('label', {style: {display: 'block'}}, auth.prompt.message),
      auth.prompt.kind === 'select'
        ? h('select', {style: field, value: auth.value, onChange: (event) => onValue(event.target.value)},
          h('option', {value: ''}, 'Choose…'),
          ...auth.prompt.options.map((option) => h('option', {key: option.id, value: option.id}, option.label)))
        : h('input', {
          style: field,
          type: auth.prompt.kind === 'secret' ? 'password' : 'text',
          value: auth.value,
          placeholder: auth.prompt.placeholder,
          onChange: (event) => onValue(event.target.value),
          'aria-label': auth.prompt.message,
        }),
      h('button', {type: 'submit', style: {...button, height: 30}, disabled: auth.prompt.kind === 'select' && !auth.value}, 'Continue')),
    h('button', {type: 'button', style: {...button, height: 30}, onClick: onCancel}, 'Cancel'),
    auth.notices.length > 0 && h('p', {style: {margin: '8px 0 0', fontSize: 12, lineHeight: '17px'}}, 'Finish in the browser, then this panel updates on its own.'));
}

export const inject = ['slots'];
export function apply(ctx) {
  ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
    name: 'sidebar.footer.action',
    id: 'balances',
    order: -4,
  }, Balances));
}
