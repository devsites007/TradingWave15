# TradingWave v15

**Trade Smarter. Automate Better.**

> **v15 — real data only.** Every number on the public site is real and labelled (LIVE / DELAYED / MARKET CLOSED / STALE): NIFTY 50, SENSEX, BANK NIFTY, FINNIFTY, NIFTY IT, Midcap 100, India VIX, all 50 NIFTY 50 stocks, global indices, commodity futures, FX, news and the economic calendar come from a scheduled GitHub Actions pipeline with per-instrument failover; crypto streams live in the browser; backtesting, paper trading and WaveAI work with no API key and no backend. Live site: **https://devsites007.github.io/TradingWave15/** · details: [docs/12-v15-real-data.md](docs/12-v15-real-data.md) · status: [/data-sources](https://devsites007.github.io/TradingWave15/data-sources/).

TradingWave is a premium, AI-powered, multi-market algorithmic trading SaaS platform. Traders create strategies (visually, in natural language or in code), backtest them on historical data, rehearse them in paper trading, and deploy them live through supported broker accounts — subject to regulatory and broker permissions.

```
CREATE → BACKTEST → ANALYZE → PAPER TRADE → CONNECT BROKER → DEPLOY → MONITOR → OPTIMIZE
```

- **India first:** NSE Equity, NSE F&O (NFO), BSE, MCX, and permitted exchange-traded currency derivatives.
- **International-ready:** jurisdiction, currency, calendar, charges and eligibility are data-driven, so US/EU/Asian markets, permitted forex and crypto can be added per jurisdiction after legal review.
- **Engineered as distinct services:** strategy, backtest, paper, execution/OMS, market data, broker adapters, risk, WaveAI, billing, notifications, API gateway.
- **Secure, auditable, deterministic, risk-controlled** financial execution.

**Stack:** Next.js · React · TypeScript · Tailwind CSS · Python FastAPI · PostgreSQL + TimescaleDB · Redis · Kafka/Redpanda · async Python execution services (Rust where justified) · Docker/Kubernetes · Prometheus · Grafana · Sentry.

> ⚠️ **Live trading is not enabled.** Since Phase 6 an Angel One account can be linked **read-only** (funds, positions, holdings, order/trade book); order placement stays locked (`LIVE_TRADING_ENABLED=false`, no order route, `/live/*` → 403). Regulated live-trading services require professional legal and compliance review (SEBI retail algo framework, exchange procedures, RBI/FEMA, FIU-IND, DPDP) before launch. See [docs/05-compliance-matrix.md](docs/05-compliance-matrix.md).

---

## Phase status

| Phase | Name | Status |
|---|---|---|
| 0 | Blueprint (documentation) | Delivered — awaiting client approval |
| 1 | Foundation & Auth | **Working build**: sign-up/login, TOTP MFA, RBAC, org tenancy, hash-chained audit log, rate limiting |
| 2 | Market Data | **Working build on real data (v15)**: free-source pipeline with failover (Yahoo → CNBC → Moneycontrol → Stooq → NSE → stale), live crypto, browser indicators; the API's own backtests still use wave-core synthetic bars (labelled) |
| 3 | Strategy Builder | **Working build**: visual, natural-language (rule-based) and code builders → Strategy DSL v1, validator, versioning |
| 4 | Backtester & Analytics | **Working build**: deterministic engine, Indian charge models, slippage, full metrics |
| 5 | Paper Trading | **Working build**: virtual accounts, deployments, fills, P&L, reset — no broker egress |
| 6 | Broker Adapter (one Indian broker) | **In progress — working build (read-only)**: Angel One SmartAPI adapter, conformance suite, encrypted account linking, funds/positions/holdings views; order egress locked |
| 7 | Live Execution (gated by legal review) | Planned |
| 8 | WaveAI | **Working build**: 7 agents, permissioned tool registry (reads + confirmed drafts/backtests/paper deployments only), advice/return-claim guardrails, PII-redacted AI audit, per-user/org metering; rule-based when no AI key is configured |
| 9 | Strategy Marketplace (legal-gated) | Planned |
| 10 | Subscription & Billing | **Working build**: Free / Pro / Elite / Institutional plans (INR + USD), server-side entitlements, trials, prorated upgrades, scheduled downgrades, AutoPay renewals and dunning, GST invoices with per-FY numbering and credit notes, Razorpay adapter with signature-verified idempotent webhooks (offline mock when no keys) |
| 11 | Admin (full) | **Working build**: users (search, suspend, roles, MFA reset), subscriptions & revenue (MRR, plan mix, maker-checker refunds), broker/API configuration, feature flags and platform settings (live trading locked read-only), system health, security summary and audit search with chain verification; MFA-verified, reasoned and audited |
| 12 | Hardening & GA | Planned |

