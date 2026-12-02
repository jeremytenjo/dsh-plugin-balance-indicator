# Balances for DeepSeek Harness

One card in the sidebar showing what each connected account has left: DeepSeek Platform credit, ChatGPT plan usage, and Claude Pro/Max plan usage. Installing this one plugin gives you all three.

## What it shows

| Row | Value | Source |
| --- | --- | --- |
| OpenAI | remaining percentage of the tightest ChatGPT rate-limit window | Codex app-server |
| Claude | remaining percentage of the tightest Claude Pro/Max window | Anthropic OAuth usage endpoint |
| DeepSeek | Platform wallet balance in its own currency | Harness DeepSeek account |

The card is always visible above the account row, in the sidebar's footer action seat. It never opens as a popover: the same monochrome glass rows stay in place, and clicking a row opens a dialog with that provider's detail — usage windows and reset countdowns, a Manage usage link, and, when the grant is missing or rejected, an inline sign-in that runs the whole OAuth attempt from the dialog (method choice, verification code or browser link, paste fallback, Cancel) and reloads usage as soon as the new grant commits. Clicking the row again closes it.

The card refreshes every minute and on demand from the header; it hides while the sidebar is collapsed to the rail and pauses polling there.

## The three routes

One host module serves all three, each with its own credential scope and loopback guard:

| Route | Credential | Upstream |
| --- | --- | --- |
| `/__dsh/deepseek-balance` | `deepseek-account-platform/*` | `platform.deepseek.com` wallet summary through the Harness account service |
| `/__dsh/chatgpt?usage=1` | `llm-pi-ai/openai-codex` | `codex app-server`, isolated temp `CODEX_HOME` |
| `/__dsh/claude?usage=1` | `llm-pi-ai/anthropic` | `GET https://api.anthropic.com/api/oauth/usage` |

Every route is exact-path, loopback-only, rejects a foreign `Origin` and cross-site fetches, sends `cache-control: no-store`, and never returns a token or account identity to the browser.

## States

- **`Sign in`** — no grant for that provider yet; the dialog offers sign-in.
- **`Sign in again`** — the stored grant was rejected (401/expired); sign-in runs in the dialog.
- **`Unavailable`** — the read failed; the next poll or a refresh retries. A failed read is never cached.
- **`—`** — the account reported no usage windows.

The ChatGPT badge also requires a local Codex executable (the Codex Mac app, Homebrew Codex, or `codex` on PATH). The Claude usage endpoint is undocumented — it is what Claude Code's own `/usage` panel reads — so a changed endpoint reports `Unavailable` rather than inventing numbers.

## Install

```bash
dsh plugin --profile desktop add github:jeremytenjo/dsh-plugin-balance-indicator
```

Quit and reopen Harness, then sign in from the card for each account you want to track. The bundle configures the ChatGPT (`openai-codex`) provider with its reasoning-effort catalog; Claude models are added on **Settings → Models**.

## Privacy

- Reads only the credential records the Harness already stores; it never touches the Claude Code CLI's own login, and never writes credentials itself beyond the sign-in flows the Harness authorization seam performs.
- The browser sees amounts, percentages, reset times, and the two public usage links; no tokens, profile data, or unmasked account identifiers.
- No analytics, no third-party requests beyond the providers themselves.

## Development

```bash
npm install
npm run build
npm test
```

- `index.js` composes the three route modules.
- `deepseek.js`, `chatgpt.js`, `claude.js` — one loopback route each; `chatgpt-usage.js` and `claude-usage.js` hold the readers.
- `src/client.js` — the card, dialogs, and sign-in flow; `src/format.js` the pure value formatting.
- `client.js` — generated bundle; do not edit.
- `cordis.patch.yml` — the plugin row plus the ChatGPT provider overrides.

## Limitations

- Read-only: balances and plan usage only, no spend history or per-model breakdown.
- ChatGPT usage depends on the local `codex` binary; without it the row reports `Unavailable` while ChatGPT models still work.
- Amounts refresh on a one-minute cadence rather than live streaming.
- The card needs an expanded sidebar, not an active session.

## License

MIT © 2026 Jeremy Tenjo
