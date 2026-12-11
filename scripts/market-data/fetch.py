#!/usr/bin/env python3
"""TradingWave v15 public market-data pipeline (runs in GitHub Actions, stdlib only).

Fetches real market data server-side from free, keyless sources, each instrument through a priority chain that fails
over automatically, and writes JSON snapshots that the static site reads from the repository's ``data`` branch.

    python scripts/market-data/fetch.py --out data-out [--only quotes,bars,news,calendar]

Chains (first source that answers wins; a provider that rate-limits is tripped for the rest of the run):
  quotes  Yahoo chart query1 -> Yahoo chart query2 -> CNBC quote -> Moneycontrol price feed -> Stooq -> NSE -> last good (STALE)
  bars    Yahoo chart query1 -> Yahoo chart query2 -> CNBC charts -> Stooq (daily) -> last good (STALE)
  crypto  Coinbase Exchange REST -> Kraken REST -> last good
  news    Economic Times, Moneycontrol, LiveMint, Business Standard, Google News (RSS), merged + deduplicated
  calendar Forex Factory weekly JSON (nfs.faireconomy.media) -> CDN mirror -> XML -> last good

Yahoo, CNBC, Moneycontrol, Stooq and NSE endpoints are unofficial public endpoints without a published API licence.
Values are labelled DELAYED (or MARKET CLOSED / STALE) and attributed; see docs/12-v15-real-data.md.
"""

from __future__ import annotations

import argparse
import concurrent.futures as cf
import email.utils
import gzip
import html
import importlib.util
import json
import os
import re
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import instruments as INS  # noqa: E402

ROOT = HERE.parent.parent
_spec = importlib.util.spec_from_file_location("tw_sessions", ROOT / "services/api/tw_api/modules/market_gateway/sessions.py")
SESS = importlib.util.module_from_spec(_spec)  # type: ignore[arg-type]
sys.modules["tw_sessions"] = SESS
_spec.loader.exec_module(SESS)  # type: ignore[union-attr]

SCHEMA = 1
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
NOW = time.time()

# ----------------------------------------------------------------------------------------------- provider health
PROVIDERS: dict[str, dict[str, Any]] = {
    "yahoo_q1": {"label": "Yahoo Finance chart API (query1)", "url": "https://finance.yahoo.com", "terms": "Unofficial endpoint; Yahoo terms restrict commercial reuse. Attributed, delayed."},
    "yahoo_q2": {"label": "Yahoo Finance chart API (query2)", "url": "https://finance.yahoo.com", "terms": "Unofficial endpoint (mirror of query1)."},
    "cnbc": {"label": "CNBC quote & chart service", "url": "https://www.cnbc.com/markets/", "terms": "Unofficial public endpoint; delayed exchange data, attributed."},
    "moneycontrol": {"label": "Moneycontrol price feed", "url": "https://www.moneycontrol.com/markets/indian-indices/", "terms": "Unofficial public endpoint; attributed."},
    "stooq": {"label": "Stooq", "url": "https://stooq.com", "terms": "Free CSV quotes/history; attributed."},
    "nse": {"label": "NSE India public JSON", "url": "https://www.nseindia.com", "terms": "Unofficial; NSE website terms prohibit automated access without permission. Used only as a late fallback."},
    "coinbase": {"label": "Coinbase Exchange public REST", "url": "https://exchange.coinbase.com", "terms": "Public market data API."},
    "kraken": {"label": "Kraken public REST", "url": "https://www.kraken.com", "terms": "Public market data API."},
    "news_rss": {"label": "Publisher RSS feeds", "url": "", "terms": "Headline, time and link only; articles stay with the publisher."},
    "forexfactory": {"label": "Forex Factory calendar (faireconomy.media)", "url": "https://www.forexfactory.com/calendar", "terms": "Public weekly export; attributed; fetched at most hourly."},
}
_lock = threading.Lock()
STATS: dict[str, dict[str, Any]] = {k: {"ok": 0, "fail": 0, "last_error": None, "last_ok": None, "ms": [], "tripped": False} for k in PROVIDERS}


def _rec(p: str, ok: bool, ms: float, err: str | None = None, trip: bool = False) -> None:
    with _lock:
        s = STATS[p]
        s["ms"].append(ms)
        if ok:
            s["ok"] += 1
            s["last_ok"] = time.time()
        else:
            s["fail"] += 1
            s["last_error"] = (err or "error")[:160]
            if trip:
                s["tripped"] = True


for _p in filter(None, os.environ.get("TW_DISABLE_PROVIDERS", "").split(",")):   # failover drills: TW_DISABLE_PROVIDERS=yahoo_q1,yahoo_q2
    if _p in STATS:
        STATS[_p]["tripped"] = True
        STATS[_p]["last_error"] = "disabled for this run (TW_DISABLE_PROVIDERS)"


def tripped(p: str) -> bool:
    return STATS[p]["tripped"]


class Http(Exception):
    def __init__(self, code: int, msg: str = ""):
        super().__init__(f"HTTP {code} {msg}".strip())
        self.code = code


_cookies: dict[str, str] = {}


def get(url: str, provider: str, timeout: float = 15, headers: dict[str, str] | None = None, raw: bool = False) -> Any:
    """GET with provider bookkeeping. 429/403 trips the provider for the rest of the run (circuit breaker)."""
    if tripped(provider):
        raise Http(0, "skipped: provider tripped earlier in this run")
    h = {"User-Agent": UA, "Accept": "application/json,text/plain,*/*", "Accept-Encoding": "gzip", "Accept-Language": "en-US,en;q=0.9"}
    if headers:
        h.update(headers)
    host = urllib.parse.urlparse(url).netloc
    if host in _cookies:
        h["Cookie"] = _cookies[host]
    t0 = time.time()
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=timeout) as r:
            body = r.read()
            if r.headers.get("Content-Encoding") == "gzip":
                body = gzip.decompress(body)
            sc = r.headers.get_all("Set-Cookie") or []
            if sc:
                _cookies[host] = "; ".join(c.split(";", 1)[0] for c in sc)
    except urllib.error.HTTPError as e:
        _rec(provider, False, (time.time() - t0) * 1000, f"HTTP {e.code}", trip=e.code in (401, 403, 429))
        raise Http(e.code) from None
    except Exception as e:  # noqa: BLE001
        _rec(provider, False, (time.time() - t0) * 1000, type(e).__name__ + ": " + str(e)[:80])
        raise
    _rec(provider, True, (time.time() - t0) * 1000)
    if raw:
        return body
    txt = body.decode("utf-8", "replace")
    if txt.lstrip().startswith("<") and not raw:
        _rec(provider, False, 0, "HTML instead of data (bot wall)")
        raise Http(0, "html")
    return json.loads(txt)


