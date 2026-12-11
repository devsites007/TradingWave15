"""Instrument catalogue for the TradingWave v15 public data pipeline.

Every instrument lists the symbol used by each free source in the failover chain. A source that has no symbol for an
instrument is simply skipped for it. Nothing here is a price: prices only ever come from a source at run time.
"""

from __future__ import annotations

# NIFTY 50 constituents (NSE Indices Ltd, ind_nifty50list.csv, 11 Dec 2026): (symbol, company, industry)
NIFTY50 = [
    ("ADANIENT", "Adani Enterprises Ltd.", "Metals & Mining"), ("ADANIPORTS", "Adani Ports and Special Economic Zone Ltd.", "Services"),
    ("APOLLOHOSP", "Apollo Hospitals Enterprise Ltd.", "Healthcare"), ("ASIANPAINT", "Asian Paints Ltd.", "Consumer Durables"),
    ("AXISBANK", "Axis Bank Ltd.", "Financial Services"), ("BSE", "BSE Ltd.", "Capital Markets"),
    ("BAJAJ-AUTO", "Bajaj Auto Ltd.", "Automobile and Auto Components"), ("BAJFINANCE", "Bajaj Finance Ltd.", "Financial Services"),
    ("BAJAJFINSV", "Bajaj Finserv Ltd.", "Financial Services"), ("BEL", "Bharat Electronics Ltd.", "Capital Goods"),
    ("BHARTIARTL", "Bharti Airtel Ltd.", "Telecommunication"), ("CIPLA", "Cipla Ltd.", "Healthcare"),
    ("COALINDIA", "Coal India Ltd.", "Oil Gas & Consumable Fuels"), ("DRREDDY", "Dr. Reddy's Laboratories Ltd.", "Healthcare"),
    ("EICHERMOT", "Eicher Motors Ltd.", "Automobile and Auto Components"), ("ETERNAL", "Eternal Ltd.", "Consumer Services"),
    ("GRASIM", "Grasim Industries Ltd.", "Construction Materials"), ("HCLTECH", "HCL Technologies Ltd.", "Information Technology"),
    ("HDFCBANK", "HDFC Bank Ltd.", "Financial Services"), ("HDFCLIFE", "HDFC Life Insurance Company Ltd.", "Financial Services"),
    ("HINDALCO", "Hindalco Industries Ltd.", "Metals & Mining"), ("HINDUNILVR", "Hindustan Unilever Ltd.", "Fast Moving Consumer Goods"),
    ("ICICIBANK", "ICICI Bank Ltd.", "Financial Services"), ("ITC", "ITC Ltd.", "Fast Moving Consumer Goods"),
    ("INFY", "Infosys Ltd.", "Information Technology"), ("INDIGO", "InterGlobe Aviation Ltd.", "Services"),
    ("JSWSTEEL", "JSW Steel Ltd.", "Metals & Mining"), ("JIOFIN", "Jio Financial Services Ltd.", "Financial Services"),
    ("KOTAKBANK", "Kotak Mahindra Bank Ltd.", "Financial Services"), ("LT", "Larsen & Toubro Ltd.", "Construction"),
    ("M&M", "Mahindra & Mahindra Ltd.", "Automobile and Auto Components"), ("MARUTI", "Maruti Suzuki India Ltd.", "Automobile and Auto Components"),
    ("MAXHEALTH", "Max Healthcare Institute Ltd.", "Healthcare"), ("NTPC", "NTPC Ltd.", "Power"),
    ("NESTLEIND", "Nestle India Ltd.", "Fast Moving Consumer Goods"), ("ONGC", "Oil & Natural Gas Corporation Ltd.", "Oil Gas & Consumable Fuels"),
    ("POWERGRID", "Power Grid Corporation of India Ltd.", "Power"), ("RELIANCE", "Reliance Industries Ltd.", "Oil Gas & Consumable Fuels"),
    ("SBILIFE", "SBI Life Insurance Company Ltd.", "Financial Services"), ("SHRIRAMFIN", "Shriram Finance Ltd.", "Financial Services"),
    ("SBIN", "State Bank of India", "Financial Services"), ("SUNPHARMA", "Sun Pharmaceutical Industries Ltd.", "Healthcare"),
    ("TCS", "Tata Consultancy Services Ltd.", "Information Technology"), ("TATACONSUM", "Tata Consumer Products Ltd.", "Fast Moving Consumer Goods"),
    ("TMPV", "Tata Motors Passenger Vehicles Ltd.", "Automobile and Auto Components"), ("TATASTEEL", "Tata Steel Ltd.", "Metals & Mining"),
    ("TECHM", "Tech Mahindra Ltd.", "Information Technology"), ("TITAN", "Titan Company Ltd.", "Consumer Durables"),
    ("TRENT", "Trent Ltd.", "Consumer Services"), ("ULTRACEMCO", "UltraTech Cement Ltd.", "Construction Materials"),
]