Each phase begins only after written client approval of the previous phase.

---

## Document index

### Phase 0 deliverables (in this repo)

| # | Document | What it covers |
|---|---|---|
| 01 | [Product Requirements (PRD)](docs/01-PRD.md) | Personas, 20 modules with user stories and acceptance criteria, MVP vs later scope, success metrics |
| 02 | [Software Requirements (SRS)](docs/02-SRS.md) | Numbered functional and non-functional requirements: latency, availability, determinism, auditability, security, safety |
| 03 | [System Architecture](docs/03-system-architecture.md) | Service catalogue, event flows, order state machine, kill switch, deployment topology (cloud and broker-hosted execution node) |
| 04 | [Data Model](docs/04-data-model.md) | ER diagram, key tables, TimescaleDB hypertables, data classification and retention |
| 05 | [Compliance Implementation Matrix](docs/05-compliance-matrix.md) | SEBI retail algo framework, NSE/BSE/MCX procedures, RBI/FEMA, FIU-IND, DPDP — each mapped to system controls, with sources and verification status |
| 06 | [Development Roadmap](docs/06-roadmap.md) | Phases 0–12 with deliverables, exit criteria and proposed Phase 1 scope |
| 07 | [Broker Integration](docs/07-broker-integration.md) | Angel One SmartAPI integration spec (auth, endpoints, rate limits, static IP, error/status mapping, security), conformance suite, research pack for 10 more brokers/venues |
| 08 | [WaveAI](docs/08-waveai.md) | Agents, gateway, tool registry and permissions, guardrails, PII-redacted audit, metering, evaluation thresholds and open items |
| 09 | [Subscription & Billing](docs/09-billing.md) | Plans and limits, entitlement service, subscription lifecycle, GST invoicing, Razorpay adapter and webhooks, configuration |
| 10 | [Super Admin Console](docs/10-admin.md) | Access model, sections and endpoints, feature flags and settings, audited actions, open items |
| 11 | [Market data v14](docs/11-market-data-v14.md) | Zero-cost provider strategy of v14 (gateway, permissions, crypto streaming) |
| 12 | [Real data v15](docs/12-v15-real-data.md) | Every source, chain order, cadence, data contract, licence caveats, browser engines, WaveAI keyless chain |

### Planned deliverables (later phases)

| Deliverable | Planned phase |
|---|---|
| High-fidelity Figma designs | 1–3 |
| UI component library / design system | 1 (v0) → 3 |
| API documentation (OpenAPI 3.1, WebSocket, webhooks) | 1 (internal) → 12 (public) |
| Broker integration architecture (per-broker research pack) | 6 — delivered as [docs/07](docs/07-broker-integration.md) |
| Market data architecture | 2 |
| Execution engine design | 7 |
| Risk management specification | 7 |
| Security architecture | 1 → 12 |
| Testing and quality assurance plan | 1 |
| Deployment and DevOps documentation | 1 |
| Backup and disaster recovery plan | 12 |
| Technical documentation | ongoing |
| Source code and IP handover | per phase / GA |

---

## Repository layout

```
.
├── apps/web/            # Next.js 15 — public site, user dashboard (/app), admin (/admin)
├── services/api/        # FastAPI modular monolith (identity, strategy, backtest, paper, brokers, ai, billing, platform, audit, admin)
├── libs/wave-core/      # DSL, indicators, deterministic backtest/paper engines, charges, broker adapter SDK
├── docs/                # PRD, SRS, architecture, data model, compliance matrix, roadmap
├── docker-compose.yml   # local stack: Postgres/Timescale, Redis, API, web
├── render.yaml          # optional API deploy blueprint
├── scripts/market-data/ # v15 data pipeline (stdlib Python): fetch.py, instruments.py, test_fetch.py
└── .github/workflows/   # CI, GitHub Pages deploy, market-data pipeline (→ data branch)
```

## Run locally

```bash
docker compose up --build
# web  → http://localhost:3000
# API  → http://localhost:8000/api/v1/docs
```

Without Docker:

