# TradingWave v15 — Real data only, free sources, automatic failover

Status: implemented. No paid service and no API key is required for any public page. The Render API is optional.

## 1. What changed

* **No fabricated data anywhere on the public site.** The "AWAITING FEED" placeholders, the "Illustrative" status and the
  synthetic backtest / paper paths on the public site are gone. Every number is a real value from a named source, labelled
  `LIVE`, `DELAYED`, `MARKET CLOSED`, `STALE`, `DAILY REFERENCE` or `OFFLINE` (no number).
* **A scheduled data pipeline** (`.github/workflows/market-data.yml` → `scripts/market-data/fetch.py`, Python stdlib only)
  fetches data server-side and publishes JSON to the `data` branch. The browser reads it from
  `https://raw.githubusercontent.com/<owner>/<repo>/data/v1/…` and fails over to
  `https://cdn.jsdelivr.net/gh/<owner>/<repo>@data/v1/…`, then to the optional TradingWave API on Render.
* **Browser-side live sources** where CORS allows: crypto WebSockets, FX reference fallbacks, keyless LLMs.
* **Browser engines** for backtesting (`apps/web/lib/engine.ts`) and paper trading (`components/lab/PaperLab.tsx`) on
  real bars/quotes, usable signed out at `/app/backtest`, `/app/paper`, `/app/waveai`, `/app/terminal`.
* **Public status page** `/data-sources`: each provider's health on the last pipeline run, live browser checks, chains,
  cadence, per-instrument "answered by / attempts", and licence caveats.

## 2. Sources and failover chains

A source that rate-limits (HTTP 429/403) is *tripped* for the rest of the run (circuit breaker) and the next source
answers. If every source fails, the previous run's value is kept and marked `STALE` (with its original `fetched_at`).
A drill can be run from the Actions tab with `disable_providers=yahoo_q1,yahoo_q2`.