# Moneycontrol price-feed codes, used only where an earlier source has no symbol (verified 2026-12-11).
_MC_STOCK = {"EICHERMOT": "EM"}


def _i(id_, name, short, group, kind, session, exchange_name, currency, decimals, **src):
    return {"id": id_, "name": name, "short": short, "group": group, "kind": kind, "session": session,
            "exchange_name": exchange_name, "currency": currency, "decimals": decimals, "src": src}


INDICES = [
    _i("NIFTY50", "NIFTY 50", "NIFTY 50", "india", "index", "NSE", "NSE", "INR", 2, yahoo="^NSEI", cnbc=".NSEI", mc="in;NSX", nse="NIFTY 50", stooq="^nsei"),
    _i("BANKNIFTY", "NIFTY Bank", "BANK NIFTY", "india", "index", "NSE", "NSE", "INR", 2, yahoo="^NSEBANK", cnbc=".NSEBANK", mc="in;nbx", nse="NIFTY BANK"),
    _i("NIFTYFIN", "NIFTY Financial Services", "FINNIFTY", "india", "index", "NSE", "NSE", "INR", 2, yahoo="NIFTY_FIN_SERVICE.NS", cnbc=".NIFTYFIN", mc="in;cnxf", nse="NIFTY FINANCIAL SERVICES"),
    _i("SENSEX", "S&P BSE SENSEX", "SENSEX", "india", "index", "BSE", "BSE", "INR", 2, yahoo="^BSESN", cnbc=".BSESN", mc="in;SEN"),
    _i("NIFTYIT", "NIFTY IT", "NIFTY IT", "india", "index", "NSE", "NSE", "INR", 2, yahoo="^CNXIT", cnbc=".NIFTYIT", nse="NIFTY IT"),
    _i("NIFTYMIDCAP", "NIFTY Midcap 100", "MIDCAP 100", "india", "index", "NSE", "NSE", "INR", 2, yahoo="NIFTY_MIDCAP_100.NS", cnbc=".NIFMDCP100", nse="NIFTY MIDCAP 100"),
    _i("INDIAVIX", "India VIX", "INDIA VIX", "india", "index", "NSE", "NSE", "INR", 2, yahoo="^INDIAVIX", cnbc="INDIAVIX", mc="in;IDXN", nse="INDIA VIX"),
    _i("SPX", "S&P 500", "S&P 500", "us", "index", "NYSE", "NYSE (S&P DJI)", "USD", 2, yahoo="^GSPC", cnbc=".SPX", stooq="^spx"),
    _i("NDX", "Nasdaq 100", "NASDAQ 100", "us", "index", "NASDAQ", "Nasdaq", "USD", 2, yahoo="^NDX", cnbc=".NDX", stooq="^ndx"),
    _i("IXIC", "Nasdaq Composite", "NASDAQ", "us", "index", "NASDAQ", "Nasdaq", "USD", 2, yahoo="^IXIC", cnbc=".IXIC"),
    _i("DJI", "Dow Jones Industrial Average", "DOW JONES", "us", "index", "NYSE", "NYSE (S&P DJI)", "USD", 2, yahoo="^DJI", cnbc=".DJI", stooq="^dji"),
    _i("FTSE", "FTSE 100", "FTSE 100", "europe", "index", "LSE", "LSE", "GBP", 2, yahoo="^FTSE", cnbc=".FTSE", stooq="^ukx"),
    _i("DAX", "DAX 40", "DAX", "europe", "index", "XETRA", "Xetra", "EUR", 2, yahoo="^GDAXI", cnbc=".GDAXI", stooq="^dax"),
    _i("CAC", "CAC 40", "CAC 40", "europe", "index", "EURONEXT", "Euronext Paris", "EUR", 2, yahoo="^FCHI", cnbc=".FCHI", stooq="^cac"),
    _i("STOXX600", "STOXX Europe 600", "STOXX 600", "europe", "index", "XETRA", "STOXX", "EUR", 2, yahoo="^STOXX", cnbc=".STOXX"),
    _i("N225", "Nikkei 225", "NIKKEI 225", "asia", "index", "TSE", "TSE", "JPY", 2, yahoo="^N225", cnbc=".N225", stooq="^nkx"),
    _i("HSI", "Hang Seng Index", "HANG SENG", "asia", "index", "HKEX", "HKEX", "HKD", 2, yahoo="^HSI", cnbc=".HSI", stooq="^hsi"),
    _i("SSEC", "SSE Composite", "SHANGHAI", "asia", "index", "SSE", "SSE", "CNY", 2, yahoo="000001.SS", cnbc=".SSEC"),
    _i("KOSPI", "KOSPI", "KOSPI", "asia", "index", "KRX", "KRX", "KRW", 2, yahoo="^KS11", cnbc=".KS11"),
]

