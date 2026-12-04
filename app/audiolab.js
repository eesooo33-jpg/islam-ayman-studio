// Islam Ayman Studio — Audio Lab (events.audiolabeg.com) connection. READ ONLY.
//
// Everything that talks to the site is in this one file, so if the site changes only this file needs updating.
// Endpoints found in the site's own app code (Angular app at /app/, December 2026). All are GET requests that only read:
//   GET /server/api/dj/my-events                    → {status:'success', data:{events:[{crmEventId, name, weddingDate, eventTime,
//                                                      eventType, location, status, isMainDJ, …}], djId}}
//   GET /server/api/dj/bulk-events                 → {status:'success', meta:{djId, djName}, data:[CRM records: id, Name, Client_Name, Event_Type,
//                                                      Status, Location{name}, Main_DJ{id,name}, Assistant_DJ{id,name}, Date_Time_1, …contacts…}]
//                                                      (the site's "My Events" page. It has EVERY event, also those not set up in the couple's portal
//                                                      yet, which /dj/my-events leaves out.)
//   GET /server/api/crm/events/{crmEventId}         → {data:{Name, Event_ID, portalClosure:{state:'open'|'closesSoon'|'closed',
//                                                      closesAt, weddingAt, manual, unlocked}, …couple contacts…}}
//   GET /server/api/selections/by-crm-event/{id}    → {event:{ROWID, Name}, selections:[{ceremonyName, songName, artistNames}]}
//   GET /server/api/pdf/event-selection/{ROWID}     → the Song Selection PDF (what the "Generate Song Selection PDF" button downloads)
// Nothing here ever sends PUT/POST/DELETE, and the couple's phones/e-mails are dropped right here: they never reach the screen,
// the store, the history log or any file.
//
// Login is done by YOU in the site's own window. No password is asked for or stored by the program: the site's
// session cookies live only inside the Electron partition "persist:audiolab". They are never logged or copied anywhere.
const { BrowserWindow, session } = require('electron');

const HOST = 'events.audiolabeg.com';
const BASE = 'https://' + HOST;
const PART = 'persist:audiolab';
// Safety rules for the Audio Lab window:
//  • the window itself can only ever show the site or Zoho's login page (NAV_OK); links elsewhere and pop-ups are refused;
//  • the files that page needs (its scripts, styles, fonts — the login box alone uses several Zoho file servers that change over time)
//    are allowed over https; trackers are blocked (TRACKERS). Nothing is ever sent from the program to any site except the GET reads below.
// The login box is Zoho Catalyst's "embedded login" (auth_domain accounts.zohoportal.com in /__catalyst/sdk/init.js),
// shown through events.audiolabeg.com/accounts/p/…/signin with its files from iamstatic.zstaticcontents.com.
const NAV_OK = [HOST, 'accounts.zohoportal.com', 'accounts.zohoportal.eu', 'accounts.zohoportal.in', 'accounts.zoho.com', 'accounts.zoho.eu', 'accounts.zoho.in', 'accounts.zoho.com.au', 'accounts.zohocloud.ca'];
const TRACKERS = ['pagesense.io', 'apptics.zoho.com', 'google-analytics.com', 'googletagmanager.com', 'doubleclick.net', 'facebook.net'];
const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase(); } catch (e) { return ''; } };
const endsWith = (h, list) => list.some(d => h === d || h.endsWith('.' + d));

let ses = null;
function getSession() {
  if (ses) return ses;
  ses = session.fromPartition(PART);
  ses.webRequest.onBeforeRequest((d, cb) => {
    if (/^(devtools|chrome|data|blob):/i.test(d.url)) return cb({});
    const h = hostOf(d.url);
    const main = d.resourceType === 'mainFrame';
    cb({ cancel: !d.url.startsWith('https://') || endsWith(h, TRACKERS) || (main && !endsWith(h, NAV_OK)) });
  });
  ses.setPermissionRequestHandler((wc, perm, cb) => cb(false));   // no camera / mic / notifications…
  return ses;
}

class ALError extends Error { constructor(code, message) { super(message || code); this.code = code; } }
const MSG = {
  offline: 'مفيش إنترنت، أو موقع Audio Lab مش بيرد.',
  timeout: 'موقع Audio Lab اتأخر في الرد. جرّب تاني كمان شوية.',
  login: 'لازم تسجّل دخول في Audio Lab (أو الجلسة انتهت). دوس "سجّل دخول تاني".',
  changed: 'الموقع اتغيّر، لازم تحديث للبرنامج.',
  http: 'موقع Audio Lab رجّع خطأ.',
  forbidden: 'حسابك مش مسموحله يشوف الجزء ده في Audio Lab.'
};
const fail = (code, extra) => { throw new ALError(code, MSG[code] + (extra ? ' (' + extra + ')' : '')); };