| Data | Chain (first that answers wins) | Status label |
|---|---|---|
| NIFTY 50, BANK NIFTY, FINNIFTY, SENSEX, NIFTY IT, NIFTY Midcap 100, India VIX | Yahoo chart query1 → query2 → CNBC quote → Moneycontrol price feed → Stooq → NSE `allIndices` → last good | DELAYED / MARKET CLOSED / STALE |
| 50 NIFTY 50 constituents (+ gainers, losers, most active, highest volume, most volatile — computed in the browser) | Yahoo (`SYM.NS`) → CNBC (`SYM-IN`) → Moneycontrol (where a code is known) → NSE `equity-stockIndices` → last good | DELAYED / MARKET CLOSED / STALE |
| S&P 500, Nasdaq 100/Composite, Dow, FTSE 100, DAX, CAC 40, STOXX 600, Nikkei 225, Hang Seng, SSE, KOSPI | Yahoo → CNBC → Stooq → last good | DELAYED / MARKET CLOSED |
| Gold, silver, copper (COMEX), WTI, natural gas (NYMEX), Brent (ICE) — **global front-month futures, not MCX** | Yahoo (`GC=F` …) → CNBC (`@GC.1` …) → last good | DELAYED |
| USD/INR, EUR/USD, GBP/USD, USD/JPY, AUD/USD, USD/CHF, USD/CAD, EUR/INR, GBP/INR | Yahoo → CNBC → (browser) Frankfurter/ECB → (browser) open.er-api.com | DELAYED (DAILY REFERENCE on browser fallback) |
| BTC, ETH, SOL, XRP | (browser) Coinbase WebSocket → Kraken WebSocket v2 → Coinbase REST → Binance REST → CoinGecko → pipeline snapshot (Coinbase → Kraken REST) | LIVE only on a WebSocket tick, DELAYED otherwise |
| Chart history 5m · 15m · 30m · 1h · 4h · 1D · 1W | Yahoo chart (`5d/5m`, `1mo/60m`, `1y/1d`, `5y/1wk`) → CNBC charts (`5D`, `1Y`, `5Y`) → Stooq daily/weekly CSV → last good. 15m/30m are aggregated from 5m, 4h from 1h (marked `derived_from`). Crypto charts come straight from Coinbase REST candles in the browser (1m…1W). | DELAYED |
| News | Economic Times (markets, economy), Mint (markets, economy), Business Standard, BusinessLine, Google News topic searches (incl. Moneycontrol stories — Moneycontrol's own RSS stopped updating in 2024). Deduplicated by link and normalised headline; tags from headline words. | headline + time + link |
| Economic calendar | `nfs.faireconomy.media/ff_calendar_thisweek.json` → `cdn-nfs` mirror → `…thisweek.xml` → last good | DELAYED / STALE |
| WaveAI | Render API gateway (Gemini → Groq → OpenRouter free → Cerebras → Mistral → GitHub Models, keys on Render) → Pollinations (keyless) → LLM7 (keyless free tier) → built-in educational answers | provider named on every reply |

Order was chosen from what actually answered when tested on 11 Dec 2026: Yahoo chart answered for all 84 non-crypto
instruments; with Yahoo disabled, CNBC answered for all but SENSEX (CNBC quote not entitled — Moneycontrol answered) and
EICHERMOT (no CNBC symbol — Moneycontrol answered). NSE returned HTTP 403 (Akamai bot wall) from datacenter IPs and
Stooq's CSV endpoints now sit behind a JavaScript check, so both are late fallbacks that usually fail; they are kept
because they cost nothing when unused. Yahoo's `chartPreviousClose` can lag a session, so the previous close is taken from
the daily bars (`5d/1d`) bucketed in the venue's own time zone.

## 3. Cadence

| Schedule (UTC cron) | IST | What runs |
|---|---|---|
| `*/5 3-10 * * 1-5` | every 5 min, 08:30–16:25 Mon–Fri | quotes for all 88 instruments, 5m bars (charted instruments) every run while their market is open |
| `17,47 * * * *` | every 30 min, always | same; outside sessions 5m bars refresh at most every 3 h |
| per series | — | 1h bars every 30 min · 1D hourly · 1W every 6 h · stock 5m hourly, stock 1D every 3 h · calendar at most hourly · news every run |
| on push to `scripts/market-data/**`, and `workflow_dispatch` (`force_bars`, `disable_providers`) | — | full run |

GitHub may start scheduled runs several minutes late at busy times, and disables schedules in repositories with no
activity for 60 days (re-enable from the Actions tab). The browser re-polls the snapshot every 60 s and labels a value
`STALE` when it is older than 45 minutes while its market is open.

## 4. Data contract (`data` branch, `v1/`)

* `snapshot.json` — `{generated_at, counts, run, quotes: {ID: {price, change, change_pct, prev_close, open, high, low, volume, as_of, fetched_at, status, provider, source, source_url, change_basis, attempts[], market}}}`
* `bars/<ID>_<tf>.json` — `{id, tf, provider, source, fetched_at, as_of, stale, derived_from, session, bars: [{t,o,h,l,c,v}]}` (`NSE:M&M` → `NSE__MANDM`)
* `news.json`, `calendar.json`, `catalog.json`, `status.json` (per-provider ok/fail/p50/last error/state for the run)

## 5. Licence and terms caveats (read this)

* **Yahoo Finance, CNBC, Moneycontrol, Stooq and the NSE website JSON are unofficial, undocumented endpoints.** They have
  no published API licence for redistribution, can change or block access without notice, and their terms generally
  restrict automated or commercial use. TradingWave uses them for attributed, delayed, educational display; a commercial
  launch needs a licensed vendor (exchange-approved data for NSE/BSE/MCX).
* NSE's terms prohibit automated access to nseindia.com without permission; it is the last fallback and is usually blocked.
* Coinbase and Kraken publish public market-data APIs; Binance/CoinGecko are used only as browser fallbacks (CoinGecko's
  free tier is rate-limited, Binance is geo-restricted in some countries).
* News: headline, time and link only, never article text. Calendar: Forex Factory's public weekly export, attributed,
  polled at most hourly as its operator requests.
* Pollinations allows about one anonymous reply per 45 s per visitor IP; LLM7's keyless tier has a per-IP token allowance.
  WaveAI respects `Retry-After`, cools the provider down and moves to the next one.
* Not available for free and therefore not shown: tick-level NSE/BSE quotes, MCX contract prices, option chains, open
  interest, Greeks, market cap/fundamentals, Indian economic releases.

## 6. Backtesting and paper trading on the static site

* `/app/backtest` runs `lib/engine.ts` in the browser on real bars from the data branch (Coinbase REST for crypto): signal
  on close, fill next open ± slippage, pessimistic intrabar stops/targets/trailing, partial booking, intraday square-off,
  Indian reference charges (IN-2026.04, same rates as wave-core), metrics, equity/drawdown, ledger and a SHA-256 result hash.
  Signed-in users can run their saved strategies' DSL; the API engine (which uses wave-core's synthetic bars) is kept
  only inside a collapsed panel labelled *synthetic bars — logic testing only*.
* `/app/paper` is a browser paper account (₹10,00,000 virtual, localStorage): market orders fill at the latest delayed
  price + 5 bps only while the instrument's session is open; limit orders fill when a newer quote crosses; delivery
  forbids short selling; charges applied. The API's synthetic paper deployments are likewise collapsed and labelled.

## 7. WaveAI guardrails (browser chain)

Pre-filter refuses buy/sell/hold advice, predictions/price targets, return promises and order placement before any model
is called; a post-filter withholds replies that slip into advice; every reply ends with the SEBI-style disclaimer and shows
"Answered by <provider · model>" plus the chain that was tried. The model also receives the delayed market snapshot
(with its timestamp) so it can describe the day's moves factually.

## 8. What the owner can add (optional, free tiers)

Set on the Render service (Environment) to enable the API gateway's LLMs: `GEMINI_API_KEY`, `GROQ_API_KEY`,
`OPENROUTER_API_KEY`, `CEREBRAS_API_KEY`, `MISTRAL_API_KEY`, `GITHUB_MODELS_TOKEN` (optionally `LLM_PRIORITY`). The public
site does not need any of them. Repository variable `NEXT_PUBLIC_API_URL` still points the site at the API.