# ----------------------------------------------------------------------------------------------- helpers
def num(x: Any) -> float | None:
    if x is None:
        return None
    if isinstance(x, (int, float)):
        return float(x) if x == x else None
    s = str(x).replace(",", "").replace("%", "").replace("+", "").strip()
    if s in ("", "-", "--", "UNCH", "N/A"):
        return 0.0 if s == "UNCH" else None
    try:
        return float(s)
    except ValueError:
        return None


def rnd(x: float | None, d: int) -> float | None:
    return None if x is None else round(x, max(d, 2) + 2)


def session_state(sess_id: str) -> dict[str, Any]:
    s = SESS.status(sess_id)
    return {"state": s["state"], "next_change": s["next_change"], "tz": s["tz"], "hours": s["hours"], "holiday": s["holiday"],
            "holidays_verified": s["holidays_verified"], "mode": s["mode"]}


def status_for(inst: dict[str, Any], as_of: float | None, stale: bool) -> str:
    if stale:
        return "stale"
    st = session_state(inst["session"])["state"]
    if inst["kind"] == "crypto":
        return "delayed"
    if st != "open":
        return "market_closed"
    # open market: data older than 45 minutes is stale
    if as_of and NOW - as_of > 45 * 60:
        return "stale"
    return "delayed"


# ----------------------------------------------------------------------------------------------- Yahoo
def yahoo_chart(sym: str, rng: str, interval: str) -> dict[str, Any]:
    last: Exception | None = None
    for p, host in (("yahoo_q1", "query1"), ("yahoo_q2", "query2")):
        if tripped(p):
            continue
        url = f"https://{host}.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(sym)}?range={rng}&interval={interval}&includePrePost=false&events=div%2Csplits"
        try:
            d = get(url, p, timeout=12)
            res = (d.get("chart") or {}).get("result") or []
            if not res:
                raise Http(0, "empty result")
            res[0]["_provider"] = p
            return res[0]
        except Exception as e:  # noqa: BLE001
            last = e
    raise last or Http(0, "yahoo unavailable")


def yahoo_bars(r: dict[str, Any]) -> list[dict[str, float]]:
    ts = r.get("timestamp") or []
    q = ((r.get("indicators") or {}).get("quote") or [{}])[0]
    out = []
    for i, t in enumerate(ts):
        o, h, lo, c = (q.get(k, [None] * len(ts))[i] for k in ("open", "high", "low", "close"))
        v = (q.get("volume") or [0] * len(ts))[i] or 0
        if None in (o, h, lo, c):
            continue
        out.append({"t": int(t), "o": o, "h": h, "l": lo, "c": c, "v": float(v)})
    return out


def quote_from_yahoo(inst: dict[str, Any]) -> dict[str, Any]:
    """Live-ish price from the chart meta; previous close from the DAILY bars (the meta's previousClose can lag a day)."""
    r = yahoo_chart(inst["src"]["yahoo"], "5d", "1d")
    m = r["meta"]
    price = num(m.get("regularMarketPrice"))
    t_last = num(m.get("regularMarketTime"))
    if price is None or not t_last:
        raise Http(0, "no price")
    try:   # bucket days in the venue's own zone as Yahoo reports it (FX daily bars are stamped 00:00 London)
        tz = SESS.ZoneInfo(m.get("exchangeTimezoneName") or SESS.EXCHANGES[inst["session"]].tz)
    except Exception:  # noqa: BLE001
        tz = SESS.ZoneInfo(SESS.EXCHANGES[inst["session"]].tz)
    day = datetime.fromtimestamp(t_last, tz).date()
    bars = yahoo_bars(r)
    prior = [b for b in bars if datetime.fromtimestamp(b["t"], tz).date() < day]
    today = [b for b in bars if datetime.fromtimestamp(b["t"], tz).date() == day]
    prev = prior[-1]["c"] if prior else num(m.get("chartPreviousClose"))
    tb = today[-1] if today else None
    return {"price": price, "prev_close": prev, "open": tb["o"] if tb else None,
            "high": num(m.get("regularMarketDayHigh")) or (tb["h"] if tb else None),
            "low": num(m.get("regularMarketDayLow")) or (tb["l"] if tb else None),
            "volume": num(m.get("regularMarketVolume")) or (tb["v"] if tb else None), "as_of": t_last,
            "provider": r["_provider"], "intraday": None}