COMMODITIES = [  # global benchmark futures (front month), NOT MCX contracts
    _i("GOLD", "Gold futures (COMEX, front month)", "GOLD", "commodity", "future", "GLOBAL", "COMEX", "USD", 2, yahoo="GC=F", cnbc="@GC.1"),
    _i("SILVER", "Silver futures (COMEX, front month)", "SILVER", "commodity", "future", "GLOBAL", "COMEX", "USD", 3, yahoo="SI=F", cnbc="@SI.1"),
    _i("WTI", "WTI crude oil futures (NYMEX, front month)", "WTI CRUDE", "commodity", "future", "GLOBAL", "NYMEX", "USD", 2, yahoo="CL=F", cnbc="@CL.1"),
    _i("BRENT", "Brent crude oil futures (ICE, front month)", "BRENT", "commodity", "future", "GLOBAL", "ICE Futures Europe", "USD", 2, yahoo="BZ=F", cnbc="@LCO.1"),
    _i("NATGAS", "Natural gas futures (NYMEX, front month)", "NAT GAS", "commodity", "future", "GLOBAL", "NYMEX", "USD", 3, yahoo="NG=F", cnbc="@NG.1"),
    _i("COPPER", "Copper futures (COMEX, front month)", "COPPER", "commodity", "future", "GLOBAL", "COMEX", "USD", 4, yahoo="HG=F", cnbc="@HG.1"),
]

FX = [
    _i("USDINR", "US Dollar / Indian Rupee", "USD/INR", "fx", "fx", "FX", "Interbank FX (indicative)", "INR", 4, yahoo="INR=X", cnbc="INR="),
    _i("EURUSD", "Euro / US Dollar", "EUR/USD", "fx", "fx", "FX", "Interbank FX (indicative)", "USD", 5, yahoo="EURUSD=X", cnbc="EUR="),
    _i("GBPUSD", "British Pound / US Dollar", "GBP/USD", "fx", "fx", "FX", "Interbank FX (indicative)", "USD", 5, yahoo="GBPUSD=X", cnbc="GBP="),
    _i("USDJPY", "US Dollar / Japanese Yen", "USD/JPY", "fx", "fx", "FX", "Interbank FX (indicative)", "JPY", 3, yahoo="JPY=X", cnbc="JPY="),
    _i("AUDUSD", "Australian Dollar / US Dollar", "AUD/USD", "fx", "fx", "FX", "Interbank FX (indicative)", "USD", 5, yahoo="AUDUSD=X", cnbc="AUD="),
    _i("USDCHF", "US Dollar / Swiss Franc", "USD/CHF", "fx", "fx", "FX", "Interbank FX (indicative)", "CHF", 5, yahoo="CHF=X", cnbc="CHF="),
    _i("USDCAD", "US Dollar / Canadian Dollar", "USD/CAD", "fx", "fx", "FX", "Interbank FX (indicative)", "CAD", 5, yahoo="CAD=X", cnbc="CAD="),
    _i("EURINR", "Euro / Indian Rupee", "EUR/INR", "fx", "fx", "FX", "Interbank FX (indicative)", "INR", 4, yahoo="EURINR=X", cnbc="EURINR="),
    _i("GBPINR", "British Pound / Indian Rupee", "GBP/INR", "fx", "fx", "FX", "Interbank FX (indicative)", "INR", 4, yahoo="GBPINR=X", cnbc="GBPINR="),
]

CRYPTO = [  # the browser streams these live; the pipeline keeps a REST snapshot + history as fallback
    _i("BTCUSD", "Bitcoin / US Dollar", "BTC/USD", "crypto", "crypto", "CRYPTO", "Coinbase Exchange", "USD", 2, coinbase="BTC-USD", kraken="XBTUSD"),
    _i("ETHUSD", "Ether / US Dollar", "ETH/USD", "crypto", "crypto", "CRYPTO", "Coinbase Exchange", "USD", 2, coinbase="ETH-USD", kraken="ETHUSD"),
    _i("SOLUSD", "Solana / US Dollar", "SOL/USD", "crypto", "crypto", "CRYPTO", "Coinbase Exchange", "USD", 3, coinbase="SOL-USD", kraken="SOLUSD"),
    _i("XRPUSD", "XRP / US Dollar", "XRP/USD", "crypto", "crypto", "CRYPTO", "Coinbase Exchange", "USD", 4, coinbase="XRP-USD", kraken="XRPUSD"),
]

STOCKS = [
    _i(f"NSE:{s}", n, s, "india_stock", "equity", "NSE", "NSE", "INR", 2, industry=ind, yahoo=f"{s}.NS",
       cnbc=None if s == "EICHERMOT" else f"{s}-IN", mc_stock=_MC_STOCK.get(s), nse=s)
    for s, n, ind in NIFTY50
]

ALL = INDICES + COMMODITIES + FX + CRYPTO + STOCKS
BY_ID = {i["id"]: i for i in ALL}
# instruments with full chart history at every timeframe
CHARTED = [i["id"] for i in INDICES + COMMODITIES + FX + CRYPTO]
