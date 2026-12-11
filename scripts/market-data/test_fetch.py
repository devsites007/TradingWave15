"""Offline checks for the market-data pipeline (no network). Run: python scripts/market-data/test_fetch.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fetch as F  # noqa: E402
import instruments as INS  # noqa: E402


def test_num():
    assert F.num("25,921.80") == 25921.8 and F.num("+0.79%") == 0.79 and F.num("UNCH") == 0.0 and F.num(None) is None and F.num("--") is None


def test_agg():
    bars = [{"t": 300 * i, "o": i, "h": i + 1, "l": i - 1, "c": i + 0.5, "v": 1} for i in range(6)]
    a = F.agg(bars, 900)
    assert len(a) == 2 and a[0]["o"] == 0 and a[0]["c"] == 2.5 and a[0]["h"] == 3 and a[0]["l"] == -1 and a[0]["v"] == 3


def test_quote_stale_keeps_last_good():
    inst = INS.BY_ID["NIFTY50"]
    prev = {"price": 100.0, "prev_close": 99.0, "open": 99, "high": 101, "low": 98, "volume": 1, "as_of": 1, "provider": "cnbc", "fetched_at": 1}
    q = F.build_quote(inst, None, prev, ["yahoo:HTTP 429", "cnbc:miss"])
    assert q["status"] == "stale" and q["price"] == 100.0 and q["provider"] == "cnbc" and q["fetched_at"] == 1


def test_quote_missing_is_offline_not_invented():
    q = F.build_quote(INS.BY_ID["SENSEX"], None, None, [])
    assert q["price"] is None and q["status"] == "offline"


def test_change_from_previous_close():
    q = F.build_quote(INS.BY_ID["BTCUSD"], {"price": 110.0, "prev_close": 100.0, "provider": "coinbase", "as_of": F.NOW}, None, [])
    assert abs(q["change_pct"] - 10.0) < 1e-9 and q["status"] == "delayed"


def test_catalog_unique_and_sourced():
    ids = [i["id"] for i in INS.ALL]
    assert len(ids) == len(set(ids))
    assert len(INS.STOCKS) == 50
    for i in INS.ALL:
        assert any(i["src"].get(k) for k in ("yahoo", "cnbc", "coinbase")), i["id"]


def test_filenames():
    assert F._fn("NSE:M&M") == "NSE__MANDM" and F._fn("NSE:BAJAJ-AUTO") == "NSE__BAJAJ-AUTO"


if __name__ == "__main__":
    n = 0
    for k, v in list(globals().items()):
        if k.startswith("test_") and callable(v):
            v()
            n += 1
    print(f"{n} pipeline tests passed")