async function get(p, { binary = false, timeout = 25000 } = {}) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), timeout);
  let r;
  try {
    r = await getSession().fetch(BASE + p, { signal: ctl.signal, credentials: 'include', cache: 'no-store',
      headers: { Accept: binary ? 'application/pdf,*/*' : 'application/json' } });
  } catch (e) { fail(ctl.signal.aborted ? 'timeout' : 'offline'); }
  finally { clearTimeout(t); }
  if (r.status === 401) fail('login');
  if (r.status === 403) { const tx = await r.text().catch(() => ''); if (/login|auth|session|unauthori/i.test(tx)) fail('login'); fail('forbidden'); }
  if (!r.ok) fail('http', r.status);
  if (binary) return Buffer.from(await r.arrayBuffer());
  const ct = r.headers.get('content-type') || '', tx = await r.text();
  if (!/json/i.test(ct)) { if (/<html|<!doctype/i.test(tx)) fail('login'); fail('changed'); }
  try { return JSON.parse(tx); } catch (e) { fail('changed'); }
}

/* ---------- the login window (you type your own password there) ---------- */
let loginWin = null;
function lockDown(w) {
  const wc = w.webContents;
  const guard = (e, url) => { if (!endsWith(hostOf(url), NAV_OK) || !/^https:/i.test(url)) e.preventDefault(); };
  wc.on('will-navigate', guard); wc.on('will-redirect', guard); wc.on('will-frame-navigate', (e) => { if (!/^https:/i.test(e.url) || (e.isMainFrame && !endsWith(hostOf(e.url), NAV_OK))) e.preventDefault(); });
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
}
function openLogin(parent) {
  if (loginWin) { loginWin.focus(); return Promise.resolve(false); }
  return new Promise((resolve) => {
    loginWin = new BrowserWindow({ width: 1100, height: 820, parent: parent || undefined, title: 'Audio Lab — سجّل دخول', autoHideMenuBar: true,
      backgroundColor: '#ffffff', webPreferences: { session: getSession(), contextIsolation: true, nodeIntegration: false, sandbox: true } });
    lockDown(loginWin);
    loginWin.loadURL(BASE + '/app/#/dj/events');
    let done = false;
    const iv = setInterval(async () => {
      try { const j = await get('/server/api/dj/my-events', { timeout: 10000 });
        if (j && j.status === 'success') { done = true; clearInterval(iv); resolve(true); if (loginWin) loginWin.close(); } } catch (e) {}
    }, 3000);
    loginWin.on('closed', () => { clearInterval(iv); loginWin = null; if (!done) resolve(false); });
  });
}
async function logout() { await getSession().clearStorageData(); return true; }

/* ---------- reading ---------- */
const str = (v) => (v == null ? '' : typeof v === 'object' ? String(v.name || v.Name || v.display_value || '') : String(v)).trim();
// the event date as YYYY-MM-DD in YOUR time (accepts 2026-12-05, 2026-12-05T18:00:00Z, 5/12/2026, "Dec 5, 2026"…); '' if none
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
function dateOnly(v) {
  const s = str(v); if (!s) return '';
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s); if (m) return m[1] + '-' + pad(m[2]) + '-' + pad(m[3]);
  m = /^(\d{4})-(\d{2})-(\d{2})[T ]/.exec(s);
  if (m) { if (/(Z|[+-]\d{2}:?\d{2})$/i.test(s)) { const d = new Date(s); if (!isNaN(d)) return ymd(d); } return m[1] + '-' + m[2] + '-' + m[3]; }
  const d = new Date(s); return isNaN(d) ? '' : ymd(d);     // the same way the site itself reads it
}
async function status() {
  try { const j = await get('/server/api/dj/my-events', { timeout: 12000 }); return { connected: j && j.status === 'success' }; }
  catch (e) { return { connected: false, code: e.code, error: e.message }; }
}
async function pool(items, n, fn) { const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; try { out[k] = await fn(items[k]); } catch (e) { out[k] = { error: e.message, code: e.code }; } } }));
  return out; }