# ----------------------------------------------------------------------------------------------- CNBC
def cnbc_quotes(syms: list[str]) -> dict[str, dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    for i in range(0, len(syms), 40):
        chunk = syms[i:i + 40]
        url = ("https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols="
               + urllib.parse.quote("|".join(chunk), safe="|") + "&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json")
        try:
            d = get(url, "cnbc", timeout=15)
        except Exception:  # noqa: BLE001
            continue
        for q in (d.get("FormattedQuoteResult") or {}).get("FormattedQuote") or []:
            if q.get("code") != 0 or num(q.get("last")) is None:
                continue
            as_of = None
            lt = q.get("last_time") or ""
            try:
                as_of = datetime.strptime(re.sub(r"\.\d+", "", lt), "%Y-%m-%dT%H:%M:%S%z").timestamp()
            except ValueError:
                pass
            out[q["symbol"]] = {"price": num(q.get("last")), "prev_close": num(q.get("previous_day_closing")), "open": num(q.get("open")),
                                "high": num(q.get("high")), "low": num(q.get("low")), "volume": num(q.get("volume")), "as_of": as_of,
                                "provider": "cnbc"}
    return out


def cnbc_chart(sym: str, rng: str) -> list[dict[str, float]]:
    d = get(f"https://ts-api.cnbc.com/harmony/app/charts/{rng}.json?symbol={urllib.parse.quote(sym)}", "cnbc", timeout=20)
    out = []
    for b in (d.get("barData") or {}).get("priceBars") or []:
        o, h, lo, c = (num(b.get(k)) for k in ("open", "high", "low", "close"))
        if None in (o, h, lo, c):
            continue
        out.append({"t": int(b["tradeTimeinMills"]) // 1000, "o": o, "h": h, "l": lo, "c": c, "v": float(b.get("volume") or 0)})
    if not out:
        raise Http(0, "no bars")
    return out


# ----------------------------------------------------------------------------------------------- Moneycontrol / Stooq / NSE
def quote_from_mc(inst: dict[str, Any]) -> dict[str, Any]:
    if inst["src"].get("mc"):
        d = get(f"https://priceapi.moneycontrol.com/pricefeed/notapplicable/inidicesindia/{urllib.parse.quote(inst['src']['mc'])}", "moneycontrol")["data"]
        price, prev = num(d.get("pricecurrent")), num(d.get("priceprevclose"))
        hi, lo, op = num(d.get("HIGH")), num(d.get("LOW")), num(d.get("OPEN"))
    elif inst["src"].get("mc_stock"):
        d = get(f"https://priceapi.moneycontrol.com/pricefeed/nse/equitycash/{inst['src']['mc_stock']}", "moneycontrol")["data"]
        price, prev = num(d.get("pricecurrent")), num(d.get("priceprevclose"))
        hi, lo, op = num(d.get("HP")), num(d.get("LP")), num(d.get("OPN"))
    else:
        raise Http(0, "no symbol")
    if not d or price is None:
        raise Http(0, "no data")
    as_of = None
    try:
        as_of = datetime.strptime(str(d.get("lastupd")), "%Y-%m-%d %H:%M:%S").replace(tzinfo=SESS.ZoneInfo("Asia/Kolkata")).timestamp()
    except ValueError:
        pass
    return {"price": price, "prev_close": prev, "open": op, "high": hi, "low": lo, "volume": num(d.get("VOL") or d.get("volume")), "as_of": as_of, "provider": "moneycontrol"}


def quote_from_stooq(inst: dict[str, Any]) -> dict[str, Any]:
    sym = inst["src"].get("stooq")
    if not sym:
        raise Http(0, "no symbol")
    body = get(f"https://stooq.com/q/l/?s={urllib.parse.quote(sym)}&f=sd2t2ohlcvp&h&e=csv", "stooq", raw=True).decode()
    if body.lstrip().startswith("<"):
        _rec("stooq", False, 0, "HTML instead of CSV (bot wall)")
        raise Http(0, "html")
    rows = [r.split(",") for r in body.strip().splitlines()]
    hdr, val = rows[0], rows[1]
    rec = dict(zip([h.lower() for h in hdr], val))
    price = num(rec.get("close"))
    if price is None:
        raise Http(0, "N/D")
    return {"price": price, "prev_close": num(rec.get("prev")), "open": num(rec.get("open")), "high": num(rec.get("high")), "low": num(rec.get("low")),
            "volume": num(rec.get("volume")), "as_of": None, "provider": "stooq"}


_nse_primed = False


def _nse(path: str) -> Any:
    global _nse_primed
    if not _nse_primed:
        _nse_primed = True
        try:
            get("https://www.nseindia.com/", "nse", raw=True, headers={"Accept": "text/html"})
        except Exception:  # noqa: BLE001
            pass
    return get("https://www.nseindia.com" + path, "nse", headers={"Referer": "https://www.nseindia.com/"})


_nse_cache: dict[str, Any] = {}


def quote_from_nse(inst: dict[str, Any]) -> dict[str, Any]:
    key = inst["src"].get("nse")
    if not key:
        raise Http(0, "no symbol")
    if inst["kind"] == "index":
        if "all" not in _nse_cache:
            _nse_cache["all"] = {r["index"]: r for r in _nse("/api/allIndices")["data"]}
        r = _nse_cache["all"][key]
        return {"price": num(r["last"]), "prev_close": num(r.get("previousClose")), "open": num(r.get("open")), "high": num(r.get("high")),
                "low": num(r.get("low")), "volume": None, "as_of": None, "provider": "nse"}
    if "n50" not in _nse_cache:
        _nse_cache["n50"] = {r["symbol"]: r for r in _nse("/api/equity-stockIndices?index=NIFTY%2050")["data"]}
    r = _nse_cache["n50"][key]
    return {"price": num(r["lastPrice"]), "prev_close": num(r.get("previousClose")), "open": num(r.get("open")), "high": num(r.get("dayHigh")),
            "low": num(r.get("dayLow")), "volume": num(r.get("totalTradedVolume")), "as_of": None, "provider": "nse"}


# ----------------------------------------------------------------------------------------------- crypto
def crypto_quote(inst: dict[str, Any]) -> dict[str, Any]:
    try:
        pid = inst["src"]["coinbase"]
        t = get(f"https://api.exchange.coinbase.com/products/{pid}/ticker", "coinbase")
        s = get(f"https://api.exchange.coinbase.com/products/{pid}/stats", "coinbase")
        price, op = num(t["price"]), num(s["open"])
        as_of = None
        try:
            as_of = datetime.fromisoformat(t["time"].replace("Z", "+00:00")).timestamp()
        except (KeyError, ValueError):
            as_of = time.time()
        return {"price": price, "prev_close": op, "open": op, "high": num(s["high"]), "low": num(s["low"]), "volume": num(s["volume"]), "as_of": as_of,
                "provider": "coinbase", "change_basis": "vs 24h ago"}
    except Exception:  # noqa: BLE001
        pair = inst["src"]["kraken"]
        d = get(f"https://api.kraken.com/0/public/Ticker?pair={pair}", "kraken")
        r = next(iter(d["result"].values()))
        price, op = num(r["c"][0]), num(r["o"])
        return {"price": price, "prev_close": op, "open": op, "high": num(r["h"][1]), "low": num(r["l"][1]), "volume": num(r["v"][1]), "as_of": time.time(),
                "provider": "kraken", "change_basis": "vs today's open (UTC)"}


def crypto_bars(inst: dict[str, Any], tf: str) -> tuple[list[dict[str, float]], str]:
    gran = {"5m": 300, "1h": 3600, "1d": 86400}[tf]
    try:
        rows = get(f"https://api.exchange.coinbase.com/products/{inst['src']['coinbase']}/candles?granularity={gran}", "coinbase")
        bars = [{"t": int(r[0]), "o": r[3], "h": r[2], "l": r[1], "c": r[4], "v": r[5]} for r in rows]
        return sorted(bars, key=lambda b: b["t"]), "coinbase"
    except Exception:  # noqa: BLE001
        d = get(f"https://api.kraken.com/0/public/OHLC?pair={inst['src']['kraken']}&interval={gran // 60}", "kraken")
        rows = next(v for k, v in d["result"].items() if k != "last")
        return [{"t": int(r[0]), "o": float(r[1]), "h": float(r[2]), "l": float(r[3]), "c": float(r[4]), "v": float(r[6])} for r in rows], "kraken"


# ----------------------------------------------------------------------------------------------- quotes
def build_quote(inst: dict[str, Any], q: dict[str, Any] | None, prev: dict[str, Any] | None, attempts: list[str]) -> dict[str, Any]:
    stale = False
    if q is None:
        if prev and prev.get("price") is not None:
            q = {k: prev.get(k) for k in ("price", "prev_close", "open", "high", "low", "volume", "as_of")}
            q["provider"] = prev.get("provider")
            stale = True
        else:
            q = {"price": None, "prev_close": None, "open": None, "high": None, "low": None, "volume": None, "as_of": None, "provider": None}
    price, pc = q.get("price"), q.get("prev_close")
    chg = (price - pc) if (price is not None and pc) else None
    pct = (chg / pc * 100) if (chg is not None and pc) else None
    d = inst["decimals"]
    prov = q.get("provider")
    status = "offline" if price is None else status_for(inst, q.get("as_of"), stale)
    return {
        "id": inst["id"], "name": inst["name"], "short": inst["short"], "group": inst["group"], "kind": inst["kind"],
        "currency": inst["currency"], "decimals": d, "exchange": inst["session"], "exchange_name": inst["exchange_name"],
        "industry": inst["src"].get("industry"),
        "price": rnd(price, d), "change": rnd(chg, d), "change_pct": None if pct is None else round(pct, 4), "prev_close": rnd(pc, d),
        "open": rnd(q.get("open"), d), "high": rnd(q.get("high"), d), "low": rnd(q.get("low"), d), "volume": q.get("volume"),
        "as_of": q.get("as_of"), "fetched_at": (prev or {}).get("fetched_at") if stale else NOW,
        "status": status, "provider": prov, "source": PROVIDERS[prov]["label"] if prov in PROVIDERS else None,
        "source_url": PROVIDERS[prov]["url"] if prov in PROVIDERS else None,
        "change_basis": q.get("change_basis") or ("vs previous close" if pc else None),
        "attempts": attempts, "market": session_state(inst["session"]),
    }


def fetch_quotes(prev_q: dict[str, Any], intraday_out: dict[str, Any]) -> dict[str, Any]:
    items = [i for i in INS.ALL if i["kind"] != "crypto"]
    results: dict[str, dict[str, Any]] = {}
    attempts: dict[str, list[str]] = {i["id"]: [] for i in INS.ALL}

    # 1) Yahoo per instrument (also yields today's 5-minute bars)
    def y(inst: dict[str, Any]) -> None:
        if not inst["src"].get("yahoo") or (tripped("yahoo_q1") and tripped("yahoo_q2")):
            return
        try:
            q = quote_from_yahoo(inst)
            intraday_out[inst["id"]] = (q.pop("intraday"), q["provider"])
            results[inst["id"]] = q
            attempts[inst["id"]].append(q["provider"] + ":ok")
        except Exception as e:  # noqa: BLE001
            attempts[inst["id"]].append(f"yahoo:{str(e)[:40]}")

    with cf.ThreadPoolExecutor(6) as ex:
        list(ex.map(y, items))

    # 2) CNBC batch for everything Yahoo did not answer
    missing = [i for i in items if i["id"] not in results and i["src"].get("cnbc")]
    if missing:
        got = cnbc_quotes([i["src"]["cnbc"] for i in missing])
        for i in missing:
            q = got.get(i["src"]["cnbc"])
            if q:
                results[i["id"]] = q
            attempts[i["id"]].append("cnbc:" + ("ok" if q else "miss"))

    # 3) Moneycontrol, Stooq, NSE for what is still missing
    for fn, name in ((quote_from_mc, "moneycontrol"), (quote_from_stooq, "stooq"), (quote_from_nse, "nse")):
        for i in [i for i in items if i["id"] not in results]:
            if (name == "moneycontrol" and not (i["src"].get("mc") or i["src"].get("mc_stock"))) or (name == "stooq" and not i["src"].get("stooq")) \
                    or (name == "nse" and not i["src"].get("nse")) or tripped(name):
                continue
            try:
                results[i["id"]] = fn(i)
                attempts[i["id"]].append(name + ":ok")
            except Exception as e:  # noqa: BLE001
                attempts[i["id"]].append(f"{name}:{str(e)[:40]}")

    # crypto
    def c(inst: dict[str, Any]) -> None:
        try:
            results[inst["id"]] = crypto_quote(inst)
            attempts[inst["id"]].append(results[inst["id"]]["provider"] + ":ok")
        except Exception as e:  # noqa: BLE001
            attempts[inst["id"]].append(f"crypto:{str(e)[:40]}")

    with cf.ThreadPoolExecutor(4) as ex:
        list(ex.map(c, INS.CRYPTO))

    out = {}
    for inst in INS.ALL:
        out[inst["id"]] = build_quote(inst, results.get(inst["id"]), prev_q.get(inst["id"]), attempts[inst["id"]])
    return out


# ----------------------------------------------------------------------------------------------- bars
# timeframe -> (yahoo range, yahoo interval, cnbc range, refresh seconds)
TF = {
    "5m": ("5d", "5m", "5D", 0),
    "1h": ("1mo", "60m", None, 30 * 60),
    "1d": ("1y", "1d", "1Y", 60 * 60),
    "1w": ("5y", "1wk", "5Y", 6 * 3600),
}
STOCK_TF = {"5m": 60 * 60, "1d": 3 * 3600}


def agg(bars: list[dict[str, float]], sec: int, tz_off: int = 0) -> list[dict[str, float]]:
    out: list[dict[str, float]] = []
    for b in bars:
        k = (b["t"] + tz_off) // sec * sec - tz_off
        if out and out[-1]["t"] == k:
            o = out[-1]
            o["h"], o["l"], o["c"], o["v"] = max(o["h"], b["h"]), min(o["l"], b["l"]), b["c"], o["v"] + b["v"]
        else:
            out.append({"t": k, "o": b["o"], "h": b["h"], "l": b["l"], "c": b["c"], "v": b["v"]})
    return out


def clean(bars: list[dict[str, float]], d: int) -> list[dict[str, float]]:
    seen: dict[int, dict[str, float]] = {}
    for b in bars:
        seen[int(b["t"])] = {"t": int(b["t"]), **{k: round(float(b[k]), max(d, 2) + 2) for k in ("o", "h", "l", "c")}, "v": round(float(b["v"] or 0))}
    return [seen[k] for k in sorted(seen)]


def fetch_series(inst: dict[str, Any], tf: str) -> tuple[list[dict[str, float]], str, list[str]]:
    tried: list[str] = []
    if inst["kind"] == "crypto":
        if tf == "1w":
            b, p = crypto_bars(inst, "1d")
            return agg(b, 7 * 86400, 3 * 86400), p, [p + ":ok"]
        b, p = crypto_bars(inst, tf)
        return b, p, [p + ":ok"]
        
    rng, iv, crng, _ = TF[tf]
    if inst["src"].get("yahoo") and not (tripped("yahoo_q1") and tripped("yahoo_q2")):
        try:
            r = yahoo_chart(inst["src"]["yahoo"], rng, iv)
            b = yahoo_bars(r)
            if b:
                return b, r["_provider"], tried + [r["_provider"] + ":ok"]
            tried.append("yahoo:empty")
        except Exception as e:  # noqa: BLE001
            tried.append(f"yahoo:{str(e)[:40]}")
    if inst["src"].get("cnbc") and not tripped("cnbc"):
        try:
            if tf == "1h":
                b = agg(cnbc_chart(inst["src"]["cnbc"], "5D"), 3600, _tz_off(inst))
            else:
                b = cnbc_chart(inst["src"]["cnbc"], crng)
                if tf == "1d":
                    b = [x for x in b if x["t"] >= NOW - 400 * 86400]
            return b, "cnbc", tried + ["cnbc:ok"]
        except Exception as e:  # noqa: BLE001
            tried.append(f"cnbc:{str(e)[:40]}")
    if tf in ("1d", "1w") and inst["src"].get("stooq") and not tripped("stooq"):
        try:
            body = get(f"https://stooq.com/q/d/l/?s={urllib.parse.quote(inst['src']['stooq'])}&i={'d' if tf == '1d' else 'w'}", "stooq", raw=True).decode()
            if body.lstrip().startswith("<"):
                raise Http(0, "html")
            rows = [r.split(",") for r in body.strip().splitlines()[1:]]
            b = [{"t": int(datetime.strptime(r[0], "%Y-%m-%d").replace(tzinfo=timezone.utc).timestamp()), "o": float(r[1]), "h": float(r[2]),
                  "l": float(r[3]), "c": float(r[4]), "v": float(r[5]) if len(r) > 5 and r[5] else 0.0} for r in rows]
            return b[-260 if tf == "1d" else -270:], "stooq", tried + ["stooq:ok"]
        except Exception as e:  # noqa: BLE001
            tried.append(f"stooq:{str(e)[:40]}")
    raise Http(0, "; ".join(tried) or "no source")


def _tz_off(inst: dict[str, Any]) -> int:
    tz = SESS.EXCHANGES[inst["session"]].tz
    return int(datetime.now(SESS.ZoneInfo(tz)).utcoffset().total_seconds())  # type: ignore[union-attr]


def bars_doc(inst: dict[str, Any], tf: str, bars: list[dict[str, float]], provider: str, fetched: float, stale: bool, derived_from: str | None = None) -> dict[str, Any]:
    return {"schema": SCHEMA, "id": inst["id"], "tf": tf, "name": inst["name"], "short": inst["short"], "decimals": inst["decimals"],
            "provider": provider, "source": PROVIDERS.get(provider, {}).get("label", provider), "source_url": PROVIDERS.get(provider, {}).get("url"),
            "fetched_at": fetched, "as_of": bars[-1]["t"] if bars else None, "stale": stale, "derived_from": derived_from,
            "session": inst["session"], "bars": bars}


def write_json(path: Path, obj: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(obj, separators=(",", ":"), ensure_ascii=False))
    tmp.replace(path)


def read_json(path: Path) -> Any:
    try:
        return json.loads(path.read_text())
    except Exception:  # noqa: BLE001
        return None


def fetch_all_bars(out: Path, intraday: dict[str, Any], force: bool) -> dict[str, Any]:
    report: dict[str, Any] = {}
    jobs: list[tuple[dict[str, Any], str]] = []
    for inst in INS.ALL:
        tfs = TF if inst["id"] in INS.CHARTED else STOCK_TF
        for tf in tfs:
            refresh = TF[tf][3] if inst["id"] in INS.CHARTED else STOCK_TF[tf]
            old = read_json(out / "v1/bars" / f"{_fn(inst['id'])}_{tf}.json")
            age = NOW - (old or {}).get("fetched_at", 0)
            open_now = session_state(inst["session"])["state"] in ("open", "pre_open")
            # intraday series refresh every run while the market is open; otherwise on their own cadence
            due = force or old is None or old.get("stale") or age >= refresh or (tf == "5m" and open_now and age > 240)
            if tf == "5m" and not open_now and old and age < 3 * 3600 and not force:
                due = False
            if due:
                jobs.append((inst, tf))

    def run(job: tuple[dict[str, Any], str]) -> None:
        inst, tf = job
        path = out / "v1/bars" / f"{_fn(inst['id'])}_{tf}.json"
        old = read_json(path)
        try:
            bars, prov, tried = fetch_series(inst, tf)
            bars = clean(bars, inst["decimals"])
            if not bars:
                raise Http(0, "empty")
            write_json(path, bars_doc(inst, tf, bars, prov, NOW, False))
            report[f"{inst['id']}:{tf}"] = tried
        except Exception as e:  # noqa: BLE001
            report[f"{inst['id']}:{tf}"] = [str(e)[:120]]
            if old and not old.get("stale"):
                old["stale"] = True
                write_json(path, old)

    with cf.ThreadPoolExecutor(6) as ex:
        list(ex.map(run, jobs))

    # derived timeframes (15m, 30m from 5m; 4h from 1h) so the chart offers them without extra upstream calls
    for inst in INS.ALL:
        if inst["id"] not in INS.CHARTED:
            p5 = read_json(out / "v1/bars" / f"{_fn(inst['id'])}_5m.json")
            if p5:
                write_json(out / "v1/bars" / f"{_fn(inst['id'])}_15m.json",
                           bars_doc(inst, "15m", agg(p5["bars"], 900, _tz_off(inst)), p5["provider"], p5["fetched_at"], p5.get("stale", False), "5m"))
            continue
        off = _tz_off(inst)
        p5 = read_json(out / "v1/bars" / f"{_fn(inst['id'])}_5m.json")
        if p5:
            for tf, sec in (("15m", 900), ("30m", 1800)):
                write_json(out / "v1/bars" / f"{_fn(inst['id'])}_{tf}.json",
                           bars_doc(inst, tf, agg(p5["bars"], sec, off), p5["provider"], p5["fetched_at"], p5.get("stale", False), "5m"))
        p1 = read_json(out / "v1/bars" / f"{_fn(inst['id'])}_1h.json")
        if p1:
            write_json(out / "v1/bars" / f"{_fn(inst['id'])}_4h.json",
                       bars_doc(inst, "4h", agg(p1["bars"], 4 * 3600, off), p1["provider"], p1["fetched_at"], p1.get("stale", False), "1h"))
    return report


def _fn(id_: str) -> str:
    return re.sub(r"[^A-Za-z0-9_-]", "_", id_.replace(":", "__").replace("&", "AND"))


# ----------------------------------------------------------------------------------------------- news
FEEDS = [
    ("et-markets", "Economic Times", "https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms", ["india", "stocks"]),
    ("et-economy", "Economic Times", "https://economictimes.indiatimes.com/news/economy/rssfeeds/1373380680.cms", ["india", "economy"]),
    ("mint-markets", "Mint", "https://www.livemint.com/rss/markets", ["india", "stocks"]),
    ("mint-economy", "Mint", "https://www.livemint.com/rss/economy", ["india", "economy"]),
    ("bs-markets", "Business Standard", "https://www.business-standard.com/rss/markets-106.rss", ["india", "stocks"]),
    ("bl-markets", "BusinessLine", "https://www.thehindubusinessline.com/markets/feeder/default.rss", ["india", "stocks"]),
    # Moneycontrol's own RSS feeds stopped updating in 2024, so its stories arrive through Google News
    ("gn-moneycontrol", "Google News", "https://news.google.com/rss/search?q=site:moneycontrol.com+(sensex+OR+nifty+OR+stocks)+when:2d&hl=en-IN&gl=IN&ceid=IN:en", ["india", "stocks"]),
    ("gn-india", "Google News", "https://news.google.com/rss/search?q=sensex+OR+nifty+OR+%22stock+market%22+when:2d&hl=en-IN&gl=IN&ceid=IN:en", ["india", "stocks"]),
    ("gn-global", "Google News", "https://news.google.com/rss/search?q=%22wall+street%22+OR+%22global+markets%22+OR+%22federal+reserve%22+when:2d&hl=en-US&gl=US&ceid=US:en", ["global"]),
    ("gn-macro", "Google News", "https://news.google.com/rss/search?q=gold+price+OR+%22crude+oil%22+OR+bitcoin+OR+rupee+when:2d&hl=en-IN&gl=IN&ceid=IN:en", []),
]
TAG_RULES = [
    ("commodities", r"\b(gold|silver|crude|brent|oil price|natural gas|copper|mcx|commodit)"),
    ("crypto", r"\b(bitcoin|crypto|ethereum|btc|solana|xrp|stablecoin)"),
    ("forex", r"\b(rupee|dollar index|forex|currency|yen|euro|usd/inr|fx )"),
    ("economy", r"\b(gdp|inflation|cpi|wpi|rbi|fed|ecb|repo rate|rate cut|rate hike|pmi|jobs|payroll|fiscal|budget|economy)"),
    ("corporate", r"\b(q[1-4] results|earnings|profit|revenue|ipo|merger|acquisition|stake|dividend|buyback)"),
    ("global", r"\b(wall street|nasdaq|dow|s&p 500|nikkei|hang seng|ftse|dax|global|us stocks|china)"),
    ("stocks", r"\b(sensex|nifty|stocks?|shares?|equit|midcap|smallcap|market)"),
]
_strip = re.compile(r"<[^>]+>")


def _txt(el: ET.Element | None) -> str:
    return html.unescape(_strip.sub("", (el.text or "") if el is not None else "")).strip()


def fetch_news(prev: dict[str, Any] | None) -> dict[str, Any]:
    items: list[dict[str, Any]] = []
    feeds_out = []

    def one(f: tuple[str, str, str, list[str]]) -> tuple[str, str, list[dict[str, Any]], str | None]:
        fid, pub, url, tags = f
        try:
            body = get(url, "news_rss", raw=True, headers={"Accept": "application/rss+xml,application/xml,text/xml"})
            root = ET.fromstring(body)
        except Exception as e:  # noqa: BLE001
            return fid, pub, [], str(e)[:80]
        out = []
        ns = {"media": "http://search.yahoo.com/mrss/"}
        for it in root.iter("item"):
            title = _txt(it.find("title"))
            link = (it.findtext("link") or "").strip()
            pd = it.findtext("pubDate") or it.findtext("{http://purl.org/dc/elements/1.1/}date")
            try:
                ts = email.utils.parsedate_to_datetime(pd).timestamp() if pd else None
            except (TypeError, ValueError):
                ts = None
            if not title or not link or not ts or ts > NOW + 3600 or ts < NOW - 4 * 86400:
                continue
            source = pub
            if pub == "Google News":
                s = it.find("source")
                if s is not None and s.text:
                    source = s.text.strip()
                    title = re.sub(r"\s+-\s+" + re.escape(source) + r"$", "", title)
            img = None
            for tag in ("media:content", "media:thumbnail"):
                m = it.find(tag, ns)
                if m is not None and (m.get("url") or "").startswith("https://"):
                    img = m.get("url")
                    break
            enc = it.find("enclosure")
            if not img and enc is not None and (enc.get("type") or "").startswith("image") and (enc.get("url") or "").startswith("https://"):
                img = enc.get("url")
            summary = _txt(it.find("description"))[:260] if pub != "Google News" else None
            low = title.lower()
            t = set(tags)
            for tag, rx in TAG_RULES:
                if re.search(rx, low):
                    t.add(tag)
            cat = next((x for x in ("commodities", "crypto", "forex", "economy", "corporate", "global", "stocks") if x in t), "stocks")
            out.append({"title": title, "url": link, "source": source, "publisher_feed": pub, "published_at": int(ts), "tags": sorted(t),
                        "category": cat, "region": "global" if "global" in t and "india" not in t else "india", "summary": summary or None,
                        "image": img, "provider": fid})
        return fid, pub, out, None

    def paced(f: tuple[str, str, str, list[str]]) -> tuple[str, str, list[dict[str, Any]], str | None]:
        r = one(f)
        if r[3] and "429" in r[3]:
            time.sleep(4)
            r = one(f)
        return r

    pub_feeds = [f for f in FEEDS if f[1] != "Google News"]
    gn_feeds = [f for f in FEEDS if f[1] == "Google News"]
    with cf.ThreadPoolExecutor(6) as ex:
        results = list(ex.map(one, pub_feeds))
    for f in gn_feeds:   # Google News rate-limits bursts: one at a time
        results.append(paced(f))
        time.sleep(1.5)
    for fid, pub, got, err in results:
        feeds_out.append({"id": fid, "publisher": pub, "ok": err is None and bool(got), "items": len(got), "error": err,
                          "terms": "Headline, time and link only; full article on the publisher's site."})
        items += got
    # dedupe: same link, or same normalised headline
    seen_l, seen_t, uniq = set(), set(), []
    for it in sorted(items, key=lambda x: -x["published_at"]):
        k = re.sub(r"[^a-z0-9]+", "", it["title"].lower())[:70]
        if it["url"] in seen_l or k in seen_t:
            continue
        seen_l.add(it["url"])
        seen_t.add(k)
        it["id"] = f"n{abs(hash(k)) % 10**10}"
        uniq.append(it)
    ok = any(f["ok"] for f in feeds_out)
    if not ok and prev:
        prev["status"] = "stale"
        return prev
    return {"schema": SCHEMA, "status": "ok" if ok else "offline", "fetched_at": NOW, "items": uniq[:240], "feeds": feeds_out,
            "note": "Headlines link to the original publisher. Deduplicated across feeds. Refreshed about every 15 minutes."}


# ----------------------------------------------------------------------------------------------- calendar
CCY_COUNTRY = {"USD": "US", "EUR": "EU", "GBP": "GB", "JPY": "JP", "CNY": "CN", "AUD": "AU", "CAD": "CA", "CHF": "CH", "NZD": "NZ", "INR": "IN", "ALL": "GLOBAL"}


def fetch_calendar(prev: dict[str, Any] | None) -> dict[str, Any]:
    if prev and not prev.get("stale") and NOW - prev.get("fetched_at", 0) < 55 * 60:
        return prev   # faireconomy asks clients not to poll more often than this
    raw = None
    src = None
    errs = []
    for url in ("https://nfs.faireconomy.media/ff_calendar_thisweek.json", "https://cdn-nfs.faireconomy.media/ff_calendar_thisweek.json"):
        try:
            raw = get(url, "forexfactory", timeout=20)
            src = url
            break
        except Exception as e:  # noqa: BLE001
            errs.append(f"{url.split('/')[2]}: {str(e)[:60]}")
    if raw is None:
        try:
            body = get("https://nfs.faireconomy.media/ff_calendar_thisweek.xml", "forexfactory", raw=True, timeout=20)
            root = ET.fromstring(body)
            raw = []
            for ev in root.iter("event"):
                d, t = ev.findtext("date") or "", ev.findtext("time") or ""
                try:
                    dt = datetime.strptime(f"{d} {t}", "%m-%d-%Y %I:%M%p").replace(tzinfo=SESS.ZoneInfo("America/New_York"))
                except ValueError:
                    try:
                        dt = datetime.strptime(d, "%m-%d-%Y").replace(tzinfo=SESS.ZoneInfo("America/New_York"))
                    except ValueError:
                        continue
                raw.append({"title": ev.findtext("title"), "country": ev.findtext("country"), "date": dt.isoformat(), "impact": ev.findtext("impact"),
                            "forecast": ev.findtext("forecast"), "previous": ev.findtext("previous")})
            src = "https://nfs.faireconomy.media/ff_calendar_thisweek.xml"
        except Exception as e:  # noqa: BLE001
            errs.append(f"xml: {str(e)[:60]}")
    if raw is None:
        if prev:
            prev["stale"] = True
            prev["status"] = "stale"
            prev["errors"] = errs
            return prev
        return {"schema": SCHEMA, "status": "offline", "events": [], "fetched_at": NOW, "source": None, "errors": errs}
    events = []
    for i, e in enumerate(raw):
        try:
            ts = datetime.fromisoformat(e["date"]).timestamp()
        except (KeyError, ValueError, TypeError):
            continue
        imp = (e.get("impact") or "").lower()
        if imp == "holiday":
            imp = "low"
        events.append({"id": f"ff{i}-{int(ts)}", "title": e.get("title"), "country": CCY_COUNTRY.get(e.get("country", ""), e.get("country")),
                       "currency": e.get("country"), "time": int(ts), "importance": imp if imp in ("low", "medium", "high") else "low",
                       "actual": e.get("actual") or None, "forecast": e.get("forecast") or None, "previous": e.get("previous") or None,
                       "unit": None, "provider": "forexfactory"})
    events.sort(key=lambda x: x["time"])
    return {"schema": SCHEMA, "status": "delayed", "events": events, "fetched_at": NOW, "source": "Forex Factory (faireconomy.media weekly export)",
            "source_url": "https://www.forexfactory.com/calendar", "feed_url": src, "stale": False,
            "note": "This week's scheduled releases with forecast and previous values; actuals are not included in the free export."}


# ----------------------------------------------------------------------------------------------- main
def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="data-out")
    ap.add_argument("--only", default="quotes,bars,news,calendar")
    ap.add_argument("--force-bars", action="store_true")
    a = ap.parse_args()
    out = Path(a.out)
    only = set(a.only.split(","))
    t0 = time.time()
    prev_snap = read_json(out / "v1/snapshot.json") or {}
    report: dict[str, Any] = {}
    intraday: dict[str, Any] = {}

    if "quotes" in only:
        quotes = fetch_quotes(prev_snap.get("quotes", {}), intraday)
    else:
        quotes = prev_snap.get("quotes", {})
    if "bars" in only:
        report["bars"] = fetch_all_bars(out, intraday, a.force_bars)
    if "news" in only:
        write_json(out / "v1/news.json", fetch_news(read_json(out / "v1/news.json")))
    if "calendar" in only:
        write_json(out / "v1/calendar.json", fetch_calendar(read_json(out / "v1/calendar.json")))

    n_real = sum(1 for q in quotes.values() if q.get("price") is not None and q.get("status") != "stale")
    snap = {"schema": SCHEMA, "generated_at": NOW, "generator": "scripts/market-data/fetch.py",
            "run": {"id": os.environ.get("GITHUB_RUN_ID"), "url": (f"{os.environ.get('GITHUB_SERVER_URL')}/{os.environ.get('GITHUB_REPOSITORY')}/actions/runs/{os.environ.get('GITHUB_RUN_ID')}"
                                                                if os.environ.get("GITHUB_RUN_ID") else None)},
            "counts": {"instruments": len(quotes), "fresh": n_real, "stale": sum(1 for q in quotes.values() if q.get("status") == "stale"),
                       "missing": sum(1 for q in quotes.values() if q.get("price") is None)},
            "quotes": quotes}
    write_json(out / "v1/snapshot.json", snap)
    catalog = [{k: v for k, v in i.items() if k != "src"} | {"industry": i["src"].get("industry"),
               "sources": [p for p in ("yahoo", "cnbc", "mc", "mc_stock", "stooq", "nse", "coinbase", "kraken") if i["src"].get(p)],
               "charted": i["id"] in INS.CHARTED, "file": _fn(i["id"])} for i in INS.ALL]
    write_json(out / "v1/catalog.json", {"schema": SCHEMA, "generated_at": NOW, "instruments": catalog,
                                         "timeframes": {"charted": ["5m", "15m", "30m", "1h", "4h", "1d", "1w"], "stocks": ["5m", "15m", "1d"]}})
    health = {}
    for k, s in STATS.items():
        ms = sorted(s["ms"])
        prev_h = (read_json(out / "v1/status.json") or {}).get("providers", {}).get(k, {})
        used = s["ok"] + s["fail"] > 0
        health[k] = PROVIDERS[k] | {"ok": s["ok"], "fail": s["fail"], "tripped": s["tripped"], "last_error": s["last_error"],
                                    "last_ok": s["last_ok"] or prev_h.get("last_ok"), "p50_ms": round(ms[len(ms) // 2]) if ms else None,
                                    "state": ("unused" if not used else "down" if s["ok"] == 0 else "degraded" if s["fail"] > s["ok"] * 0.2 or s["tripped"] else "up"),
                                    "checked_at": NOW if used else prev_h.get("checked_at")}
    write_json(out / "v1/status.json", {"schema": SCHEMA, "generated_at": NOW, "duration_s": round(time.time() - t0, 1), "providers": health,
                                        "counts": snap["counts"], "bars_report": report.get("bars", {}), "run": snap["run"]})
    print(json.dumps({"duration_s": round(time.time() - t0, 1), "counts": snap["counts"],
                      "providers": {k: f"{v['state']} ok={v['ok']} fail={v['fail']} err={v['last_error']}" for k, v in health.items()}}, indent=1))
    return 0 if n_real > 0 else 1


if __name__ == "__main__":
    sys.exit(main())