```bash
pip install -e libs/wave-core -e "services/api[dev]"
cd services/api && uvicorn tw_api.asgi:app --reload      # :8000, SQLite dev DB
cd apps/web && npm ci && npm run dev                     # :3000
```

Tests: `pytest` in `libs/wave-core` (163 + 1 skipped, incl. the broker conformance suite run against MockBroker and Angel One) and `services/api` (267 tests: end-to-end API, broker linking against a fake SmartAPI, the WaveAI security, red-team/evaluation and tool-permission suites, billing lifecycle / GST / Razorpay adapter, and the admin console). No test touches the network.

## Broker linking (Phase 6, read-only)

Angel One (SmartAPI) is the launch broker. On **Brokers** a user links their account with client code, SmartAPI key, PIN and a TOTP code (or TOTP secret, optionally remembered for daily auto-renewal); TradingWave then shows funds, positions and holdings. Sessions end at 00:00 IST and are renewed from the same page. Credentials are sealed with AES-256-GCM (`services/api/tw_api/core/vault.py`) and never returned or logged; every link / re-auth / unlink is in the audit chain.

| Env var | Default | Purpose |
|---|---|---|
| `LIVE_TRADING_ENABLED` | `false` | Deployment-wide order-egress switch (refused in production until Phase 7). Even when true, adapters also require a per-call confirmation, and no API route places orders. |
| `BROKER_ENCRYPTION_KEYS` | unset → `DATA_ENCRYPTION_KEY` | `kid:base64key[,kid2:base64key]`, first is current; enables key rotation |
| `BROKER_CLIENT_PUBLIC_IP` / `BROKER_CLIENT_LOCAL_IP` / `BROKER_MAC_ADDRESS` | `127.0.0.1` / `127.0.0.1` / `02:00:00:00:00:01` | SmartAPI identity headers; the public IP must be the static IP registered with Angel One before any order egress |

Spec, sources and the research pack for other brokers: [docs/07-broker-integration.md](docs/07-broker-integration.md).

## Plans and billing (Phase 10)

Plans are Free, Pro (₹999/month), Elite (₹2,499/month) and Institutional (₹14,999/month, sales-led), plus 18% GST; yearly billing costs ten months; Pro and Elite have a 14-day trial. Limits on saved strategies, backtests per day, running paper deployments, WaveAI requests per day and linked broker accounts are enforced server-side and answer `402` with an upgrade hint, which the web app shows as an upsell card. Public pricing is at `/pricing`; owners manage the plan, billing details (GSTIN, place of supply) and invoices at `/app/billing`.

Payments go through a provider adapter. With `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` set (test keys `rzp_test_…`), checkout uses Razorpay and webhooks arrive at `POST /api/v1/billing/webhooks/razorpay`; without keys an offline mock provider is used (development, CI and the demo API) and the checkout dialog says so. Production refuses the mock. Details: [docs/09-billing.md](docs/09-billing.md).

## Super admin console (Phase 11)

`/admin` covers users, subscriptions and revenue, broker and API configuration, feature flags and platform settings, system health, and security and audit. Changes need an MFA-verified admin session and a reason, and each is written to the audit chain with before/after; refunds above ₹10,000 need a second admin. The live-trading switch is shown but locked. Details: [docs/10-admin.md](docs/10-admin.md).

## Public market portal and market-data gateway

The homepage is a market-intelligence portal: sticky navigation with market/platform menus, a kinetic hero, a live ticker,
**Markets in Motion** (Lightweight Charts™ with 1m–weekly timeframes, volume, EMA, SMA, VWAP, Bollinger, Supertrend, RSI,
MACD, zoom, crosshair, full screen, search, watchlist), a global overview with sparklines and exchange sessions, gainers/losers
scanners, news, the economic calendar, insights, platform introduction and CTA. Product detail lives on `/platform` and
`/platform/{strategy-builder,ai-strategy,backtesting,paper-trading,brokers,risk-management}`; market pages are
`/markets`, `/stocks`, `/derivatives`, `/commodities`, `/global-markets`, `/crypto`, `/forex`, `/news`, `/calendar`.

**No fabricated data (v15).** The static site needs no backend: quotes, bars, movers, news and calendar come from JSON
snapshots on the `data` branch (raw.githubusercontent.com → jsDelivr → optional Render API), crypto streams from Coinbase
(Kraken fallback) in the browser, and FX falls back to Frankfurter/ECB → open.er-api.com. Every value carries its
provider, fetch time, market time and one status: `LIVE` (WebSocket streams only), `DELAYED`, `MARKET CLOSED`, `STALE`
(last good value after every source failed, or > 45 min old in session), `DAILY REFERENCE` or `OFFLINE` (no number).
Sources, chains and cadence: [docs/12-v15-real-data.md](docs/12-v15-real-data.md); live health: `/data-sources`.

