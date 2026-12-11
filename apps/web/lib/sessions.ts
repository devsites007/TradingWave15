/* Exchange sessions and holiday calendars, computed in the browser (port of services/api/.../market_gateway/sessions.py).
   Regular hours are the exchanges' published core sessions. Holiday lists are loaded only where they were taken from the
   exchange's own publication; elsewhere holidays_verified is false and the UI says so instead of guessing. */

export interface SessionRow {
  id: string; name: string; tz: string; region: string; mode: string; local_time: string; hours: string; notes: string | null;
  holidays_verified: boolean; holidays_source: string | null; holiday: string | null; state: string; next_change: number | null;
}
interface Ex { id: string; name: string; tz: string; sessions: [string, string][]; region: string; preOpen?: [string, string]; always?: boolean; mode?: "regular" | "24x7" | "24x5"; notes?: string; holSrc?: string; holYears?: number[] }

const NSE_2026: Record<string, string> = { // NSE circular NSE/CMTR/71775 (12 Dec 2025) + addendum NSE/CMTR/72260 (12 Jan 2026)
  "2026-01-15": "Municipal Corporation Election - Maharashtra", "2026-01-26": "Republic Day", "2026-03-03": "Holi",
  "2026-03-26": "Shri Ram Navami", "2026-03-31": "Shri Mahavir Jayanti", "2026-04-03": "Good Friday",
  "2026-04-14": "Dr. Baba Saheb Ambedkar Jayanti", "2026-05-01": "Maharashtra Day", "2026-05-28": "Bakri Id",
  "2026-06-26": "Muharram", "2026-09-14": "Ganesh Chaturthi", "2026-10-02": "Mahatma Gandhi Jayanti",
  "2026-10-20": "Dussehra", "2026-11-10": "Diwali-Balipratipada", "2026-11-24": "Prakash Gurpurb Sri Guru Nanak Dev",
  "2026-12-25": "Christmas",
};
const NYSE: Record<string, string> = { // nyse.com/markets/hours-calendars (2026, 2027)
  "2026-01-01": "New Year's Day", "2026-01-19": "Martin Luther King, Jr. Day", "2026-02-16": "Washington's Birthday",
  "2026-04-03": "Good Friday", "2026-05-25": "Memorial Day", "2026-06-19": "Juneteenth", "2026-07-03": "Independence Day (observed)",
  "2026-09-07": "Labor Day", "2026-11-26": "Thanksgiving Day", "2026-12-25": "Christmas Day",
  "2027-01-01": "New Year's Day", "2027-01-18": "Martin Luther King, Jr. Day", "2027-02-15": "Washington's Birthday",
  "2027-03-26": "Good Friday", "2027-05-31": "Memorial Day", "2027-06-18": "Juneteenth (observed)",
  "2027-07-05": "Independence Day (observed)", "2027-09-06": "Labor Day", "2027-11-25": "Thanksgiving Day", "2027-12-24": "Christmas Day (observed)",
};
const NYSE_EARLY: Record<string, string> = { "2026-11-27": "13:00", "2026-12-24": "13:00", "2027-11-26": "13:00" };
const HOLIDAYS: Record<string, Record<string, string>> = { NSE: NSE_2026, BSE: NSE_2026, NFO: NSE_2026, NYSE, NASDAQ: NYSE };
const EARLY: Record<string, Record<string, string>> = { NYSE: NYSE_EARLY, NASDAQ: NYSE_EARLY };