async function selections(crmId) {
  let j;
  try { j = await get('/server/api/selections/by-crm-event/' + encodeURIComponent(crmId)); }
  catch (e) { if (e.code === 'http' && /\b404\b/.test(e.message)) return { rowId: '', groups: {}, noPortal: true }; throw e; }
  if (!j || typeof j !== 'object' || !('selections' in j || 'event' in j)) fail('changed');
  if (!j.event) return { rowId: '', groups: {}, noPortal: true };   // the couple's portal isn't set up yet
  const groups = {};
  for (const s of Array.isArray(j.selections) ? j.selections : []) {
    const g = str(s.ceremonyName) || 'Uncategorized';
    (groups[g] = groups[g] || []).push({ title: str(s.songName), artist: str(s.artistNames).replace(/^—$/, '') });
  }
  return { rowId: j.event && j.event.ROWID ? String(j.event.ROWID) : '', groups };
}
async function details(crmId) {
  const j = await get('/server/api/crm/events/' + encodeURIComponent(crmId));
  let d = j && j.data; if (Array.isArray(d)) d = d[0];
  if (!d || typeof d !== 'object') fail('changed');
  const pc = d.portalClosure || null;
  const evn = (/EVN-?\d+/i.exec([str(d.Name), str(d.Event_ID)].join(' ')) || [''])[0].toUpperCase();
  return { name: str(d.Name), evn, date: dateOnly(d.Date_Time_1 || d.Wedding_Date || d.Event_Date || (pc && pc.weddingAt)), closure: pc ? { state: str(pc.state), closesAt: str(pc.closesAt), weddingAt: str(pc.weddingAt), manual: !!pc.manual, unlocked: !!pc.unlocked } : null };
}
// all my events, plus details and the couple's song choices for the coming ones
async function events({ withSelections = true } = {}) {
  const [j, b] = await Promise.all([get('/server/api/dj/my-events'), get('/server/api/dj/bulk-events').catch(e => (e.code === 'login' ? Promise.reject(e) : { error: e.message }))]);
  if (!j || j.status !== 'success' || !j.data || !Array.isArray(j.data.events)) fail('changed');
  const today = ymd(new Date());
  const list = j.data.events.map(e => ({
    id: str(e.crmEventId || e.id), name: str(e.name), date: dateOnly(e.weddingDate), time: str(e.eventTime), type: str(e.eventType),
    location: str(e.location), status: str(e.status), role: e.isMainDJ ? 'main' : e.isAssistantDJ ? 'assistant' : '', rawDate: str(e.weddingDate), from: 'portal'
  })).filter(e => e.id);
  // add every event from the site's "My Events" list (CRM) that the portal list doesn't have; fill in missing dates/places
  const diag = { portal: list.length, crm: null, added: 0 };
  if (b && b.status === 'success' && Array.isArray(b.data)) {
    const djId = str(b.meta && b.meta.djId), djName = str(b.meta && b.meta.djName).toLowerCase(), byId = new Map(list.map(e => [e.id, e]));
    const isMe = (x) => !!x && ((djId && String(x.id || x) === djId) || (djName && str(x.name).toLowerCase() === djName));
    const roleOf = (r) => isMe(r.Main_DJ) ? 'main' : isMe(r.Assistant_DJ) ? 'assistant' : '';
    diag.crm = b.data.length;
    for (const r of b.data) {
      const id = str(r.id); if (!id) continue;
      const crmDate = dateOnly(r.Date_Time_1), time = /T(\d{2}:\d{2})/.exec(str(r.Date_Time_1));
      const ex = byId.get(id);
      if (ex) { if (!ex.role) ex.role = roleOf(r); if (!ex.date && crmDate) ex.date = crmDate; if (!ex.location) ex.location = str(r.Location); if (!ex.type) ex.type = str(r.Event_Type); if (!ex.status) ex.status = str(r.Status); continue; }
      const e = { id, name: str(r.Client_Name) || str(r.Name), date: crmDate, time: time ? time[1] : '', type: str(r.Event_Type), location: str(r.Location),
        status: str(r.Status), role: roleOf(r), rawDate: str(r.Date_Time_1), from: 'crm' };
      if (/^EVN-?\d+/i.test(str(r.Name))) e.evn = (/EVN-?\d+/i.exec(str(r.Name)) || [''])[0].toUpperCase();
      list.push(e); byId.set(id, e); diag.added++;
    }
  } else if (b && b.error) diag.crmError = b.error;
  // EVERY coming event (and any event with no date yet) gets its details and the couple's choices — even if they chose nothing
  const upcoming = list.filter(e => !e.date || e.date >= today).sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999')).slice(0, 150);
  const det = await pool(upcoming, 5, e => details(e.id));
  upcoming.forEach((e, i) => { const d = det[i]; if (d && !d.error) { e.evn = d.evn; e.closure = d.closure; if (!e.name) e.name = d.name; if (!e.date && d.date) e.date = d.date; } else if (d) e.detError = d.error; });
  if (withSelections) {
    const sel = await pool(upcoming, 4, e => selections(e.id));
    upcoming.forEach((e, i) => { const s = sel[i]; if (s && !s.error) e.selections = s; else if (s) e.selError = s.error; });
  }
  return { events: list, fetchedAt: Date.now(), diag };
}
async function pdf(crmId) {
  const s = await selections(crmId); if (!s.rowId) throw new ALError('noportal', 'الفرح ده لسه ما اتعملوش بورتال على Audio Lab، فمفيش PDF اختيارات لسه.');
  const buf = await get('/server/api/pdf/event-selection/' + encodeURIComponent(s.rowId), { binary: true, timeout: 90000 });
  if (buf.slice(0, 4).toString() !== '%PDF') fail('changed', 'not a PDF');
  return buf;
}

module.exports = { openLogin, logout, status, events, selections, pdf, MSG };