### Version 15: real data from free sources

| Data | Chain | Cadence |
|---|---|---|
| Indian indices (NIFTY 50, BANK NIFTY, FINNIFTY, SENSEX, NIFTY IT, Midcap 100, India VIX) | Yahoo q1 → Yahoo q2 → CNBC → Moneycontrol → Stooq → NSE → STALE | 5 min in NSE hours, 30 min otherwise |
| 50 NIFTY 50 stocks + movers | Yahoo → CNBC → Moneycontrol → NSE → STALE | same |
| Global indices · commodity futures (COMEX/NYMEX/ICE, not MCX) · FX | Yahoo → CNBC → Stooq → STALE (FX: + browser Frankfurter → open.er-api) | same |
| Crypto | Coinbase WS → Kraken WS → Coinbase/Binance/CoinGecko REST → snapshot | streaming |
| Charts 5m–1W | Yahoo chart → CNBC charts → Stooq → STALE | 5m each run in session, 1h/30 min, 1D/1 h, 1W/6 h |
| News | ET, Mint, Business Standard, BusinessLine, Google News (incl. Moneycontrol) | each run |
| Calendar | Forex Factory JSON → mirror → XML → STALE | hourly |

Yahoo, CNBC, Moneycontrol, Stooq and NSE endpoints are **unofficial**; see the licence caveats in docs/12.

### Version 14: zero-cost provider strategy

No paid subscription is active. Full design: [docs/11-market-data-v14.md](docs/11-market-data-v14.md).

| Data | Source (no key) | Status | How a licensed feed is added |
|---|---|---|---|
| Crypto BTC/ETH/SOL/XRP (+ crypto movers) | Coinbase Exchange WebSocket + REST (primary), Kraken WebSocket v2 + REST (fallback). `BTCUSD@COINBASE` / `BTCUSD@KRAKEN` pin one exchange | LIVE | — |
| FX EUR/USD, GBP/USD, USD/JPY, AUD/USD, USD/INR (+ CHF, CAD, NZD, EUR/GBP, EUR/JPY, EUR/INR, GBP/INR) | ECB reference rates via Frankfurter (daily, 1D/1W charts) | DAILY REFERENCE | licensed FX adapter (Twelve Data / EODHD slots exist) + documented permission |
| NIFTY 50, BANK NIFTY, FINNIFTY, SENSEX, NIFTY IT, NIFTY MIDCAP, NSE/BSE shares, NFO futures & options, MCX gold/silver/crude/natural gas/base metals | — | AWAITING FEED | TrueData (after written API + display permission) or another licensed vendor |
| US / European / Asian stocks, global indices, global commodities | — | AWAITING FEED | EODHD / Twelve Data / Finnhub commercial plan + documented permission |
| News | Federal Reserve, ECB, SEC official RSS (headline + link only) | DELAYED | `FINNHUB_API_KEY` (commercial) |
| Economic calendar | — | AWAITING FEED | `FINNHUB_API_KEY` / `FMP_API_KEY` (commercial) |

**Public-display permission is enforced in code** (`market_gateway/policy.py`): a keyed vendor serves visitors only when
`MARKET_PROVIDER_PERMISSIONS` records its commercial-use *and* public-display permission with a reference; a key alone
does nothing. Angel One SmartAPI is `private_only` (broker/customer integration) and can never feed public visitors.
Admins see and switch providers at **/admin/market** (MFA + reason + audit log); enabling an unpermitted provider is refused.

Chart timeframes: 1m, 3m, 5m, 15m, 30m, 1H, 4H, Daily (and Weekly). Live charts update their last candle from the
gateway's 1-minute candles, built from real trades of the same exchange as the loaded history.

API: `GET /api/v1/market/{snapshot,bars,movers,sessions,catalog,health}`, `GET /api/v1/news`, `GET /api/v1/calendar`,
`WS /api/v1/market/stream`, admin `GET/PUT /api/v1/admin/market/providers[/{name}]`. One upstream socket per exchange
and one polling loop feed every visitor (fan-out with bounded queues, per-IP and total connection caps, optional Origin
allowlist); heartbeats are watched and silent sockets reconnected with jittered exponential backoff; snapshots are
single-flight cached in Redis when `REDIS_URL` is set (memory otherwise); 429s are honoured. Live check against the real
exchanges: `python services/api/scripts/market_smoke.py`. All variables are in [`.env.example`](.env.example).