export const EXCHANGES: Ex[] = [
  { id: "NSE", name: "National Stock Exchange of India", tz: "Asia/Kolkata", sessions: [["09:15", "15:30"]], region: "india", preOpen: ["09:00", "09:08"], holSrc: "NSE circular NSE/CMTR/71775 + addendum NSE/CMTR/72260 (2026). 2027 list not yet published by NSE.", holYears: [2026] },
  { id: "BSE", name: "BSE Ltd", tz: "Asia/Kolkata", sessions: [["09:15", "15:30"]], region: "india", preOpen: ["09:00", "09:08"], holSrc: "Equity trading holidays common with NSE for 2026 (NSE/CMTR/71775).", holYears: [2026] },
  { id: "NFO", name: "NSE Futures & Options", tz: "Asia/Kolkata", sessions: [["09:15", "15:30"]], region: "india", holSrc: "Same equity-derivatives holiday list as NSE cash for 2026.", holYears: [2026] },
  { id: "MCX", name: "Multi Commodity Exchange of India", tz: "Asia/Kolkata", sessions: [["09:00", "23:30"]], region: "india", notes: "Evening session ends 23:30 IST while the US observes daylight saving time and 23:55 IST otherwise. MCX holidays are not loaded." },
  { id: "NYSE", name: "New York Stock Exchange", tz: "America/New_York", sessions: [["09:30", "16:00"]], region: "us", holSrc: "nyse.com holidays & trading hours (2026-2027)", holYears: [2026, 2027] },
  { id: "NASDAQ", name: "Nasdaq", tz: "America/New_York", sessions: [["09:30", "16:00"]], region: "us", holSrc: "US market holidays as published by NYSE", holYears: [2026, 2027] },
  { id: "LSE", name: "London Stock Exchange", tz: "Europe/London", sessions: [["08:00", "16:30"]], region: "europe" },
  { id: "XETRA", name: "Xetra (Deutsche Börse)", tz: "Europe/Berlin", sessions: [["09:00", "17:30"]], region: "europe" },
  { id: "EURONEXT", name: "Euronext Paris", tz: "Europe/Paris", sessions: [["09:00", "17:30"]], region: "europe" },
  { id: "TSE", name: "Tokyo Stock Exchange", tz: "Asia/Tokyo", sessions: [["09:00", "11:30"], ["12:30", "15:30"]], region: "asia" },
  { id: "HKEX", name: "Hong Kong Exchanges", tz: "Asia/Hong_Kong", sessions: [["09:30", "12:00"], ["13:00", "16:00"]], region: "asia" },
  { id: "SSE", name: "Shanghai Stock Exchange", tz: "Asia/Shanghai", sessions: [["09:30", "11:30"], ["13:00", "15:00"]], region: "asia" },
  { id: "KRX", name: "Korea Exchange", tz: "Asia/Seoul", sessions: [["09:00", "15:30"]], region: "asia" },
  { id: "CRYPTO", name: "Crypto (24×7)", tz: "UTC", sessions: [], region: "crypto", always: true, mode: "24x7", notes: "Spot crypto trades continuously; change is measured over a rolling 24 hours." },
  { id: "FX", name: "Foreign exchange (24×5)", tz: "America/New_York", sessions: [], region: "fx", mode: "24x5", notes: "Spot FX trades from Sunday 17:00 to Friday 17:00 New York time." },
  { id: "GLOBAL", name: "Global commodity futures (~23×5)", tz: "America/New_York", sessions: [], region: "commodity", mode: "24x5", notes: "COMEX/NYMEX/ICE futures trade almost continuously Sunday evening to Friday evening New York time, with a daily maintenance break that is not modelled here." },
];
export const EXCHANGE_BY_ID = Object.fromEntries(EXCHANGES.map((e) => [e.id, e]));

