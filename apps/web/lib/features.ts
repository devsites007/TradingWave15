/* Product pages. Every statement here maps to shipped code or is marked as planned. */
export interface Feature {
  slug: string; title: string; eyebrow: string; lead: string; status: string; appHref: string; appLabel: string;
  shipped: { t: string; d: string }[]; steps: string[]; planned?: string[]; note?: string;
}

export const FEATURES: Feature[] = [
  {
    slug: "strategy-builder", title: "Visual Strategy Builder", eyebrow: "Create", status: "Available now",
    lead: "Write trading rules as blocks, in plain English or as JSON — all three produce the same versioned strategy, checked by a validator before it can run.",
    appHref: "/app/strategies", appLabel: "Open Strategy Studio",
    shipped: [
      { t: "Condition blocks", d: "Drag indicator, price and value operands; compare with >, <, ≥, ≤, crosses above or crosses below; nest AND/OR groups for entry and exit." },
      { t: "Risk on every strategy", d: "Stop-loss, target, trailing stop and partial profit booking are part of the strategy itself, not an afterthought." },
      { t: "Sizing and sessions", d: "Size by fixed quantity, % of capital, fixed amount, lots or % risk; set session start, end and square-off times." },
      { t: "Strategy DSL v1", d: "Every save creates a new version of a diffable, portable JSON document, so any backtest can be traced to the exact rules it ran." },
      { t: "Indicator library", d: "EMA, SMA, WMA, DEMA, TEMA, HMA, RSI, MACD, Stochastic, CCI, MFI, OBV, ATR, Bollinger, Keltner, Donchian, Supertrend, ADX, Aroon, PSAR, Ichimoku, VWAP and more — all causal and unit-tested." },
    ],
    steps: ["Pick instruments and a timeframe", "Build entry and exit conditions", "Set stop, target, trailing and sizing", "Validate, then save a version"],
  },
  {
    slug: "ai-strategy", title: "AI Strategy Creation with WaveAI", eyebrow: "Draft with AI", status: "Available now",
    lead: "Describe an idea in plain language. WaveAI drafts the rules, lists what is missing and the assumptions it made, and waits for you to confirm — it never places a trade.",
    appHref: "/app/waveai", appLabel: "Open WaveAI",
    shipped: [
      { t: "Draft in Strategy Studio", d: "The AI tab of the strategy editor turns a plain-English idea into the strategy format, lists what is missing and the assumptions made, and saves nothing until you confirm." },
      { t: "Free model chain", d: "The WaveAI chat answers through keyless free models (Pollinations, then LLM7) with automatic failover, uses the real delayed market snapshot for context, and names the model that replied." },
      { t: "Hard limits", d: "No AI path can place orders, deploy live, change risk limits, or touch brokers or funds." },
      { t: "Guardrails", d: "Requests for buy/sell advice or promised returns are refused; outputs are filtered and carry a disclaimer." },
      { t: "Works without a model key", d: "If every free model is busy, WaveAI says so and answers from its built-in educational notes, labelled as such." },
    ],
    steps: ["Describe the idea in the strategy editor's AI tab", "Review the drafted rules, gaps and assumptions", "Confirm to save it as a strategy", "Backtest it on real history"],
    note: "WaveAI output is not investment advice.",
  },
  {
    slug: "backtesting", title: "Advanced Backtesting", eyebrow: "Test", status: "Available now",
    lead: "A deterministic engine that replays your exact strategy version bar by bar, with Indian transaction charges and slippage, and gives the same result every time.",
    appHref: "/app/backtest", appLabel: "Run a backtest",
    shipped: [
      { t: "Reproducible", d: "Each run records its inputs and a result hash, so the same strategy, data and settings always reproduce the same numbers." },
      { t: "Indian charges", d: "Versioned schedules for equity intraday, delivery and F&O futures: brokerage, STT, exchange charges, SEBI fees, GST and stamp duty." },
      { t: "Full analytics", d: "Net P&L, CAGR, max drawdown, Sharpe, Sortino, win rate, profit factor, expectancy and total charges, with equity and drawdown curves and a trade ledger." },
      { t: "Causal indicators", d: "No indicator can see the future: every value is tested to depend only on bars up to its own." },
    ],
    steps: ["Choose a saved strategy or a starter rule", "Pick the instrument, timeframe, capital and slippage", "Pick the charge model", "Read metrics, curves and every trade"],
    note: "The public Backtest lab runs in your browser on real historical bars (daily for a year, weekly for five years, intraday for five sessions) from Yahoo Finance with CNBC and Stooq as fallbacks. Simulated results do not guarantee future returns.",
  },
  {
    slug: "paper-trading", title: "Paper Trading", eyebrow: "Rehearse", status: "Available now",
    lead: "Trade a virtual ₹10,00,000 account at real, delayed market prices — market and limit orders, positions and P&L — before a single rupee is at risk.",
    appHref: "/app/paper", appLabel: "Open paper trading",
    shipped: [
      { t: "Virtual account", d: "₹10,00,000 of virtual cash kept in your browser; reset it whenever you like." },
      { t: "Real prices, real sessions", d: "Market orders fill at the latest real delayed quote, and only while that instrument's exchange is open; limit orders fill when a fresh quote crosses the limit." },
      { t: "Positions & P&L", d: "Open positions, order history with source and quote time, Indian charges, and realised and unrealised P&L — non-INR instruments valued at live FX." },
      { t: "No broker egress", d: "Paper trading never sends anything to a broker." },
    ],
    steps: ["Pick an instrument", "Place a market or limit order", "Monitor orders, positions and P&L", "Compare with your backtest"],
  },
  {
    slug: "brokers", title: "Multi-Broker Integration", eyebrow: "Connect", status: "Angel One read-only today",
    lead: "Link your broker account to see funds, positions, holdings and order history next to your strategies. Order placement stays locked until regulatory and broker approval.",
    appHref: "/app/brokers", appLabel: "Link a broker",
    shipped: [
      { t: "Angel One SmartAPI", d: "Read-only linking: profile, funds, positions, holdings, order and trade book, quotes. Sessions expire at midnight IST as SmartAPI requires." },
      { t: "Sealed credentials", d: "Broker keys and tokens are encrypted with AES-256-GCM under rotating key ids and never appear in logs." },
      { t: "Broker-agnostic adapter", d: "A single adapter contract with normalised errors and a conformance test suite, so additional brokers plug in the same way." },
    ],
    steps: ["Add your SmartAPI key and client code", "Authenticate with PIN and TOTP", "View funds, positions and holdings", "Re-authenticate daily"],
    planned: ["Additional Indian brokers after integration and legal review", "Live order placement only after the SEBI retail algo framework review, exchange approval and broker empanelment"],
    note: "Live trading is subject to eligibility, regulatory and broker approval.",
  },
  {
    slug: "risk-management", title: "Advanced Risk Management", eyebrow: "Protect", status: "Core controls available",
    lead: "Risk is designed into every layer: rules carry their own exits, accounts are protected by MFA and roles, every action is audited, and live execution is locked behind a regulatory gate.",
    appHref: "/app/strategies", appLabel: "Set strategy risk",
    shipped: [
      { t: "Per-strategy exits", d: "Stop-loss, target, trailing stop and partial booking enforced by the backtester." },
      { t: "Risk-based sizing", d: "Size positions by % of capital at risk, fixed amount, quantity or lots." },
      { t: "Account security", d: "TOTP two-factor authentication, role-based access, organisation tenancy and rate limiting." },
      { t: "Immutable audit trail", d: "A hash-chained audit log records sign-ins, strategy changes, deployments, broker links and admin actions, with chain verification." },
      { t: "Live trading locked", d: "No API route places orders; the setting cannot be enabled in production before the regulatory gate." },
    ],
    steps: ["Define exits in the strategy", "Choose a sizing mode", "Rehearse in paper trading", "Review the audit trail"],
    planned: ["Pre-trade risk checks, daily loss limits and a kill switch with maker-checker release (with live execution, Phase 7)"],
  },
];

export const feature = (slug: string) => FEATURES.find((f) => f.slug === slug);