## Live demo (GitHub Pages)

The web front end is published at **https://devsites007.github.io/TradingWave15/**. It is a static build that works fully
without the API: market data comes from the `data` branch (workflow `Market data`), and Terminal, Backtest lab, Paper
trading and WaveAI run in the browser for signed-out visitors (`/app/terminal`, `/app/backtest`, `/app/paper`,
`/app/waveai`). The API set through the repository variable `NEXT_PUBLIC_API_URL` (default
`https://tradingwave-api-0jvs.onrender.com/api/v1`) is used for accounts, saved strategies, billing and the keyed WaveAI
gateway, and as an optional extra market-data source.

Diagrams are written in [Mermaid](https://mermaid.js.org/) and render directly on GitHub.

## License

Proprietary. Copyright © 2026 TradingWave. All rights reserved. See [LICENSE](LICENSE).

## WaveAI: free LLM failover chain

WaveAI drafts strategies through an LLM gateway (`services/api/tw_api/modules/ai/gateway.py`) that tries free-tier providers in priority order and switches automatically when one runs out of quota:

| Priority | Provider | Key env var | Default model (override with `<ID>_MODEL`) |
|---|---|---|---|
| 1 | Google Gemini | `GEMINI_API_KEY` | `gemini-2.5-flash` |
| 2 | Groq | `GROQ_API_KEY` | `llama-3.3-70b-versatile` |
| 3 | OpenRouter (free models) | `OPENROUTER_API_KEY` | `google/gemma-4-31b-it:free` |
| 4 | Cerebras | `CEREBRAS_API_KEY` | `llama-3.3-70b` |
| 5 | Mistral | `MISTRAL_API_KEY` | `mistral-small-latest` |
| 6 | GitHub Models | `GITHUB_MODELS_TOKEN` | `openai/gpt-4o-mini` |
| 7 | Rule-based parser | — | always on, no key |

**v15 browser chain (no key, API asleep):** if the API is unreachable or the visitor is signed out, WaveAI answers through Pollinations (keyless) → LLM7 (keyless free tier) → built-in educational answers, with the same guardrails (pre- and post-filters, SEBI-style disclaimer) and the answering provider shown on each reply (`apps/web/lib/waveai-free.ts`).

- Reorder or trim with `LLM_PRIORITY=groq,gemini,...`. Providers without a key are skipped.
- A 429/402/quota error puts a provider on cooldown (`LLM_COOLDOWN_SECONDS`, default 900, or longer if the provider sends `Retry-After`); timeouts and 5xx get a 60-second cooldown; the request moves straight to the next provider.
- Every LLM draft must pass the Strategy DSL validator; invalid output is discarded and the rule-based parser answers instead.
- `GET /api/v1/ai/providers` shows the live chain (never keys); `GET /api/v1/ai/status` tells the UI whether an LLM is configured, and each reply is labelled with the provider and model that wrote it, or "Rule-based".
- With no key configured, every agent still works in rule-based mode, and the UI says so.
- Set `AI_REQUIRE_NO_TRAINING=true` and list verified providers in `LLM_NO_TRAINING_PROVIDERS` to call only providers whose terms exclude training on prompts.

### WaveAI agents and permissions (Phase 8)

Seven agents (strategy builder, backtest explainer, research, analytics, risk monitor, portfolio, developer support) work through an allow-listed tool registry (`services/api/tw_api/modules/ai/tools.py`):

- **Read** tools run immediately: strategies, backtests, paper accounts, indicator catalogue, instruments, market data.
- **Write** tools only create a proposal: save a draft strategy, start a backtest, start a paper deployment. Each runs only when the same user presses **Confirm** (`POST /api/v1/ai/actions/{id}/confirm`).
- **Never**: orders, live deployment, risk-limit or kill-switch changes. These tools can't be registered or called, and `tests/test_ai_security.py` proves it.
- Advice, price predictions and return claims are refused; replies are filtered and carry a SEBI-style disclaimer. Every turn is in the hash-chained audit log with PII redacted. Usage is metered per user and org (`GET /api/v1/ai/usage`).

Details: [docs/08-waveai.md](docs/08-waveai.md).