/* --- time-zone helpers (Intl only, no libraries) --- */
interface Local { y: number; m: number; d: number; hh: number; mm: number; wd: number; iso: string }
const fmtCache = new Map<string, Intl.DateTimeFormat>();
function parts(ts: number, tz: string): Local {
  let f = fmtCache.get(tz);
  if (!f) { f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short" }); fmtCache.set(tz, f); }
  const p = f.formatToParts(new Date(ts));
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? "0";
  const y = +g("year"), m = +g("month"), d = +g("day");
  return { y, m, d, hh: +g("hour") % 24, mm: +g("minute"), wd: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(g("weekday")), iso: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` };
}
/** epoch ms of a wall-clock time in a zone (two-pass offset correction, DST-safe) */
export function zonedTime(y: number, m: number, d: number, hh: number, mm: number, tz: string): number {
  let t = Date.UTC(y, m - 1, d, hh, mm);
  for (let i = 0; i < 2; i++) { const p = parts(t, tz); const as = Date.UTC(p.y, p.m - 1, p.d, p.hh, p.mm); t += Date.UTC(y, m - 1, d, hh, mm) - as; }
  return t;
}
const hm = (s: string) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
const addDays = (iso: string, n: number) => { const [y, m, d] = iso.split("-").map(Number); const t = new Date(Date.UTC(y, m - 1, d + n)); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), wd: (t.getUTCDay() + 6) % 7, iso: t.toISOString().slice(0, 10) }; };

function usDst(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  const t = zonedTime(y, m, d, 12, 0, "America/New_York");
  const jan = zonedTime(y, 1, 15, 12, 0, "America/New_York") - Date.UTC(y, 0, 15, 12, 0);
  return t - Date.UTC(y, m - 1, d, 12, 0) !== jan;
}
function sessionsFor(ex: Ex, iso: string): [number, number][] {
  let s = ex.sessions.map(([a, b]) => [hm(a), hm(b)] as [number, number]);
  if (ex.id === "MCX") s = [[hm("09:00"), hm(usDst(iso) ? "23:30" : "23:55")]];
  const early = EARLY[ex.id]?.[iso];
  if (early) s = s.map(([a, b]) => [a, Math.min(b, hm(early))]);
  return s;
}
const holiday = (ex: Ex, iso: string) => HOLIDAYS[ex.id]?.[iso] ?? null;
const tradingDay = (ex: Ex, iso: string, wd: number) => wd < 5 && !holiday(ex, iso);

export function sessionStatus(id: string, now = Date.now()): SessionRow {
  const ex = EXCHANGE_BY_ID[id];
  const L = parts(now, ex.tz);
  const base: SessionRow = {
    id: ex.id, name: ex.name, tz: ex.tz, region: ex.region, mode: ex.mode ?? "regular",
    local_time: `${L.iso}T${String(L.hh).padStart(2, "0")}:${String(L.mm).padStart(2, "0")}`,
    hours: ex.sessions.length ? ex.sessions.map(([a, b]) => `${a}–${b}`).join(" · ") : ex.always ? "24×7" : "Sun 17:00 – Fri 17:00",
    notes: ex.notes ?? null, holidays_verified: !!ex.always || ex.mode === "24x5" || (ex.holYears ?? []).includes(L.y),
    holidays_source: ex.holSrc ?? null, holiday: null, state: "closed", next_change: null,
  };
  if (ex.always) return { ...base, state: "open" };
  const z = (iso: string, mins: number) => { const [y, m, d] = iso.split("-").map(Number); return zonedTime(y, m, d, Math.floor(mins / 60), mins % 60, ex.tz) / 1000; };
  const t = L.hh * 60 + L.mm;
  if (ex.mode === "24x5") {
    const closed = L.wd === 5 || (L.wd === 4 && t >= 1020) || (L.wd === 6 && t < 1020);
    if (closed) { const n = addDays(L.iso, (6 - L.wd + 7) % 7); return { ...base, state: "weekend", next_change: z(n.iso, 1020) }; }
    const n = addDays(L.iso, (4 - L.wd + 7) % 7); return { ...base, state: "open", next_change: z(n.iso, 1020) };
  }
  const hol = holiday(ex, L.iso);
  if (hol) base.holiday = hol;
  if (tradingDay(ex, L.iso, L.wd)) {
    const s = sessionsFor(ex, L.iso);
    for (let i = 0; i < s.length; i++) {
      const [a, b] = s[i];
      if (a <= t && t < b) return { ...base, state: "open", next_change: z(L.iso, b) };
      if (t < a) {
        const state = i === 0 && ex.preOpen && hm(ex.preOpen[0]) <= t && t < hm(ex.preOpen[1]) ? "pre_open" : i > 0 ? "break" : "pre_market";
        return { ...base, state, next_change: z(L.iso, a) };
      }
    }
  }
  for (let k = 1; k <= 10; k++) {
    const n = addDays(L.iso, k);
    if (tradingDay(ex, n.iso, n.wd)) {
      const state = hol ? "holiday" : L.wd >= 5 ? "weekend" : "closed";
      return { ...base, state, next_change: z(n.iso, sessionsFor(ex, n.iso)[0][0]) };
    }
  }
  return base;
}
export const allSessions = (now = Date.now()) => EXCHANGES.map((e) => sessionStatus(e.id, now));
