/* IO Capital PWA b79f58f2f9 */
(typeof globalThis !== "undefined" ? globalThis : window).IOP = Object.assign((typeof globalThis !== "undefined" ? globalThis : window).IOP || {}, { BUILD: "b79f58f2f9" });
/* ---- backend/supabase/functions/_shared (bundled) ---- */
(function (G) {
"use strict";
const __defs = {}, __cache = {};
function __req(n) { if (!__cache[n]) { if (!__defs[n]) throw new Error("missing module " + n); __cache[n] = __defs[n](); } return __cache[n]; }
__defs["util"] = function () {
// IO Capital backend · small helpers shared by every edge function and the node tests.
// Plain ES module, web-standard APIs only (fetch, Request, Response, crypto.subtle, TextEncoder):
// runs unchanged on Supabase's Deno runtime and on Node 18+.

const enc = new TextEncoder();
const dec = new TextDecoder();
const subtle = () => globalThis.crypto.subtle;

const str = (v) => (v == null ? '' : String(v)).trim();
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isDay = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s + 'T00:00:00Z'));
const isIso = (s) => typeof s === 'string' && s.length >= 10 && s.length <= 40 && !isNaN(new Date(s));
const ID_RE = /^[A-Za-z0-9_.:=^@+\-]{1,120}$/;
const isId = (s) => typeof s === 'string' && ID_RE.test(s);

/* ---- bytes ---- */
function toB64(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}
const fromB64 = (s) => Uint8Array.from(atob(String(s)), (c) => c.charCodeAt(0));
const toB64u = (bytes) => toB64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function fromB64u(s) {
  const t = String(s).replace(/-/g, '+').replace(/_/g, '/');
  return fromB64(t + '==='.slice((t.length + 3) % 4));
}
const toHex = (bytes) => Array.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), (x) => x.toString(16).padStart(2, '0')).join('');
function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0; parts.forEach((p) => { out.set(p, o); o += p.length; });
  return out;
}
const randomBytes = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));

/* ---- hashing ---- */
async function sha256(data) { return new Uint8Array(await subtle().digest('SHA-256', typeof data === 'string' ? enc.encode(data) : data)); }
async function sha256Hex(data) { return toHex(await sha256(data)); }
async function hmacSha256(keyBytes, data) {
  const k = await subtle().importKey('raw', typeof keyBytes === 'string' ? enc.encode(keyBytes) : keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await subtle().sign('HMAC', k, typeof data === 'string' ? enc.encode(data) : data));
}
// constant-time comparison of two strings (length leaks, contents do not)
function safeEqual(a, b) {
  const x = enc.encode(String(a == null ? '' : a)), y = enc.encode(String(b == null ? '' : b));
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}

/* ---- canonical JSON: sorted keys, so the same data always hashes the same ---- */
function canonical(v) {
  if (v === undefined) return 'null';
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  return '{' + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
}
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

/* ---- dates in a time zone (Intl, no library) ---- */
// parts of a moment as seen in zone tz: { y, m, d, hh, mm, wd (0 = Sunday), day: 'YYYY-MM-DD' }
function zoned(ms, tz) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short' });
  const p = {}; f.formatToParts(new Date(ms)).forEach((x) => { p[x.type] = x.value; });
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday);
  const hh = +p.hour % 24;
  return { y: +p.year, m: +p.month, d: +p.day, hh, mm: +p.minute, wd, day: p.year + '-' + p.month + '-' + p.day };
}
const jerusalemDay = (ms) => zoned(ms, 'Asia/Jerusalem').day;

/* ---- HTTP ---- */
function json(status, body, extra) {
  return new Response(JSON.stringify(body), { status, headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }, extra || {}) });
}
// the app's own public address, used when ALLOWED_ORIGINS is not set (an address, not a secret)
const DEFAULT_ORIGINS = 'https://ilayovad18-sketch.github.io';
// CORS for the browser-facing functions: only origins listed in ALLOWED_ORIGINS (comma separated) are echoed back
function corsHeaders(req, env) {
  const origin = req.headers.get('origin') || '';
  const allowed = (str(env('ALLOWED_ORIGINS')) || DEFAULT_ORIGINS).split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean);
  if (!origin || allowed.indexOf(origin) < 0) return {};
  return { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Max-Age': '600' };
}
// reads the body as text with a size cap (bytes); throws { status: 413 } when larger
async function readText(req, max) {
  const len = +(req.headers.get('content-length') || 0);
  if (len && len > max) throw { status: 413, message: 'payload too large' };
  const t = await req.text();
  if (enc.encode(t).length > max) throw { status: 413, message: 'payload too large' };
  return t;
}
async function readJson(req, max) {
  const t = await readText(req, max);
  try { return JSON.parse(t); } catch (e) { throw { status: 400, message: 'invalid JSON' }; }
}
const bearer = (req) => { const h = req.headers.get('authorization') || ''; return /^Bearer\s+(\S+)$/i.test(h) ? h.replace(/^Bearer\s+/i, '') : ''; };
// a hashed caller key for rate limits (the address itself is never stored)
async function callerKey(req, salt) {
  const ip = str(req.headers.get('cf-connecting-ip') || req.headers.get('x-real-ip') || (req.headers.get('x-forwarded-for') || '').split(',')[0]) || 'unknown';
  return (await sha256Hex(String(salt || '') + '|' + ip)).slice(0, 32);
}
// the error body every function returns: a code and a short message, never a stack, a key or a token
function fail(e, cors) {
  const status = e && e.status >= 400 && e.status < 600 ? e.status : 500;
  return json(status, { ok: false, error: status === 500 ? 'internal error' : str(e && e.message) || 'error' }, cors);
}

return { enc, dec, str, isObj, isDay, isIso, ID_RE, isId, toB64, fromB64, toB64u, fromB64u, toHex, concat, randomBytes, sha256, sha256Hex, hmacSha256, safeEqual, canonical, clone, zoned, jerusalemDay, json, DEFAULT_ORIGINS, corsHeaders, readText, readJson, bearer, callerKey, fail };
};
__defs["lists"] = function () {
// IO Capital backend · the app's lists and the Postgres table that holds each one.
// Every table has the same shape: (owner uuid, id text) primary key, data jsonb (the app's record as is),
// created_at / updated_at / deleted_at (soft delete), and generated client_id / doc_date columns for indexes.
// A list the app adds later and that is not named here goes to the generic table list_items (column list = its name),
// so nothing is lost before a dedicated table exists.

const LIST_TABLES = {
  // v1
  clients: 'clients', tx: 'tx', meetings: 'meetings', fees: 'fees', notes: 'notes',
  // v2 – v6
  holdings: 'holdings', flows: 'flows', mail: 'mail', tasks: 'tasks', whatsapp: 'whatsapp',
  valuations: 'valuations', trades: 'trades', decisions: 'decisions', benchmarks: 'benchmarks',
  msgTemplates: 'msg_templates', ledger: 'ledger',
  // v7
  prices: 'prices', prospects: 'prospects', opinions: 'opinions', testimonials: 'testimonials', waLog: 'wa_log', clientDocs: 'client_docs',
  // backend and v8
  snapshots: 'snapshots', questionnaireResponses: 'questionnaire_responses', invoices: 'invoices', payments: 'payments',
  feeAgreements: 'fee_agreements', goals: 'goals', notifications: 'notifications',
  receipts: 'receipts', payLog: 'pay_log', handled: 'handled', agreements: 'agreements', exams: 'exams', dividends: 'dividends',
  audit: 'app_audit', reportLog: 'report_log',
  // written by the scheduled routines through the ingest function, reviewed by the owner (status new -> accepted | dismissed)
  routineItems: 'routine_items'
};
const GENERIC_TABLE = 'list_items';
const SETTINGS_TABLE = 'settings';
const LIST_NAME_RE = /^[A-Za-z][A-Za-z0-9_]{0,40}$/;
// the record id rule: the app's ids (newId(), Gmail thread ids, "P-AAPL-2026-12-01", "wl-…") all fit
const RECORD_ID_RE = /^[A-Za-z0-9_.:=^@+\-]{1,120}$/;

const TABLE_LISTS = Object.keys(LIST_TABLES).reduce((o, l) => { o[LIST_TABLES[l]] = l; return o; }, {});
const allTables = () => Object.keys(LIST_TABLES).map((l) => LIST_TABLES[l]).concat(GENERIC_TABLE);
// list name -> { table, generic } ; null for a name that is not a valid list name
function tableFor(list) {
  if (typeof list !== 'string' || !LIST_NAME_RE.test(list)) return null;
  if (Object.prototype.hasOwnProperty.call(LIST_TABLES, list)) return { table: LIST_TABLES[list], generic: false };
  return { table: GENERIC_TABLE, generic: true };
}
// "data/users/<uid>/lists/<list>/<id>" | "data/users/<uid>/lists/<list>" | "data/users/<uid>/settings"
function parseDocPath(path) {
  const s = String(path == null ? '' : path).replace(/^\/+|\/+$/g, '');
  let m = /^data\/users\/([^/]+)\/settings$/.exec(s);
  if (m) return { kind: 'settings', uid: m[1] };
  m = /^data\/users\/([^/]+)\/lists\/([^/]+)(?:\/([^/]+))?$/.exec(s);
  if (!m) return null;
  const t = tableFor(m[2]);
  if (!t) return null;
  if (m[3] !== undefined && !RECORD_ID_RE.test(m[3])) return null;
  return { kind: m[3] === undefined ? 'collection' : 'doc', uid: m[1], list: m[2], id: m[3], table: t.table, generic: t.generic };
}
// a record the app can store: plain object with a string id that fits RECORD_ID_RE
const validRecord = (x) => !!x && typeof x === 'object' && !Array.isArray(x) && typeof x.id === 'string' && RECORD_ID_RE.test(x.id);

return { LIST_TABLES, GENERIC_TABLE, SETTINGS_TABLE, LIST_NAME_RE, RECORD_ID_RE, TABLE_LISTS, allTables, tableFor, parseDocPath, validRecord };
};
__defs["whatsapp_core"] = function () {
// IO Capital backend · WhatsApp Cloud API (Meta's official WhatsApp Business Platform), pure parts:
// phone numbers, the webhook signature, the webhook payload -> whatsapp docs, the 24-hour customer-service window,
// and the send request body. No unofficial library and no personal number: only the business number's Phone Number ID.
const { str, isObj, hmacSha256, toHex, safeEqual, enc } = __req("util");
const WINDOW_MS = 24 * 60 * 60 * 1000;
const APPROVAL_MAX_AGE_MS = 30 * 60 * 1000; // an approval older than this must be given again in the app
const GRAPH_VERSION = 'v21.0';

// the same rules as the app's Calc.normPhone: Israeli numbers in any common form -> E.164
function normPhone(v) {
  let s = String(v == null ? '' : v).trim();
  if (!s) return '';
  s = s.replace(/[\s\-().\/‎‏‪-‮]/g, '');
  if (/^00/.test(s)) s = '+' + s.slice(2);
  let plus = s[0] === '+';
  const d = s.replace(/\D/g, '');
  if (!d || d.length > 15) return '';
  if (!plus && d.indexOf('972') === 0) plus = true;
  if (plus) {
    if (d.indexOf('972') === 0) { let rest = d.slice(3); if (rest[0] === '0') rest = rest.slice(1); return /^\d{8,9}$/.test(rest) ? '+972' + rest : ''; }
    return d.length >= 8 ? '+' + d : '';
  }
  if (d[0] === '0') { const rest = d.slice(1); return /^\d{8,9}$/.test(rest) ? '+972' + rest : ''; }
  if (/^5\d{8}$/.test(d)) return '+972' + d;
  return '';
}
// Meta sends "972501234567" (digits, no plus)
const fromWaId = (waId) => normPhone('+' + String(waId || '').replace(/\D/g, ''));
const toWaId = (e164) => String(e164 || '').replace(/\D/g, '');

// client id whose phone matches; null when none or more than one client has that number
function matchClient(clients, phone) {
  const n = normPhone(phone);
  if (!n) return null;
  const hits = (clients || []).filter((c) => c && c.data && normPhone(c.data.phone) === n);
  return hits.length === 1 ? hits[0].id : null;
}

// X-Hub-Signature-256: "sha256=" + hex HMAC-SHA256(APP_SECRET, raw body bytes)
async function verifySignature(rawBody, header, appSecret) {
  if (!appSecret || typeof header !== 'string' || !/^sha256=[0-9a-f]{64}$/i.test(header)) return false;
  const mac = toHex(await hmacSha256(enc.encode(appSecret), typeof rawBody === 'string' ? enc.encode(rawBody) : rawBody));
  return safeEqual(mac, header.slice(7).toLowerCase());
}
// GET ?hub.mode=subscribe&hub.verify_token=…&hub.challenge=… -> the challenge, or null
function verifyChallenge(url, verifyToken) {
  const u = new URL(url);
  const mode = u.searchParams.get('hub.mode'), tok = u.searchParams.get('hub.verify_token') || '', ch = u.searchParams.get('hub.challenge') || '';
  if (mode !== 'subscribe' || !verifyToken || !safeEqual(tok, verifyToken) || !/^[\w-]{1,128}$/.test(ch)) return null;
  return ch;
}

const MEDIA_LABEL = { image: '[תמונה]', video: '[סרטון]', audio: '[הודעה קולית]', voice: '[הודעה קולית]', document: '[מסמך]', sticker: '[מדבקה]', location: '[מיקום]', contacts: '[איש קשר]', reaction: '[תגובה]', button: '[כפתור]', interactive: '[תשובה]' };
function textOf(m) {
  if (m.type === 'text') return str(m.text && m.text.body);
  if (m.type === 'button') return str(m.button && m.button.text) || MEDIA_LABEL.button;
  if (m.type === 'interactive') { const i = m.interactive || {}; return str((i.button_reply && i.button_reply.title) || (i.list_reply && i.list_reply.title)) || MEDIA_LABEL.interactive; }
  const cap = str(m[m.type] && m[m.type].caption);
  return (MEDIA_LABEL[m.type] || '[הודעה]') + (cap ? ' ' + cap : '');
}

// webhook body -> { messages: [whatsapp doc], statuses: [{ id, status, at, error? }] }
function parseWebhook(body, nowIso) {
  const out = { messages: [], statuses: [] };
  if (!isObj(body) || body.object !== 'whatsapp_business_account' || !Array.isArray(body.entry)) return out;
  body.entry.forEach((en) => (Array.isArray(en && en.changes) ? en.changes : []).forEach((ch) => {
    const v = ch && ch.field === 'messages' && isObj(ch.value) ? ch.value : null;
    if (!v) return;
    const names = {};
    (Array.isArray(v.contacts) ? v.contacts : []).forEach((c) => { if (c && c.wa_id) names[c.wa_id] = str(c.profile && c.profile.name).slice(0, 120); });
    const biz = v.metadata && v.metadata.display_phone_number ? normPhone('+' + String(v.metadata.display_phone_number).replace(/\D/g, '')) : '';
    (Array.isArray(v.messages) ? v.messages : []).forEach((m) => {
      if (!m || !/^[\w.=:+-]{4,200}$/.test(String(m.id || ''))) return;
      const from = fromWaId(m.from);
      const ts = +m.timestamp > 0 ? new Date(+m.timestamp * 1000).toISOString() : nowIso;
      out.messages.push({ id: String(m.id), conversationId: from || String(m.from || ''), direction: 'in', from, fromName: names[m.from] || '', to: biz, text: textOf(m).slice(0, 1000),
        date: ts, clientId: null, category: 'אחר', importance: 'medium', summary: '', status: 'new', source: 'webhook', syncedAt: nowIso, waType: str(m.type).slice(0, 20) });
    });
    (Array.isArray(v.statuses) ? v.statuses : []).forEach((s) => {
      if (!s || !/^[\w.=:+-]{4,200}$/.test(String(s.id || ''))) return;
      const st = str(s.status);
      if (['sent', 'delivered', 'read', 'failed'].indexOf(st) < 0) return;
      const e = Array.isArray(s.errors) && s.errors[0] ? { code: +s.errors[0].code || 0, title: str(s.errors[0].title).slice(0, 200) } : null;
      out.statuses.push(Object.assign({ id: String(s.id), status: st, at: +s.timestamp > 0 ? new Date(+s.timestamp * 1000).toISOString() : nowIso }, e ? { error: e } : {}));
    });
  }));
  return out;
}
const RANK = { sent: 1, delivered: 2, read: 3, failed: 4 };
// a delivery status never moves backwards (read stays read when a late "delivered" arrives)
function applyStatus(doc, s) {
  const cur = (doc && doc.delivery) || {};
  if (cur.status && RANK[cur.status] >= RANK[s.status] && cur.status !== 'failed') return null;
  const delivery = Object.assign({}, cur, { status: s.status, at: s.at });
  delivery[s.status + 'At'] = s.at;
  if (s.error) delivery.error = s.error;
  return Object.assign({}, doc, { delivery, updatedAt: s.at });
}

// the customer-service window: free text only within 24 h of the client's last inbound message
function windowOpen(lastInboundIso, nowMs) {
  const t = Date.parse(lastInboundIso || '');
  return isFinite(t) && nowMs - t >= 0 && nowMs - t < WINDOW_MS;
}

// checks a message row the owner approved in the app -> { ok, error, mode: 'text' | 'template', body }
// msg = the stored whatsapp doc; templates = backend/whatsapp/templates.json "templates"; approvedBy must be the caller
function checkSend(msg, o) {
  const x = o || {}, now = x.nowMs;
  if (!isObj(msg)) return { ok: false, error: 'message not found' };
  if (msg.direction !== 'out') return { ok: false, error: 'not an outgoing message' };
  if (msg.status !== 'approved') return { ok: false, error: msg.status === 'sent' || msg.status === 'sending' ? 'already sent' : 'not approved in the app' };
  const at = Date.parse(msg.approvedAt || '');
  if (!isFinite(at) || at > now + 60000) return { ok: false, error: 'approval time missing' };
  if (now - at > APPROVAL_MAX_AGE_MS) return { ok: false, error: 'approval expired: approve again in the app' };
  if (!msg.approvedBy || msg.approvedBy !== x.userId) return { ok: false, error: 'approved by someone else' };
  const to = normPhone(msg.to);
  if (!to) return { ok: false, error: 'bad recipient number' };
  if (x.optedOut) return { ok: false, error: 'the client has not agreed to WhatsApp messages' };
  const open = windowOpen(x.lastInboundAt, now);
  if (msg.template && isObj(msg.template)) {
    const name = str(msg.template.name);
    const t = (x.templates || []).find((tp) => tp.name === name);
    if (!t) return { ok: false, error: 'unknown template' };
    const params = Array.isArray(msg.template.params) ? msg.template.params.map((p) => str(p)) : [];
    if (params.length !== t.params) return { ok: false, error: 'template needs ' + t.params + ' values' };
    if (params.some((p) => !p || p.length > 500 || /[\n\t]|\s{5,}/.test(p) || /\[למלא\]/.test(p))) return { ok: false, error: 'a template value is empty or not allowed' };
    return { ok: true, mode: 'template', body: templateBody(to, name, t.language || 'he', params) };
  }
  const text = str(msg.text);
  if (!text) return { ok: false, error: 'empty message' };
  if (text.length > 4096) return { ok: false, error: 'message too long' };
  if (/\[למלא\]/.test(text)) return { ok: false, error: 'the message still has [למלא]' };
  if (!open) return { ok: false, error: 'outside the 24-hour window: choose an approved template' };
  return { ok: true, mode: 'text', body: { messaging_product: 'whatsapp', recipient_type: 'individual', to: toWaId(to), type: 'text', text: { preview_url: false, body: text } } };
}
function templateBody(toE164, name, lang, params) {
  const t = { name, language: { code: lang } };
  if (params.length) t.components = [{ type: 'body', parameters: params.map((p) => ({ type: 'text', text: p })) }];
  return { messaging_product: 'whatsapp', recipient_type: 'individual', to: toWaId(toE164), type: 'template', template: t };
}
const graphUrl = (phoneNumberId, version) => 'https://graph.facebook.com/' + (version || GRAPH_VERSION) + '/' + encodeURIComponent(phoneNumberId) + '/messages';

return { WINDOW_MS, APPROVAL_MAX_AGE_MS, GRAPH_VERSION, normPhone, fromWaId, toWaId, matchClient, verifySignature, verifyChallenge, parseWebhook, applyStatus, windowOpen, checkSend, templateBody, graphUrl };
};
__defs["prices_core"] = function () {
// IO Capital backend · closing prices from the alpha-engine JSON, and when to fetch them.
// Source: https://raw.githubusercontent.com/ilayovad18-sketch/alpha-engine/main/data.json (public, CORS-readable)
//   { at: epoch ms, usdils: number, market: [{ sym, price, chg, cur }] }
//   .TA prices are already in ILS (cur "ILS"); USD prices convert with usdils. chg = the day's change in percent.
// This file is also bundled into the phone app (src/pwa/prices.js uses the same mapping through IOP.Shared).
const { zoned, isObj, str } = __req("util");
const ALPHA_URL = 'https://raw.githubusercontent.com/ilayovad18-sketch/alpha-engine/main/data.json';
// chg is read as a percent change of the day (prevClose = price / (1 + chg/100)). Set to false if it turns out to be absolute.
const CHG_IS_PERCENT = true;
const SYM_RE = /^[A-Z0-9.^=-]{1,20}$/;

// Exchange hours in each exchange's own time zone (holidays are not modelled: a run on a holiday just finds no new prices).
// TASE trades Monday–Friday since January 2026; the Friday session is shorter. Check against tase.co.il before relying on the minutes.
const SESSIONS = {
  tase: { tz: 'Asia/Jerusalem', days: { 1: ['09:45', '17:30'], 2: ['09:45', '17:30'], 3: ['09:45', '17:30'], 4: ['09:45', '17:30'], 5: ['09:45', '14:00'] } },
  us: { tz: 'America/New_York', days: { 1: ['09:30', '16:00'], 2: ['09:30', '16:00'], 3: ['09:30', '16:00'], 4: ['09:30', '16:00'], 5: ['09:30', '16:00'] } }
};
const mins = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
// { tase: 'open' | 'closed' | 'after', us: …, day: { tase, us } } – 'after' = within `afterMin` minutes after today's close
function marketState(ms, afterMin) {
  const out = { day: {} };
  Object.keys(SESSIONS).forEach((k) => {
    const s = SESSIONS[k], z = zoned(ms, s.tz), w = s.days[z.wd], t = z.hh * 60 + z.mm;
    out.day[k] = z.day;
    if (!w) { out[k] = 'closed'; return; }
    const o = mins(w[0]), c = mins(w[1]);
    out[k] = t >= o && t < c ? 'open' : t >= c && t < c + (afterMin == null ? 90 : afterMin) ? 'after' : 'closed';
  });
  return out;
}
// the hourly cron asks: fetch now? -> { fetch, eod: [markets whose day just closed] }
function runPlan(ms, eodDone) {
  const st = marketState(ms, 90), done = eodDone || {};
  const eod = Object.keys(SESSIONS).filter((k) => st[k] === 'after' && !done[k + ':' + st.day[k]]);
  return { fetch: st.tase === 'open' || st.us === 'open' || eod.length > 0, eod, state: st };
}

// is it the alpha-engine shape? -> { ok, error, at, usdils, market[] } (bad rows dropped, counted)
function parseAlpha(j) {
  if (!isObj(j) || !Array.isArray(j.market)) return { ok: false, error: 'not the alpha-engine shape' };
  const at = +j.at, usdils = +j.usdils;
  if (!(at > 1.5e12 && at < 4e12)) return { ok: false, error: 'bad timestamp' };
  const market = [];
  let dropped = 0;
  j.market.forEach((m) => {
    const sym = str(m && m.sym).toUpperCase(), price = +(m && m.price), chg = m && m.chg != null && m.chg !== '' ? +m.chg : null;
    const cur = (str(m && m.cur) || (/\.TA$/.test(sym) ? 'ILS' : 'USD')).toUpperCase();
    if (!SYM_RE.test(sym) || !(price > 0) || !isFinite(price) || !/^[A-Z]{3}$/.test(cur) || (chg !== null && !isFinite(chg))) { dropped++; return; }
    market.push({ sym, price, chg, cur: cur === 'ILA' ? 'ILS' : cur });
  });
  return { ok: true, at, usdils: usdils > 0 && isFinite(usdils) ? usdils : null, market, dropped };
}
function prevCloseOf(price, chg) {
  if (chg == null || !isFinite(chg)) return null;
  const p = CHG_IS_PERCENT ? price / (1 + chg / 100) : price - chg;
  return p > 0 && isFinite(p) ? Math.round(p * 10000) / 10000 : null;
}
// the app's prices docs (README v7 shape) for one alpha-engine snapshot; date = the Israel day of `at`
function priceDocs(snap, nowIso, source) {
  const date = zoned(snap.at, 'Asia/Jerusalem').day;
  return snap.market.map((m) => {
    const d = { id: 'P-' + m.sym + '-' + date, symbol: m.sym, date, close: m.price, currency: m.cur, source: source || 'routine', updatedAt: nowIso };
    const pc = prevCloseOf(m.price, m.chg);
    if (pc) d.prevClose = pc;
    return d;
  });
}
// one end-of-day snapshot doc (list "snapshots"): the whole market and the dollar rate of that day
function snapshotDoc(snap, markets, nowIso) {
  const date = zoned(snap.at, 'Asia/Jerusalem').day;
  return { id: 'S-' + date, date, kind: 'eod', markets: markets.slice().sort(), at: new Date(snap.at).toISOString(), usdils: snap.usdils,
    market: snap.market.map((m) => ({ sym: m.sym, price: m.price, chg: m.chg, cur: m.cur })), source: 'alphaengine', updatedAt: nowIso };
}
// a quote in the phone app's "Prices" server shape, from a parsed snapshot
function quoteFrom(snap, symbol) {
  const sym = str(symbol).toUpperCase();
  const m = snap.market.find((x) => x.sym === sym);
  if (!m) return null;
  return { symbol: sym, close: m.price, prevClose: prevCloseOf(m.price, m.chg), date: zoned(snap.at, 'Asia/Jerusalem').day, currency: m.cur, source: 'alphaengine' };
}

// v9.5 · per-client end-of-day snapshots on the server, so month-end values exist even when no device was open.
// Same rule as the app's takeSnapshots: active clients only ("לקוח פעיל", no demo), every holding priced by this feed,
// every currency with a rate (ILS as is, ILA / 100, USD × usdils), otherwise no snapshot for that client (never partial).
// value = Σ quantity × close in ₪ + max(0, cash), rounded to agorot like Calc.makeSnapshot. invested stays null (the app
// works it out from flows). -> [{ id: snap-<clientId>-<day>, ... }]
const r2 = (n) => Math.round(n * 100) / 100;
function clientSnapshots(snap, clients, holdings, nowIso) {
  const day = zoned(snap.at, 'Asia/Jerusalem').day;
  const book = new Map(snap.market.map((m) => [m.sym, m]));
  const unit = (m) => (m.cur === 'ILS' || m.cur === 'NIS' ? m.price : m.cur === 'ILA' || m.cur === 'ILX' ? m.price / 100 : m.cur === 'USD' && snap.usdils > 0 ? m.price * snap.usdils : null);
  const out = [];
  (clients || []).forEach((c) => {
    if (!c || !c.id || c.demo || c.status !== 'לקוח פעיל') return;
    const hs = (holdings || []).filter((h) => h && h.clientId === c.id && +h.quantity !== 0 && str(h.symbol));
    if (!hs.length) return;
    let total = 0;
    for (const h of hs) {
      const m = book.get(str(h.symbol).toUpperCase());
      const u = m ? unit(m) : null;
      if (u == null || !isFinite(+h.quantity)) return;
      total += +h.quantity * u;
    }
    const cash = r2(Math.max(0, +c.cash || 0)), value = r2(total + cash);
    if (!(value > 0)) return;
    out.push({ id: 'snap-' + String(c.id).replace(/[^\w-]/g, '_') + '-' + day, clientId: String(c.id), date: day, value, invested: null, cash, holdingsValue: r2(total),
      pricesAt: new Date(snap.at).toISOString(), source: 'routine', by: 'server', createdAt: nowIso });
  });
  return out;
}

return { ALPHA_URL, CHG_IS_PERCENT, SESSIONS, marketState, runPlan, parseAlpha, prevCloseOf, priceDocs, snapshotDoc, quoteFrom, clientSnapshots };
};
__defs["migrate_core"] = function () {
// IO Capital backend · the app's "גיבוי מלא (JSON)" <-> database rows, and the comparison report.
// Backup format (README v6): { app: "io-capital-management", version: 3, exportedAt, settings, lists: { <list>: [records] } }
// (version 1 / 2 files keep the lists at the top level). Used by backend/migrate/migrate.js (node), the backup function
// (Deno) and the phone app's "העבר את הנתונים המקומיים ל־Supabase" (bundled into pwa/shim.js as IOP.Shared).
const { canonical, sha256Hex, isObj, clone } = __req("util");
const { tableFor, validRecord, LIST_TABLES, GENERIC_TABLE } = __req("lists");
const BACKUP_APP_NAME = 'io-capital-management';
const BACKUP_VERSION = 3;
// never copied anywhere: the in-app PIN lock (same list as the app's Calc.stripSecrets) and the phone-only provider keys
const SECRET_KEYS = ['pin', 'pinRec', 'pinState', 'pinHash', 'pinSalt', 'lockIdle', 'priceKey', 'priceProvider', 'clientId', 'anonKey', 'refreshToken'];
function stripSecretSettings(s) { const o = Object.assign({}, isObj(s) ? s : {}); SECRET_KEYS.forEach((k) => { delete o[k]; }); return o; }

// a parsed backup -> { ok, error, lists: { list: [records] }, settings, skipped: { list: n }, invalidLists[] }
function readBackup(o) {
  if (!isObj(o)) return { ok: false, error: 'not a JSON object' };
  if (o.app != null && o.app !== BACKUP_APP_NAME) return { ok: false, error: 'a backup of another app' };
  const src = isObj(o.lists) ? o.lists : o;
  const lists = {}, skipped = {}, invalidLists = [];
  Object.keys(src).forEach((name) => {
    if (!Array.isArray(src[name])) return;
    if (!tableFor(name)) { invalidLists.push(name); return; }
    const good = src[name].filter(validRecord);
    skipped[name] = src[name].length - good.length;
    // the same id twice in one list: the later copy wins, as it would in the app's store
    const by = new Map(); good.forEach((r) => by.set(r.id, r));
    lists[name] = Array.from(by.values()).map(clone);
  });
  if (!Object.keys(lists).length) return { ok: false, error: 'no lists found' };
  return { ok: true, lists, settings: isObj(o.settings) ? stripSecretSettings(o.settings) : null, skipped, invalidLists, exportedAt: String(o.exportedAt || ''), version: +o.version || 0 };
}

// -> { tables: { <table>: [{ id, data, list? }] }, settings } (list is set for the generic table)
function toPayload(b) {
  const tables = {};
  Object.keys(b.lists).forEach((name) => {
    const t = tableFor(name);
    (tables[t.table] = tables[t.table] || []).push(...b.lists[name].map((r) => (t.generic ? { list: name, id: r.id, data: r } : { id: r.id, data: r })));
  });
  return { format: 'io-capital-import', version: 1, tables, settings: b.settings };
}

// SQL for the Supabase SQL editor. ownerExpr defaults to the project's single owner (public.app_owners).
const OWNER_SQL = '(select user_id from public.app_owners order by created_at limit 1)';
function dollar(s) {
  let tag = 'io';
  for (let i = 0; s.indexOf('$' + tag + '$') >= 0; i++) tag = 'io' + i;
  return '$' + tag + '$' + s + '$' + tag + '$';
}
function toSql(payload, ownerUuid) {
  if (ownerUuid && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ownerUuid)) throw new Error('owner must be a uuid');
  const owner = ownerUuid ? "'" + ownerUuid.toLowerCase() + "'::uuid" : OWNER_SQL;
  const lines = ['-- IO Capital · import generated by backend/migrate/migrate.js. Run once in the Supabase SQL editor.', '-- Existing rows with the same id are replaced (and undeleted). Nothing else changes.', 'begin;'];
  Object.keys(payload.tables).sort().forEach((table) => {
    if (!/^[a-z_]+$/.test(table)) throw new Error('bad table ' + table);
    const generic = table === GENERIC_TABLE;
    const rows = payload.tables[table];
    for (let i = 0; i < rows.length; i += 200) {
      const chunk = rows.slice(i, i + 200).map((r) => '  (' + owner + ', ' + (generic ? dollar(r.list) + ', ' : '') + dollar(r.id) + ', ' + dollar(JSON.stringify(r.data)) + '::jsonb)');
      lines.push('insert into public.' + table + ' (owner, ' + (generic ? 'list, ' : '') + 'id, data) values');
      lines.push(chunk.join(',\n'));
      lines.push('on conflict (owner, ' + (generic ? 'list, ' : '') + 'id) do update set data = excluded.data, deleted_at = null;');
    }
  });
  if (payload.settings) lines.push('insert into public.settings (owner, data) values (' + owner + ', ' + dollar(JSON.stringify(payload.settings)) + '::jsonb)\non conflict (owner) do update set data = excluded.data;');
  lines.push('commit;');
  return lines.join('\n') + '\n';
}

// rows read back from the database (per table: [{ id, data, list?, deleted_at? }]) -> the app's backup format
function exportBackup(rowsByTable, settings, nowIso) {
  const lists = {}, deleted = {};
  Object.keys(LIST_TABLES).forEach((l) => { lists[l] = []; });
  const back = {}; Object.keys(LIST_TABLES).forEach((l) => { back[LIST_TABLES[l]] = l; });
  Object.keys(rowsByTable || {}).forEach((table) => (rowsByTable[table] || []).forEach((r) => {
    const name = table === GENERIC_TABLE ? r.list : back[table];
    if (!name) return;
    if (r.deleted_at) { (deleted[name] = deleted[name] || []).push(r.id); return; }
    if (!lists[name]) lists[name] = [];
    lists[name].push(Object.assign({}, r.data, { id: r.id }));
  }));
  Object.keys(lists).forEach((l) => lists[l].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)));
  return { app: BACKUP_APP_NAME, version: BACKUP_VERSION, exportedAt: nowIso, settings: stripSecretSettings(settings || {}), lists, meta: { source: 'supabase', deleted } };
}

// per list and per field: a SHA-256 over the sorted "id<TAB>canonical JSON of the value" lines
async function fieldSums(records) {
  const fields = {};
  records.forEach((r) => Object.keys(r).forEach((k) => { if (k !== 'id') (fields[k] = fields[k] || []).push(r.id + '\t' + canonical(r[k])); }));
  const out = {};
  for (const k of Object.keys(fields).sort()) out[k] = (await sha256Hex(fields[k].sort().join('\n'))).slice(0, 16);
  return out;
}
// a = what should be there (the backup), b = what is there (read back) -> report
async function compareLists(aLists, bLists) {
  const names = Array.from(new Set(Object.keys(aLists || {}).concat(Object.keys(bLists || {})))).sort();
  const lists = [];
  let ok = true;
  for (const name of names) {
    const a = (aLists && aLists[name]) || [], b = (bLists && bLists[name]) || [];
    if (!a.length && !b.length) continue;
    const ai = new Set(a.map((r) => r.id)), bi = new Set(b.map((r) => r.id));
    const missing = Array.from(ai).filter((id) => !bi.has(id)).sort(), extra = Array.from(bi).filter((id) => !ai.has(id)).sort();
    const sa = await fieldSums(a.filter((r) => bi.has(r.id))), sb = await fieldSums(b.filter((r) => ai.has(r.id)));
    const fields = Array.from(new Set(Object.keys(sa).concat(Object.keys(sb)))).sort().map((f) => ({ field: f, backup: sa[f] || '-', imported: sb[f] || '-', equal: sa[f] === sb[f] }));
    const differ = fields.filter((f) => !f.equal).map((f) => f.field);
    const good = !missing.length && !differ.length;
    if (!good) ok = false;
    lists.push({ list: name, backup: a.length, imported: b.length, missing, extra, differ, fields, ok: good });
  }
  return { ok, lists };
}
// a short plain-text table of the report (Hebrew headers; ids are listed, never record contents)
function reportText(rep) {
  const rows = ['רשימה | בגיבוי | יובאו | חסרים | שדות שונים | מצב', '--- | --- | --- | --- | --- | ---'];
  rep.lists.forEach((l) => rows.push([l.list, l.backup, l.imported, l.missing.length ? l.missing.length + ' (' + l.missing.slice(0, 5).join(', ') + (l.missing.length > 5 ? ', …' : '') + ')' : '0', l.differ.join(', ') || '-', l.ok ? 'תקין' : 'לבדוק'].join(' | ')));
  rows.push(rep.ok ? 'הכול תואם.' : 'יש הבדלים – לא למחוק את המקור עד שהם מוסברים.');
  return rows.join('\n');
}

// backups kept: the newest `keep` days by the date in the file name io-backup-YYYY-MM-DD.json -> names to delete
function retention(names, todayDay, keepDays) {
  const limit = new Date(Date.parse(todayDay + 'T00:00:00Z') - (keepDays - 1) * 86400000).toISOString().slice(0, 10);
  return (names || []).filter((n) => { const m = /io-backup-(\d{4}-\d{2}-\d{2})\.json$/.exec(n); return m && m[1] < limit; }).sort();
}
const backupName = (day) => 'io-backup-' + day + '.json';

return { BACKUP_APP_NAME, BACKUP_VERSION, SECRET_KEYS, stripSecretSettings, readBackup, toPayload, toSql, exportBackup, compareLists, reportText, retention, backupName };
};
__defs["questionnaire_core"] = function () {
// IO Capital backend · the public intake questionnaire: definition check, answer validation and the risk score.
// The same code runs in the browser page (pwa/q/, bundled) and in the questionnaire-submit function, which never
// trusts the page: it validates again and computes the score itself.
const { str, isObj, randomBytes } = __req("util");
const { normPhone } = __req("whatsapp_core");
const TYPES = ['text', 'tel', 'email', 'number', 'choice', 'checkbox', 'textarea'];
const KEY_RE = /^[a-zA-Z][a-zA-Z0-9]{0,30}$/;
const EMAIL_RE = /^[^\s@<>"',;]{1,64}@[^\s@<>"',;]{1,190}\.[a-zA-Z]{2,24}$/;
// the same bands as the app's Calc.riskScore: שמרני up to 7 points, מאוזן up to 13, צמיחה above; a horizon under two years caps it
const BANDS = [{ upTo: 7, profile: 'שמרני' }, { upTo: 13, profile: 'מאוזן' }, { upTo: Infinity, profile: 'צמיחה' }];
const SHORT_HORIZON = 'פחות משנתיים';
const CONSENT_KEY = 'privacyConsent';

// The definition is the app's Calc.QUESTIONNAIRE (sections[].fields[]), copied to backend/questionnaire.json by
// backend/scripts/sync-shared.js. -> [] when fine, else a list of problems.
function checkDefinition(def) {
  const errs = [], keys = new Set();
  if (!isObj(def) || !Array.isArray(def.sections) || !def.sections.length) return ['no sections'];
  if (!str(def.id)) errs.push('id');
  if (!isObj(def.privacy) || !str(def.privacy.url)) errs.push('privacy url');
  if (!str(def.note)) errs.push('note');
  def.sections.forEach((s, si) => {
    if (!str(s.title) || !Array.isArray(s.fields) || !s.fields.length) errs.push('section ' + si);
    (s.fields || []).forEach((f) => {
      if (!KEY_RE.test(f.key || '') || keys.has(f.key)) errs.push('key ' + f.key);
      keys.add(f.key);
      if (TYPES.indexOf(f.type) < 0) errs.push('type ' + f.key);
      if (!str(f.label)) errs.push('label ' + f.key);
      if (f.type === 'choice') {
        const o = f.options || [];
        if (o.length < 2 || new Set(o).size !== o.length || o.some((v) => typeof v !== 'string' || !v)) errs.push('options ' + f.key);
        if (f.score && (f.score.length !== o.length || f.score.some((n) => !(n >= 0)))) errs.push('score ' + f.key);
      } else if (f.score) errs.push('score on a non-choice ' + f.key);
    });
  });
  if (!keys.has(CONSENT_KEY)) errs.push('no ' + CONSENT_KEY + ' checkbox');
  if (!keys.has('fullName')) errs.push('no fullName');
  return errs;
}
const fieldsOf = (def) => def.sections.reduce((a, s) => a.concat(s.fields), []);
const questionsOf = fieldsOf;

// raw answers -> { ok, errors: { key: message }, clean, contact }. The app's own rules (Calc.validateResponse: required
// fields, the consent box ticked, choices from the list) plus the checks a public endpoint needs (types, lengths, formats).
function validateAnswers(def, raw, nowMs) {
  const errors = {}, clean = {};
  const a = isObj(raw) ? raw : {};
  const year = new Date(nowMs || Date.now()).getUTCFullYear();
  fieldsOf(def).forEach((f) => {
    const v = a[f.key];
    if (f.type === 'checkbox') {
      if (v === true) clean[f.key] = true; else if (v != null && v !== false) errors[f.key] = 'ערך לא תקין';
      if (f.required && v !== true) errors[f.key] = f.key === CONSENT_KEY ? 'צריך לאשר כדי לשלוח' : 'שדה חובה';
      return;
    }
    const empty = v == null || (typeof v === 'string' && !v.trim());
    if (empty) { if (f.required) errors[f.key] = 'שדה חובה'; return; }
    if (f.type === 'number') {
      const n = typeof v === 'number' ? v : Number(String(v).replace(/[,\s₪]/g, ''));
      if (!isFinite(n) || n < 0 || n > 1e10) { errors[f.key] = 'מספר לא תקין'; return; }
      if (f.key === 'birthYear' && (n < 1900 || n > year || n % 1)) { errors[f.key] = 'שנה לא תקינה'; return; }
      clean[f.key] = Math.round(n * 100) / 100;
      return;
    }
    if (typeof v !== 'string') { errors[f.key] = 'ערך לא תקין'; return; }
    const s = v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();
    if (f.type === 'choice') { if ((f.options || []).indexOf(s) < 0) errors[f.key] = 'בחירה לא תקינה'; else clean[f.key] = s; return; }
    const max = f.max || (f.type === 'textarea' ? 1000 : f.personal ? 120 : 500);
    if (s.length > max) { errors[f.key] = 'ארוך מדי (עד ' + max + ' תווים)'; return; }
    if (f.type === 'email') { if (!EMAIL_RE.test(s)) errors[f.key] = 'כתובת מייל לא תקינה'; else clean[f.key] = s.toLowerCase(); }
    else if (f.type === 'tel') { const p = normPhone(s); if (!p) errors[f.key] = 'מספר טלפון לא תקין'; else clean[f.key] = p; }
    else clean[f.key] = f.type === 'textarea' ? s : s.replace(/\s+/g, ' ');
  });
  const contact = { name: clean.fullName || '', email: clean.email || '', phone: clean.phone || '' };
  return { ok: !Object.keys(errors).length, errors, clean, contact };
}

// the app's Calc.riskScore, unchanged: -> { score, max, profile, capped, parts, missing }
function scoreAnswers(def, answers) {
  const a = answers || {}, parts = [], miss = [];
  let score = 0, max = 0;
  fieldsOf(def).forEach((f) => {
    if (!f.score) return;
    max += Math.max.apply(null, f.score);
    const i = f.options.indexOf(str(a[f.key]));
    if (i < 0) { miss.push(f.label); return; }
    score += f.score[i]; parts.push({ key: f.key, label: f.label, answer: f.options[i], points: f.score[i] });
  });
  const profile = miss.length ? null : BANDS.find((b) => score <= b.upTo).profile;
  const capped = profile && str(a.horizon) === SHORT_HORIZON && profile !== 'שמרני';
  return { score, max, profile: capped ? 'שמרני' : profile, capped, parts, missing: miss };
}

// the stored questionnaireResponses doc (no IP address, no user agent)
function responseDoc(def, v, risk, id, nowIso) {
  const consentField = fieldsOf(def).find((f) => f.key === CONSENT_KEY) || {};
  return { id, formId: def.id, createdAt: nowIso, updatedAt: nowIso, receivedAt: nowIso, status: 'new', source: 'public-form',
    name: v.contact.name, email: v.contact.email, phone: v.contact.phone, answers: v.clean, risk,
    consent: { privacy: true, at: nowIso, version: str(def.privacy && def.privacy.version), text: str(consentField.label) } };
}

// a code the person can type: 4 groups of 4 from an alphabet without look-alikes
function newDeleteCode() {
  const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', b = randomBytes(16);
  let s = ''; for (let i = 0; i < 16; i++) s += A[b[i] % A.length];
  return s.match(/.{4}/g).join('-');
}
const normCode = (c) => str(c).toUpperCase().replace(/[^A-Z0-9]/g, '');

return { EMAIL_RE, BANDS, SHORT_HORIZON, CONSENT_KEY, checkDefinition, fieldsOf, questionsOf, validateAnswers, scoreAnswers, responseDoc, newDeleteCode, normCode };
};
__defs["questionnaire_def"] = function () {
// Generated by backend/scripts/sync-shared.js from src/calc_v5b.js. Do not edit here.
const QUESTIONNAIRE = {
 "generatedFrom": "src/calc_v5b.js",
 "id": "io-intake-v1",
 "title": "שאלון היכרות לפני פגישה",
 "minimal": true,
 "sections": [
  {
   "key": "personal",
   "title": "פרטים אישיים",
   "fields": [
    {
     "key": "fullName",
     "label": "שם מלא",
     "type": "text",
     "required": true,
     "personal": true
    },
    {
     "key": "phone",
     "label": "טלפון",
     "type": "tel",
     "required": true,
     "personal": true
    },
    {
     "key": "email",
     "label": "מייל",
     "type": "email",
     "required": true,
     "personal": true
    },
    {
     "key": "birthYear",
     "label": "שנת לידה",
     "type": "number",
     "required": false,
     "personal": true
    }
   ]
  },
  {
   "key": "goals",
   "title": "מטרות",
   "fields": [
    {
     "key": "goal",
     "label": "למה הכסף מיועד?",
     "type": "choice",
     "options": [
      "חיסכון כללי",
      "דירה",
      "לימודים / ילדים",
      "פרישה",
      "אחר"
     ],
     "required": true
    },
    {
     "key": "goalAmount",
     "label": "סכום יעד משוער (₪, לא חובה)",
     "type": "number",
     "required": false
    }
   ]
  },
  {
   "key": "horizon",
   "title": "אופק",
   "fields": [
    {
     "key": "horizon",
     "label": "מתי ייתכן שיהיה צורך בכסף?",
     "type": "choice",
     "options": [
      "פחות משנתיים",
      "2–5 שנים",
      "5–10 שנים",
      "יותר מ־10 שנים"
     ],
     "required": true,
     "score": [
      0,
      1,
      2,
      3
     ]
    }
   ]
  },
  {
   "key": "experience",
   "title": "ניסיון בהשקעות",
   "fields": [
    {
     "key": "experience",
     "label": "הניסיון שלך",
     "type": "choice",
     "options": [
      "אין",
      "קרנות / קופות בלבד",
      "מניות או קרנות סל",
      "מסחר פעיל שנים"
     ],
     "required": true,
     "score": [
      0,
      1,
      2,
      3
     ]
    }
   ]
  },
  {
   "key": "risk",
   "title": "סבילות לסיכון",
   "fields": [
    {
     "key": "drop20",
     "label": "אם התיק ירד 20% בחודש, מה הכי סביר שיקרה?",
     "type": "choice",
     "options": [
      "אמכור הכול",
      "אמכור חלק",
      "אחכה",
      "אוסיף עוד"
     ],
     "required": true,
     "score": [
      0,
      1,
      2,
      3
     ]
    },
    {
     "key": "tradeoff",
     "label": "מה חשוב לך יותר?",
     "type": "choice",
     "options": [
      "שהקרן לא תרד",
      "יציבות עם צמיחה קטנה",
      "איזון",
      "צמיחה גם עם תנודות חזקות"
     ],
     "required": true,
     "score": [
      0,
      1,
      2,
      3
     ]
    },
    {
     "key": "sleep",
     "label": "עד כמה תנודות בשווי מטרידות אותך?",
     "type": "choice",
     "options": [
      "מאוד",
      "קצת",
      "כמעט לא",
      "בכלל לא"
     ],
     "required": true,
     "score": [
      0,
      1,
      2,
      3
     ]
    }
   ]
  },
  {
   "key": "finance",
   "title": "מצב פיננסי כללי",
   "fields": [
    {
     "key": "emergency",
     "label": "יש לך כרית ביטחון ל־3–6 חודשים?",
     "type": "choice",
     "options": [
      "לא",
      "חלקית",
      "כן"
     ],
     "required": true,
     "score": [
      0,
      1,
      2
     ]
    },
    {
     "key": "share",
     "label": "איזה חלק מהחיסכון שלך יושקע כאן?",
     "type": "choice",
     "options": [
      "רובו",
      "כמחצית",
      "פחות מרבע"
     ],
     "required": true,
     "score": [
      0,
      1,
      2
     ]
    },
    {
     "key": "monthly",
     "label": "הפקדה חודשית אפשרית (₪, לא חובה)",
     "type": "number",
     "required": false
    }
   ]
  },
  {
   "key": "prefs",
   "title": "העדפות",
   "fields": [
    {
     "key": "channel",
     "label": "איך נוח לך לקבל עדכונים?",
     "type": "choice",
     "options": [
      "וואטסאפ",
      "מייל",
      "טלפון"
     ],
     "required": false
    },
    {
     "key": "exclusions",
     "label": "יש תחומים שמעדיפים לא להשקיע בהם?",
     "type": "text",
     "required": false
    }
   ]
  },
  {
   "key": "consent",
   "title": "פרטיות",
   "fields": [
    {
     "key": "privacyConsent",
     "label": "אני מסכים/ה שהפרטים ישמשו את IO Capital רק להכנת הפגישה והליווי, ושאפשר לבקש את מחיקתם בכל עת.",
     "type": "checkbox",
     "required": true
    }
   ]
  }
 ],
 "note": "השאלון הוא כלי היכרות ולא מחליף בירור התאמה רגולטורי.",
 "intro": "כמה דקות של שאלות, כדי שנגיע לפגישה הראשונה מוכנים. התשובות נשמרות אצל IO Capital בלבד.",
 "privacy": {
  "version": "2026-12",
  "url": "../privacy.html"
 },
 "brand": "IO Capital",
 "tagline": "PLAN • INVEST • GROW"
};

return { QUESTIONNAIRE };
};
const out = {};
["util","lists","whatsapp_core","prices_core","migrate_core","questionnaire_core","questionnaire_def"].forEach(function (n) { out[n] = __req(n); });
(G.IOP = G.IOP || {}).Shared = out;
})(typeof window !== "undefined" ? window : globalThis);

/* ---- vault.js ---- */
/* IO Capital PWA · vault: encrypted document store on IndexedDB (AES-GCM, key from a passphrase with PBKDF2-SHA256).
   Each document is stored as { iv, ct } under its path; the path is bound to the ciphertext as AES-GCM additional data,
   so a record cannot be moved to another path. The key lives only in memory (non-extractable CryptoKey) until lock(). */
(function (G) {
  'use strict';
  const IOP = G.IOP = G.IOP || {};
  const DB_NAME = 'io-capital-pwa', DB_VER = 1, DOCS = 'docs', META = 'meta';
  const ITER = 310000, SALT_BYTES = 16, IV_BYTES = 12, CHECK_TEXT = 'io-capital-vault-v1';
  const MIN_PASS = 8, MAX_FAILS = 5, WAIT_MS = 30000;
  const enc = new TextEncoder(), dec = new TextDecoder();
  const vErr = (code, message) => { const e = new Error(message || code); e.code = code; return e; };
  const u8 = (x) => (x instanceof Uint8Array ? x : new Uint8Array(x));

  function createVault(deps) {
    const d = deps || {};
    const idb = d.indexedDB || G.indexedDB, KR = d.IDBKeyRange || G.IDBKeyRange;
    const cr = d.crypto || G.crypto, subtle = cr && cr.subtle;
    const now = d.now || (() => Date.now());
    const iter = d.iterations || ITER;
    let dbp = null, key = null, fails = 0, waitUntil = 0;

    function open() {
      if (!idb) return Promise.reject(vErr('no_idb', 'IndexedDB לא זמין בדפדפן הזה'));
      if (!dbp) dbp = new Promise((res, rej) => {
        const r = idb.open(DB_NAME, DB_VER);
        r.onupgradeneeded = () => { const db = r.result; if (!db.objectStoreNames.contains(DOCS)) db.createObjectStore(DOCS); if (!db.objectStoreNames.contains(META)) db.createObjectStore(META); };
        r.onsuccess = () => res(r.result);
        r.onerror = () => { dbp = null; rej(r.error || vErr('idb_open')); };
        r.onblocked = () => { dbp = null; rej(vErr('idb_blocked', 'האפליקציה פתוחה בלשונית אחרת. סגרו אותה ונסו שוב.')); };
      });
      return dbp;
    }
    // runs fn(stores) inside one transaction; fn issues its requests synchronously and returns them; resolves with fn's return once committed
    async function tx(names, mode, fn) {
      const db = await open();
      return new Promise((res, rej) => {
        const t = db.transaction(names, mode);
        const stores = {}; names.forEach((n) => { stores[n] = t.objectStore(n); });
        let out;
        try { out = fn(stores); } catch (e) { try { t.abort(); } catch (e2) { /* ignore */ } rej(e); return; }
        t.oncomplete = () => res(out);
        t.onerror = () => rej(t.error || vErr('idb_tx'));
        t.onabort = () => rej(t.error || vErr('idb_abort'));
      });
    }
    const val = (r) => (r && 'result' in r ? r.result : r);

    async function deriveKey(pass, salt, it) {
      const base = await subtle.importKey('raw', enc.encode(String(pass)), 'PBKDF2', false, ['deriveKey']);
      return subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: u8(salt), iterations: it }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    }
    async function seal(k, obj, aad) {
      const iv = cr.getRandomValues(new Uint8Array(IV_BYTES));
      const ct = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(aad) }, k, enc.encode(JSON.stringify(obj)));
      return { iv, ct: new Uint8Array(ct) };
    }
    async function open_(k, rec, aad) {
      if (!rec || !rec.iv || !rec.ct) throw vErr('corrupt', 'רשומה פגומה');
      const pt = await subtle.decrypt({ name: 'AES-GCM', iv: u8(rec.iv), additionalData: enc.encode(aad) }, k, u8(rec.ct));
      return JSON.parse(dec.decode(pt));
    }
    const needKey = () => { if (!key) throw vErr('locked', 'הכספת נעולה'); return key; };
    const normPath = (p) => {
      const s = String(p == null ? '' : p).replace(/^\/+|\/+$/g, '');
      if (!s || s.split('/').some((x) => !x || x === '.' || x === '..')) throw vErr('bad_path', 'נתיב לא תקין: ' + s);
      return s;
    };
    const metaGet = (names) => tx([META], 'readonly', (s) => names.map((n) => s[META].get(n))).then((rs) => rs.map(val));

    const api = {
      ITER: iter, MIN_PASS,
      get unlocked() { return !!key; },
      async isSetUp() { const [salt, check] = await metaGet(['salt', 'check']); return !!(salt && check); },
      async info() { const [kdf, created, uid] = await metaGet(['kdf', 'created', 'uid']); return { kdf: kdf || null, created: created || '', uid: uid || '' }; },
      validatePassphrase(p) {
        const s = String(p == null ? '' : p);
        if (s.length < MIN_PASS) return 'הסיסמה צריכה להיות באורך ' + MIN_PASS + ' תווים לפחות.';
        if (/^(.)\1+$/.test(s)) return 'הסיסמה חלשה מדי (אותו תו שוב ושוב).';
        return '';
      },
      async setup(pass) {
        const bad = api.validatePassphrase(pass); if (bad) throw vErr('weak_passphrase', bad);
        if (await api.isSetUp()) throw vErr('exists', 'כבר קיימת כספת במכשיר הזה');
        const salt = cr.getRandomValues(new Uint8Array(SALT_BYTES));
        const k = await deriveKey(pass, salt, iter);
        const check = await seal(k, CHECK_TEXT, 'check');
        const uid = Array.from(cr.getRandomValues(new Uint8Array(12))).map((b) => b.toString(16).padStart(2, '0')).join('');
        const created = new Date(now()).toISOString();
        await tx([META], 'readwrite', (s) => { s[META].put(salt, 'salt'); s[META].put(check, 'check'); s[META].put({ algo: 'PBKDF2-SHA256', iter, cipher: 'AES-GCM-256' }, 'kdf'); s[META].put(created, 'created'); s[META].put(uid, 'uid'); });
        key = k; fails = 0;
        return true;
      },
      waitLeft() { return Math.max(0, waitUntil - now()); },
      async unlock(pass) {
        if (api.waitLeft() > 0) throw vErr('wait', 'יותר מדי ניסיונות. נסו שוב בעוד ' + Math.ceil(api.waitLeft() / 1000) + ' שניות.');
        const [salt, check, kdf] = await metaGet(['salt', 'check', 'kdf']);
        if (!salt || !check) throw vErr('no_vault', 'אין כספת במכשיר הזה');
        const k = await deriveKey(pass, salt, (kdf && kdf.iter) || iter);
        let ok = false;
        try { ok = (await open_(k, check, 'check')) === CHECK_TEXT; } catch (e) { ok = false; }
        if (!ok) {
          fails++;
          if (fails >= MAX_FAILS) { fails = 0; waitUntil = now() + WAIT_MS; }
          throw vErr('bad_passphrase', 'הסיסמה שגויה. שום דבר לא נמחק – נסו שוב.');
        }
        key = k; fails = 0;
        return true;
      },
      lock() { key = null; },
      async uid() { const [u] = await metaGet(['uid']); return u || ''; },
      async get(path) {
        const p = normPath(path), k = needKey();
        const [rec] = await tx([DOCS], 'readonly', (s) => [s[DOCS].get(p)]).then((rs) => rs.map(val));
        return rec === undefined ? undefined : open_(k, rec, p);
      },
      async put(path, data) {
        const p = normPath(path), k = needKey();
        const rec = await seal(k, data === undefined ? null : data, p);
        await tx([DOCS], 'readwrite', (s) => { s[DOCS].put(rec, p); });
        return true;
      },
      async del(path) { const p = normPath(path); needKey(); await tx([DOCS], 'readwrite', (s) => { s[DOCS].delete(p); }); return true; },
      // direct children of a collection path: [{ id, path, data }]
      async list(colPath) {
        const p = normPath(colPath), k = needKey(), pre = p + '/';
        const range = KR.bound(pre, pre + '￿');
        const [keys, vals] = await tx([DOCS], 'readonly', (s) => [s[DOCS].getAllKeys(range), s[DOCS].getAll(range)]).then((rs) => rs.map(val));
        const out = [];
        for (let i = 0; i < keys.length; i++) {
          const kk = String(keys[i]), rest = kk.slice(pre.length);
          if (!rest || rest.indexOf('/') >= 0) continue;
          out.push({ id: rest, path: kk, data: await open_(k, vals[i], kk) });
        }
        return out;
      },
      async count() { const [keys] = await tx([DOCS], 'readonly', (s) => [s[DOCS].getAllKeys()]).then((rs) => rs.map(val)); return keys.length; },
      // re-encrypts every record with a new salt and key, in one transaction
      async changePassphrase(oldPass, newPass) {
        const bad = api.validatePassphrase(newPass); if (bad) throw vErr('weak_passphrase', bad);
        const [salt, check, kdf] = await metaGet(['salt', 'check', 'kdf']);
        const oldKey = await deriveKey(oldPass, salt, (kdf && kdf.iter) || iter);
        try { if ((await open_(oldKey, check, 'check')) !== CHECK_TEXT) throw new Error('x'); } catch (e) { throw vErr('bad_passphrase', 'הסיסמה הנוכחית שגויה.'); }
        const [keys, vals] = await tx([DOCS], 'readonly', (s) => [s[DOCS].getAllKeys(), s[DOCS].getAll()]).then((rs) => rs.map(val));
        const salt2 = cr.getRandomValues(new Uint8Array(SALT_BYTES));
        const k2 = await deriveKey(newPass, salt2, iter);
        const recs = [];
        for (let i = 0; i < keys.length; i++) recs.push([String(keys[i]), await seal(k2, await open_(oldKey, vals[i], String(keys[i])), String(keys[i]))]);
        const check2 = await seal(k2, CHECK_TEXT, 'check');
        await tx([DOCS, META], 'readwrite', (s) => { recs.forEach(([kk, r]) => s[DOCS].put(r, kk)); s[META].put(salt2, 'salt'); s[META].put(check2, 'check'); s[META].put({ algo: 'PBKDF2-SHA256', iter, cipher: 'AES-GCM-256' }, 'kdf'); s[META].delete('x-passkey'); });
        key = k2;
        return recs.length;
      },
      // deletes the whole local database (the only way back without the passphrase)
      async wipe() {
        key = null;
        try { const db = await dbp; if (db && db.close) db.close(); } catch (e) { /* ignore */ }
        dbp = null;
        await new Promise((res, rej) => { const r = idb.deleteDatabase(DB_NAME); r.onsuccess = () => res(); r.onerror = () => rej(r.error || vErr('idb_delete')); r.onblocked = () => res(); });
        return true;
      },
      // plain (not encrypted) metadata under a 'x-' name, for records that are already ciphertext or not secret:
      // the passkey wrap (pwa/passkey.js) and the data-location choice. Never used for data.
      async getMeta(name) { if (!/^x-[a-z0-9-]{1,40}$/.test(String(name))) throw vErr('bad_meta'); return (await metaGet([name]))[0]; },
      async setMeta(name, value) {
        if (!/^x-[a-z0-9-]{1,40}$/.test(String(name))) throw vErr('bad_meta');
        await tx([META], 'readwrite', (s) => { if (value === undefined || value === null) s[META].delete(name); else s[META].put(value, name); });
        return true;
      },
      _raw: async (path) => { const [rec] = await tx([DOCS], 'readonly', (s) => [s[DOCS].get(path)]).then((rs) => rs.map(val)); return rec; },
      _rawMeta: async (name) => (await metaGet([name]))[0]
    };
    return api;
  }

  /* claude.use('db') surface the app calls (src/core.js Storage):
     db.collection(path).get() -> { docs: [{ id, data() }], forEach, size, empty }
     db.doc(path).get() -> { id, exists, data() }, .set(data[, { merge }]), .delete()
     db.collection(path).doc(id) -> same as db.doc(path + '/' + id)
     Extras (not used by the app today): onSnapshot on docs and collections, fed by in-tab change events. */
  function createDb(vault) {
    const subs = new Set();
    const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
    const emit = (path, type) => subs.forEach((s) => { if (s.match(path)) { try { s.cb(path, type); } catch (e) { /* listener error */ } } });
    const snapOf = (id, data) => ({ id, exists: data !== undefined && data !== null, data: () => clone(data) });
    const lastSeg = (p) => String(p).replace(/\/+$/, '').split('/').pop();
    function doc(path) {
      const p = String(path);
      const ref = {
        id: lastSeg(p), path: p,
        async get() { return snapOf(lastSeg(p), await vault.get(p)); },
        async set(data, opts) {
          let v = clone(data);
          if (opts && opts.merge) { const cur = await vault.get(p); if (cur && typeof cur === 'object' && v && typeof v === 'object') v = Object.assign({}, cur, v); }
          await vault.put(p, v); emit(p, 'set');
        },
        async update(data) { return ref.set(data, { merge: true }); },
        async delete() { await vault.del(p); emit(p, 'delete'); },
        onSnapshot(cb) {
          const s = { match: (x) => x === p, cb: () => ref.get().then(cb, () => {}) }; subs.add(s); ref.get().then(cb, () => {});
          return () => subs.delete(s);
        }
      };
      return ref;
    }
    function collection(path) {
      const p = String(path).replace(/\/+$/, '');
      const ref = {
        id: lastSeg(p), path: p,
        async get() {
          const docs = (await vault.list(p)).map((x) => snapOf(x.id, x.data));
          return { docs, size: docs.length, empty: !docs.length, forEach: (fn) => docs.forEach(fn) };
        },
        doc: (id) => doc(p + '/' + id),
        onSnapshot(cb) {
          const s = { match: (x) => x.indexOf(p + '/') === 0 && x.slice(p.length + 1).indexOf('/') < 0, cb: () => ref.get().then(cb, () => {}) };
          subs.add(s); ref.get().then(cb, () => {});
          return () => subs.delete(s);
        }
      };
      return ref;
    }
    return { collection, doc, onChange(cb) { const s = { match: () => true, cb }; subs.add(s); return () => subs.delete(s); } };
  }

  IOP.createVault = createVault;
  IOP.createDb = createDb;
  IOP.VAULT_CONST = { DB_NAME, ITER, SALT_BYTES, IV_BYTES, MIN_PASS };
})(typeof globalThis !== 'undefined' ? globalThis : window);

/* ---- passkey.js ---- */
/* IO Capital PWA · open the vault with Face ID / fingerprint (a passkey on this device), the passphrase stays the fallback.
   How: WebAuthn with the PRF extension. The passkey gives a secret (32 bytes) that exists only inside the device's
   authenticator and comes out only after Face ID / fingerprint. HKDF turns it into an AES-GCM key that encrypts the
   passphrase; only that ciphertext, the credential id and a random salt are kept (vault metadata 'x-passkey').
   Unlocking: Face ID -> PRF secret -> decrypt the passphrase -> the usual vault.unlock(passphrase).
   Changing the passphrase removes the record (vault.changePassphrase), so a passkey never opens an old passphrase.
   No PRF (older iOS / Android / some browsers): detected at setup, the owner gets a clear message, nothing is stored.
   Nothing leaves the phone: no server, the passkey is created for this site only (rp id = this host). */
(function (G) {
  'use strict';
  const IOP = G.IOP = G.IOP || {};
  const enc = new TextEncoder(), dec = new TextDecoder();
  const META = 'x-passkey';
  const NO_PRF = 'המכשיר או הדפדפן הזה לא תומכים בפתיחה עם Face ID / טביעת אצבע לאפליקציה הזו (חסר WebAuthn PRF – למשל iOS מתחת ל־18). ממשיכים עם הסיסמה; אפשר לנסות שוב אחרי עדכון מערכת.';
  const pkErr = (code, message) => { const e = new Error(message); e.code = code; return e; };
  const u8 = (x) => (x instanceof Uint8Array ? x : new Uint8Array(x));

  function createPasskey(deps) {
    const d = deps || {};
    const vault = d.vault;
    const nav = d.navigator || G.navigator;
    const cr = d.crypto || G.crypto, subtle = cr.subtle;
    const host = () => d.rpId || (G.location && G.location.hostname) || 'localhost';
    const PKC = () => d.PublicKeyCredential || G.PublicKeyCredential;
    const creds = () => (nav && nav.credentials) || null;

    async function wrapKey(prfOut, salt) {
      const base = await subtle.importKey('raw', u8(prfOut), 'HKDF', false, ['deriveKey']);
      return subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: u8(salt), info: enc.encode('io-capital-passkey-v1') }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    }
    function prfFrom(cred) {
      const ext = cred && typeof cred.getClientExtensionResults === 'function' ? cred.getClientExtensionResults() : {};
      const r = ext && ext.prf && ext.prf.results && ext.prf.results.first;
      return r ? u8(r) : null;
    }
    const api = {
      NO_PRF,
      // a platform authenticator (Face ID, Touch ID, Android fingerprint) may exist; PRF itself is only known after a try
      async available() {
        const P = PKC();
        if (!P || !creds() || typeof creds().create !== 'function') return false;
        try { return typeof P.isUserVerifyingPlatformAuthenticatorAvailable === 'function' ? !!(await P.isUserVerifyingPlatformAuthenticatorAvailable()) : false; } catch (e) { return false; }
      },
      async enrolled() { const r = await vault.getMeta(META); return !!(r && r.credId && r.ct); },
      // after the owner typed the passphrase (vault unlocked with it): create the passkey and keep the wrapped passphrase
      async enroll(passphrase, label) {
        if (!vault.unlocked) throw pkErr('locked', 'צריך לפתוח עם הסיסמה קודם');
        if (!(await api.available())) throw pkErr('no_platform', 'אין במכשיר הזה Face ID / טביעת אצבע זמינים לדפדפן.');
        const salt = cr.getRandomValues(new Uint8Array(32)), wrapSalt = cr.getRandomValues(new Uint8Array(16));
        let cred;
        try {
          cred = await creds().create({ publicKey: {
            rp: { name: 'IO Capital', id: host() },
            user: { id: cr.getRandomValues(new Uint8Array(16)), name: label || 'IO Capital', displayName: label || 'IO Capital' },
            challenge: cr.getRandomValues(new Uint8Array(32)),
            pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
            authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'preferred', userVerification: 'required' },
            timeout: 60000, attestation: 'none',
            extensions: { prf: { eval: { first: salt } } }
          } });
        } catch (e) { throw pkErr(e && e.name === 'NotAllowedError' ? 'declined' : 'create_failed', e && e.name === 'NotAllowedError' ? 'בוטל' : 'יצירת הכניסה עם Face ID נכשלה'); }
        const ext = cred && typeof cred.getClientExtensionResults === 'function' ? cred.getClientExtensionResults() : {};
        if (!ext || !ext.prf || ext.prf.enabled === false) throw pkErr('no_prf', NO_PRF);
        let out = prfFrom(cred);
        if (!out) { // some authenticators give the PRF output only on a get(): ask once more
          const a = await api._get(u8(cred.rawId), salt).catch(() => null);
          out = prfFrom(a);
        }
        if (!out) throw pkErr('no_prf', NO_PRF);
        const k = await wrapKey(out, wrapSalt);
        const iv = cr.getRandomValues(new Uint8Array(12));
        const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode('passkey') }, k, enc.encode(String(passphrase))));
        await vault.setMeta(META, { v: 1, credId: u8(cred.rawId), salt, wrapSalt, iv, ct, created: new Date().toISOString() });
        return true;
      },
      _get(credId, salt) {
        return creds().get({ publicKey: { challenge: cr.getRandomValues(new Uint8Array(32)), rpId: host(), allowCredentials: [{ type: 'public-key', id: credId }], userVerification: 'required', timeout: 60000,
          extensions: { prf: { eval: { first: salt } } } } });
      },
      // Face ID -> the passphrase -> vault.unlock
      async unlock() {
        const r = await vault.getMeta(META);
        if (!r || !r.credId) throw pkErr('not_enrolled', 'לא הוגדרה כניסה עם Face ID במכשיר הזה');
        let a;
        try { a = await api._get(u8(r.credId), u8(r.salt)); } catch (e) { throw pkErr(e && e.name === 'NotAllowedError' ? 'declined' : 'get_failed', e && e.name === 'NotAllowedError' ? 'בוטל. אפשר לפתוח עם הסיסמה.' : 'Face ID לא הצליח. אפשר לפתוח עם הסיסמה.'); }
        const out = prfFrom(a);
        if (!out) throw pkErr('no_prf', NO_PRF);
        let pass;
        try { pass = dec.decode(await subtle.decrypt({ name: 'AES-GCM', iv: u8(r.iv), additionalData: enc.encode('passkey') }, await wrapKey(out, u8(r.wrapSalt)), u8(r.ct))); }
        catch (e) { throw pkErr('mismatch', 'הכניסה עם Face ID לא תואמת לכספת הזו. פתחו עם הסיסמה והגדירו אותה מחדש.'); }
        await vault.unlock(pass);
        return true;
      },
      async remove() { await vault.setMeta(META, null); return true; }
    };
    return api;
  }
  IOP.createPasskey = createPasskey;
})(typeof window !== 'undefined' ? window : globalThis);

/* ---- supabase.js ---- */
/* IO Capital PWA · data location "Supabase": the same db surface as vault.js createDb (what the app's Storage calls),
   over Supabase's REST API (PostgREST) with plain fetch – no client library.
   - Sign-in: e-mail + password (password grant; no SMTP needed), or an e-mail code (Supabase Auth OTP: /auth/v1/otp, /auth/v1/verify) when a custom SMTP template carries {{ .Token }}. Only an existing user can get a code
     (create_user: false); the owner's account is made by the owner in the Supabase dashboard (docs/SETUP-he.md).
   - The access token lives in memory only. The refresh token is kept encrypted in the local vault (pwa/supabase), so the
     passphrase / Face ID still opens the app, and a stolen phone without them opens nothing.
   - Keys: the project URL and the anon / publishable key only. A service_role or sb_secret_ key is refused.
   - Paths data/users/<uid>/lists/<list>/<id> -> table rows (backend/supabase/functions/_shared/lists.js, bundled as
     IOP.Shared.lists); data/users/<uid>/settings -> the settings table. Row Level Security keeps every row the owner's.
   - Delete = soft delete (deleted_at). Reads skip deleted rows.
   - Offline: every list read is cached encrypted in the vault (pwa/sbcache/<list>); with no network the cache is read,
     and writes wait in an encrypted outbox (pwa/sb-outbox) that is sent on the next successful request (last write wins).
   - Changes made on another device: collections with onSnapshot are polled every 60 seconds while the app is visible. */
(function (G) {
  'use strict';
  const IOP = G.IOP = G.IOP || {};
  const str = (v) => (v == null ? '' : String(v)).trim();
  const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
  const sbErr = (code, message, status) => { const e = new Error(message); e.code = code; if (status) e.status = status; return e; };
  const PAGE = 1000, BATCH = 200, POLL_MS = 60000;
  const EMAIL_RE = /^[^\s@<>"',;]{1,64}@[^\s@<>"',;]{1,190}\.[a-zA-Z]{2,24}$/;

  function b64uJson(seg) {
    try { const s = seg.replace(/-/g, '+').replace(/_/g, '/'); return JSON.parse(decodeURIComponent(escape(G.atob ? G.atob(s + '==='.slice((s.length + 3) % 4)) : Buffer.from(s, 'base64').toString('binary')))); } catch (e) { return null; }
  }
  // pure: '' when the URL and key may be used from a phone, else the reason (Hebrew)
  function checkConfig(url, key) {
    const u = str(url), k = str(key);
    let p;
    try { p = new URL(u); } catch (e) { return 'כתובת הפרויקט לא תקינה. מעתיקים אותה מ־Project Settings → API (נראית כמו https://abcd.supabase.co).'; }
    if (p.protocol !== 'https:' || p.username || p.password || p.search || p.hash || (p.pathname && p.pathname !== '/')) return 'כתובת הפרויקט צריכה להיות https://<project>.supabase.co בלי נתיב.';
    if (!k) return 'חסר המפתח הציבורי (anon / publishable).';
    if (/^sb_secret_/.test(k)) return 'זה מפתח סודי (sb_secret_). באפליקציה שמים רק את המפתח הציבורי – publishable / anon. את הסודי לא מעתיקים לטלפון.';
    if (/^sb_publishable_[A-Za-z0-9_-]{10,}$/.test(k)) return '';
    const parts = k.split('.');
    if (parts.length !== 3) return 'המפתח לא נראה כמו מפתח Supabase.';
    const claims = b64uJson(parts[1]);
    if (!claims) return 'המפתח לא נראה כמו מפתח Supabase.';
    if (claims.role === 'service_role') return 'זה מפתח service_role – מפתח עם גישה מלאה. באפליקציה שמים רק את המפתח הציבורי (anon). את service_role לא מעתיקים לטלפון או לקוד.';
    if (claims.role !== 'anon') return 'המפתח צריך להיות המפתח הציבורי (anon).';
    return '';
  }
  const origin = (url) => new URL(str(url)).origin;

  function createSupabase(deps) {
    const d = deps || {};
    const base = origin(d.url), key = str(d.anonKey);
    const bad = checkConfig(base, key); if (bad) throw sbErr('config', bad);
    const fetchFn = d.fetch || ((u, o) => G.fetch(u, o));
    const vault = d.vault;
    const now = d.now || (() => Date.now());
    const L = () => (IOP.Shared && IOP.Shared.lists) || d.lists;
    const SESSION_PATH = 'pwa/supabase', OUTBOX_PATH = 'pwa/sb-outbox', CACHE = 'pwa/sbcache/';
    let session = null; // { access_token, expires_at, user: { id, email } }
    let online = true, lastError = '';
    const listeners = new Set();
    const setOnline = (v, msg) => { if (online !== v) { online = v; listeners.forEach((f) => { try { f({ online: v }); } catch (e) { /* ignore */ } }); } lastError = msg || ''; };

    async function raw(method, path, body, headers) {
      const h = Object.assign({ apikey: key }, headers || {});
      if (body !== undefined && !h['Content-Type']) h['Content-Type'] = 'application/json';
      let r;
      try { r = await fetchFn(base + path, { method, headers: h, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body), credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' }); }
      catch (e) { setOnline(false, 'אין חיבור ל־Supabase'); throw sbErr('offline', 'אין חיבור ל־Supabase כרגע'); }
      setOnline(true);
      return r;
    }
    const readBody = async (r) => { const t = await r.text(); try { return t ? JSON.parse(t) : null; } catch (e) { return t; } };
    const errMsg = (j, status) => str(j && (j.msg || j.message || j.error_description || j.error)) || ('שגיאה ' + status);

    /* ---------- auth ---------- */
    async function keepSession(s) {
      session = { access_token: s.access_token, expires_at: now() + (+s.expires_in || 3600) * 1000, user: { id: s.user && s.user.id, email: s.user && s.user.email } };
      if (vault && vault.unlocked && s.refresh_token) await vault.put(SESSION_PATH, { refresh_token: s.refresh_token, user: session.user, url: base, savedAt: new Date(now()).toISOString() });
      return session.user;
    }
    const auth = {
      get user() { return session ? clone(session.user) : null; },
      signedIn: () => !!session,
      async sendCode(email) {
        const e = str(email).toLowerCase();
        if (!EMAIL_RE.test(e)) throw sbErr('bad_email', 'כתובת המייל לא תקינה');
        const r = await raw('POST', '/auth/v1/otp', { email: e, create_user: false });
        if (!r.ok) { const j = await readBody(r); throw sbErr('otp', /signups? not allowed|not found|user/i.test(errMsg(j, r.status)) ? 'אין משתמש עם המייל הזה בפרויקט. יוצרים אותו ב־Authentication → Users (docs/SETUP-he.md).' : r.status === 429 ? 'נשלחו יותר מדי קודים. מחכים דקה ומנסים שוב.' : 'שליחת הקוד נכשלה: ' + errMsg(j, r.status), r.status); }
        return true;
      },
      async verify(email, code) {
        const c = str(code).replace(/\s+/g, '');
        if (!/^\d{6,10}$/.test(c)) throw sbErr('bad_code', 'הקוד מהמייל הוא ספרות בלבד');
        const r = await raw('POST', '/auth/v1/verify', { type: 'email', email: str(email).toLowerCase(), token: c });
        const j = await readBody(r);
        if (!r.ok || !j || !j.access_token) throw sbErr('verify', 'הקוד שגוי או שפג תוקפו. מבקשים קוד חדש.', r.status);
        return keepSession(j);
      },
      // owner sign-in without e-mail: Supabase password grant (works with the default e-mail setup, no SMTP needed)
      async signInPassword(email, password) {
        const e = str(email).toLowerCase(), pw = typeof password === 'string' ? password : '';
        if (!EMAIL_RE.test(e)) throw sbErr('bad_email', 'כתובת המייל לא תקינה');
        if (!pw) throw sbErr('bad_password', 'הקלידו את הסיסמה של חשבון הבעלים ב־Supabase');
        const r = await raw('POST', '/auth/v1/token?grant_type=password', { email: e, password: pw });
        const j = await readBody(r);
        if (!r.ok || !j || !j.access_token) throw sbErr('password', r.status === 429 ? 'יותר מדי ניסיונות. מחכים כמה דקות ומנסים שוב.' : r.status === 400 || r.status === 401 ? 'המייל או הסיסמה שגויים (או שהמשתמש לא אושר ב־Supabase).' : 'הכניסה נכשלה: ' + errMsg(j, r.status), r.status);
        return keepSession(j);
      },
      // after the vault opens: the saved refresh token -> a new session (one use: Supabase rotates it)
      async restore() {
        const s = vault && vault.unlocked ? await vault.get(SESSION_PATH) : null;
        if (!s || !s.refresh_token || s.url !== base) return null;
        const r = await raw('POST', '/auth/v1/token?grant_type=refresh_token', { refresh_token: s.refresh_token });
        const j = await readBody(r);
        if (!r.ok || !j || !j.access_token) { if (r.status === 400 || r.status === 401) await vault.del(SESSION_PATH); return null; }
        return keepSession(j);
      },
      async signOut() {
        if (session) { try { await raw('POST', '/auth/v1/logout', undefined, { Authorization: 'Bearer ' + session.access_token }); } catch (e) { /* offline: the local copy goes anyway */ } }
        session = null;
        if (vault && vault.unlocked) await vault.del(SESSION_PATH);
      },
      // the signed-in account must be in app_owners (RLS shows a user only their own row)
      async isOwner() { const rows = await request('GET', '/rest/v1/app_owners?select=user_id'); return Array.isArray(rows) && rows.some((x) => x.user_id === (session && session.user.id)); },
      forget() { session = null; }
    };
    async function token() {
      if (!session) { const u = await auth.restore().catch((e) => { if (e && e.code === 'offline') throw e; return null; }); if (!u) throw sbErr('signed_out', 'צריך להתחבר ל־Supabase'); }
      if (now() > session.expires_at - 60000) { const u = await auth.restore(); if (!u) { session = null; throw sbErr('signed_out', 'החיבור ל־Supabase פג. מתחברים שוב עם קוד במייל.'); } }
      return session.access_token;
    }
    async function request(method, path, body, headers) {
      let t = await token();
      let r = await raw(method, path, body, Object.assign({ Authorization: 'Bearer ' + t }, headers || {}));
      if (r.status === 401) { session.expires_at = 0; t = await token(); r = await raw(method, path, body, Object.assign({ Authorization: 'Bearer ' + t }, headers || {})); }
      const j = await readBody(r);
      if (!r.ok) {
        if (r.status === 401) { session = null; if (d.onAuthLost) d.onAuthLost(); throw sbErr('signed_out', 'החיבור ל־Supabase פג. מתחברים שוב עם קוד במייל.', 401); }
        throw sbErr(r.status === 403 ? 'forbidden' : 'rest', r.status === 403 ? 'אין הרשאה (החשבון לא מוגדר כבעלים?)' : 'Supabase: ' + errMsg(j, r.status), r.status);
      }
      return j;
    }

    /* ---------- rows ---------- */
    function where(path) {
      const pp = L().parseDocPath(path);
      if (!pp) throw sbErr('bad_path', 'נתיב לא נתמך: ' + path);
      return pp;
    }
    const enc = encodeURIComponent;
    const listFilter = (pp) => (pp.generic ? '&list=eq.' + enc(pp.list) : '');
    async function selectList(pp) {
      const out = [];
      for (let off = 0; ; off += PAGE) {
        const rows = await request('GET', '/rest/v1/' + pp.table + '?select=id,data&deleted_at=is.null' + listFilter(pp) + '&order=id.asc&limit=' + PAGE + '&offset=' + off);
        (rows || []).forEach((r) => out.push({ id: r.id, data: r.data }));
        if (!rows || rows.length < PAGE) break;
      }
      return out;
    }
    async function upsertRows(pp, recs) {
      const uid = session && session.user.id;
      for (let i = 0; i < recs.length; i += BATCH) {
        const rows = recs.slice(i, i + BATCH).map((r) => Object.assign({ owner: uid, id: String(r.id), data: r.data, deleted_at: null }, pp.generic ? { list: pp.list } : {}));
        await request('POST', '/rest/v1/' + pp.table + '?on_conflict=' + (pp.generic ? 'owner,list,id' : 'owner,id'), rows, { Prefer: 'resolution=merge-duplicates,return=minimal' });
      }
    }
    async function softDelete(pp) {
      await request('PATCH', '/rest/v1/' + pp.table + '?id=eq.' + enc(pp.id) + listFilter(pp), { deleted_at: new Date(now()).toISOString() }, { Prefer: 'return=minimal' });
    }
    async function getSettings() { const rows = await request('GET', '/rest/v1/settings?select=data&limit=1'); return rows && rows[0] ? rows[0].data : undefined; }
    async function putSettings(data) { await request('POST', '/rest/v1/settings?on_conflict=owner', [{ owner: session.user.id, data }], { Prefer: 'resolution=merge-duplicates,return=minimal' }); }

    /* ---------- offline cache and outbox (encrypted in the vault) ---------- */
    const cacheKey = (pp) => CACHE + (pp.kind === 'settings' ? '_settings' : pp.list);
    async function cacheGet(pp) { try { return vault && vault.unlocked ? await vault.get(cacheKey(pp)) : undefined; } catch (e) { return undefined; } }
    async function cachePut(pp, v) { try { if (vault && vault.unlocked) await vault.put(cacheKey(pp), v); } catch (e) { /* cache is optional */ } }
    async function cacheApply(pp, op, data) {
      if (pp.kind === 'settings') { await cachePut(pp, data); return; }
      const cur = (await cacheGet(Object.assign({}, pp, { kind: 'collection' }))) || [];
      const rest = cur.filter((x) => x.id !== pp.id);
      if (op === 'set') rest.push({ id: pp.id, data });
      await cachePut(pp, rest);
    }
    let flushing = null;
    async function outbox() { return (vault && vault.unlocked && (await vault.get(OUTBOX_PATH))) || []; }
    async function queue(item) { const q = await outbox(); q.push(item); await vault.put(OUTBOX_PATH, q); }
    async function apply(item) {
      const pp = where(item.path);
      if (pp.kind === 'settings') return putSettings(item.data);
      if (item.op === 'set') return upsertRows(pp, [{ id: pp.id, data: item.data }]);
      return softDelete(pp);
    }
    async function flush() {
      if (flushing) return flushing;
      flushing = (async () => {
        let q = await outbox();
        while (q.length) {
          try { await apply(q[0]); } catch (e) { if (e.code === 'offline' || e.code === 'signed_out') return q.length; q[0].failed = (q[0].failed || 0) + 1; if (q[0].failed < 3) return q.length; lastError = 'שינוי אחד לא נשמר ב־Supabase: ' + e.message; }
          q = q.slice(1); await vault.put(OUTBOX_PATH, q);
        }
        return 0;
      })();
      try { return await flushing; } finally { flushing = null; }
    }
    async function write(path, op, data) {
      const pp = where(path);
      try { await flush(); await apply({ path, op, data }); await cacheApply(pp, op, data); }
      catch (e) { if (e.code !== 'offline') throw e; await queue({ path, op, data, at: new Date(now()).toISOString() }); await cacheApply(pp, op, data); }
    }

    /* ---------- the db surface (same as vault.js createDb) ---------- */
    const subs = new Set();
    const emit = (path, type) => subs.forEach((s) => { if (s.match(path)) { try { s.cb(path, type); } catch (e) { /* listener error */ } } });
    const snapOf = (id, data) => ({ id, exists: data !== undefined && data !== null, data: () => clone(data) });
    const lastSeg = (p) => String(p).replace(/\/+$/, '').split('/').pop();
    async function readCollection(p) {
      const pp = where(p);
      try { await flush(); const rows = await selectList(pp); await cachePut(pp, rows); return rows; }
      catch (e) { if (e.code !== 'offline') throw e; return (await cacheGet(pp)) || []; }
    }
    async function readDoc(p) {
      const pp = where(p);
      if (pp.kind === 'settings') {
        try { await flush(); const s = await getSettings(); await cachePut(pp, s); return s; }
        catch (e) { if (e.code !== 'offline') throw e; return cacheGet(pp); }
      }
      const rows = await readCollection(p.replace(/\/[^/]+$/, ''));
      const hit = rows.find((x) => x.id === pp.id);
      return hit ? hit.data : undefined;
    }
    function doc(path) {
      const p = String(path);
      const ref = {
        id: lastSeg(p), path: p,
        async get() { return snapOf(lastSeg(p), await readDoc(p)); },
        async set(data, opts) {
          let v = clone(data);
          if (opts && opts.merge) { const cur = await readDoc(p); if (cur && typeof cur === 'object' && v && typeof v === 'object') v = Object.assign({}, cur, v); }
          await write(p, 'set', v); emit(p, 'set');
        },
        async update(data) { return ref.set(data, { merge: true }); },
        async delete() { await write(p, 'delete'); emit(p, 'delete'); },
        onSnapshot(cb) { const s = { match: (x) => x === p, cb: () => ref.get().then(cb, () => {}) }; subs.add(s); ref.get().then(cb, () => {}); return () => subs.delete(s); }
      };
      return ref;
    }
    const pollers = new Map(); // collection path -> { last, cbs }
    let pollT = null;
    function startPoll() {
      if (pollT) return;
      pollT = setInterval(async () => {
        if (G.document && G.document.visibilityState === 'hidden') return;
        for (const [p, w] of pollers) {
          try { const rows = await readCollection(p); const sig = JSON.stringify(rows); if (sig !== w.last) { w.last = sig; const snap = toSnap(rows); w.cbs.forEach((cb) => { try { cb(snap); } catch (e) { /* ignore */ } }); } } catch (e) { /* next round */ }
        }
      }, d.pollMs || POLL_MS);
    }
    const toSnap = (rows) => { const docs = rows.map((x) => snapOf(x.id, x.data)); return { docs, size: docs.length, empty: !docs.length, forEach: (fn) => docs.forEach(fn) }; };
    function collection(path) {
      const p = String(path).replace(/\/+$/, '');
      const ref = {
        id: lastSeg(p), path: p,
        async get() { return toSnap(await readCollection(p)); },
        doc: (id) => doc(p + '/' + id),
        onSnapshot(cb) {
          const w = pollers.get(p) || { last: '', cbs: new Set() }; pollers.set(p, w); w.cbs.add(cb);
          const s = { match: (x) => x.indexOf(p + '/') === 0 && x.slice(p.length + 1).indexOf('/') < 0, cb: () => ref.get().then(cb, () => {}) };
          subs.add(s); ref.get().then((sn) => { w.last = JSON.stringify(sn.docs.map((x) => ({ id: x.id, data: x.data() }))); cb(sn); }, () => {});
          startPoll();
          return () => { subs.delete(s); w.cbs.delete(cb); if (!w.cbs.size) pollers.delete(p); };
        }
      };
      return ref;
    }
    const db = { collection, doc, onChange(cb) { const s = { match: () => true, cb }; subs.add(s); return () => subs.delete(s); }, flush, mode: 'supabase' };

    /* ---------- move the local data in, with a report before and after ---------- */
    // localLists: { list: [records] } (read from the local vault by the caller); -> the report of the remote state now
    async function remoteLists(names) {
      const out = {};
      for (const l of names) { const pp = L().tableFor(l); if (!pp) continue; out[l] = (await selectList(Object.assign({ list: l }, pp))).map((x) => x.data); }
      return out;
    }
    async function compare(localLists, M) {
      const names = Object.keys(localLists);
      const remote = await remoteLists(names);
      return M.compareLists(localLists, remote);
    }
    async function importLists(localLists, settings, M, onProgress) {
      const names = Object.keys(localLists).filter((l) => L().tableFor(l));
      let done = 0;
      for (const l of names) {
        const pp = Object.assign({ list: l }, L().tableFor(l));
        const recs = localLists[l].filter((r) => r && L().RECORD_ID_RE.test(String(r.id))).map((r) => ({ id: String(r.id), data: r }));
        await upsertRows(pp, recs);
        done++; if (onProgress) onProgress(done, names.length, l);
      }
      if (settings) await putSettings(M.stripSecretSettings(settings));
      return compare(localLists, M);
    }

    /* ---------- push and the client portal (owner side) ---------- */
    async function savePushSubscription(sub, label) {
      const j = sub && typeof sub.toJSON === 'function' ? sub.toJSON() : sub;
      if (!j || !j.endpoint || !j.keys) throw sbErr('push', 'מנוי ההתראות לא תקין');
      await request('POST', '/rest/v1/push_subscriptions?on_conflict=endpoint', [{ owner: session.user.id, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, label: str(label).slice(0, 60) }], { Prefer: 'resolution=merge-duplicates,return=minimal' });
    }
    async function removePushSubscription(endpoint) { await request('DELETE', '/rest/v1/push_subscriptions?endpoint=eq.' + enc(endpoint)); }
    const portal = {
      list: () => request('GET', '/rest/v1/portal_links?select=client_id,email,portal_enabled,user_id,updated_at&order=client_id.asc'),
      async set(clientId, email, enabled) {
        const e = str(email).toLowerCase();
        if (!EMAIL_RE.test(e)) throw sbErr('bad_email', 'כתובת המייל של הלקוח לא תקינה');
        await request('POST', '/rest/v1/portal_links?on_conflict=owner,client_id', [{ owner: session.user.id, client_id: String(clientId), email: e, portal_enabled: !!enabled }], { Prefer: 'resolution=merge-duplicates,return=minimal' });
      },
      remove: (clientId) => request('DELETE', '/rest/v1/portal_links?client_id=eq.' + enc(clientId))
    };
    const fnUrl = (name) => base + '/functions/v1/' + name;
    async function callFunction(name, body) {
      const t = await token();
      const r = await raw('POST', '/functions/v1/' + name, body || {}, { Authorization: 'Bearer ' + t });
      const j = await readBody(r);
      if (!r.ok || (j && j.ok === false)) throw sbErr('fn', (j && j.error) || ('שגיאה ' + r.status), r.status);
      return j;
    }

    // the routines' recent writes through the ingest function (owner only; names, kinds and counts, never a token)
    const recentRuns = (n) => request('POST', '/rest/v1/rpc/ingest_recent_runs', { p_limit: Math.max(1, Math.min(100, +n || 30)) });
    return { url: base, auth, db, request, flush, outbox, compare, importLists, remoteLists, savePushSubscription, removePushSubscription, portal, fnUrl, callFunction, recentRuns,
      get online() { return online; }, get lastError() { return lastError; }, onStatus(f) { listeners.add(f); return () => listeners.delete(f); } };
  }
  /* ---------- WhatsApp Business through the backend (IOP.whatsapp, used by the app's "שלח עכשיו") ----------
     The app builds Meta's message body and shows it in its confirm dialog; the owner's trusted press of "שלח עכשיו"
     arms the send gate (kind "wa"). Only then: an approved whatsapp doc (approvedAt now, approvedBy = the signed-in
     owner) is written and the wa-send function is called with its id. The function checks the approval again, the
     24-hour window, opt-out and the template, sends once, and keeps Meta's id on the doc. The app then saves its own
     record of the message (providerId = Meta's id), so the approval doc is soft-deleted (it stays in the audit log). */
  function waDocFromPayload(p) {
    if (!p || p.messaging_product !== 'whatsapp' || !/^\d{8,15}$/.test(str(p.to))) return null;
    const base = { direction: 'out', to: '+' + str(p.to), source: 'cloud' };
    if (p.type === 'text' && p.text && str(p.text.body)) return Object.assign(base, { text: str(p.text.body) });
    if (p.type === 'template' && p.template && str(p.template.name)) {
      const comp = (p.template.components || []).find((c) => c && c.type === 'body');
      const params = comp && Array.isArray(comp.parameters) ? comp.parameters.map((x) => str(x && x.text)) : [];
      return Object.assign(base, { template: { name: str(p.template.name), params } });
    }
    return null;
  }
  function createWaBridge(deps) {
    const d = deps || {};
    const now = d.now || (() => Date.now());
    const sbNow = () => (typeof d.sb === 'function' ? d.sb() : d.sb);
    const rnd = () => { const b = (G.crypto || d.crypto).getRandomValues(new Uint8Array(8)); return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join(''); };
    return {
      ready() { const s = sbNow(); return !!(s && s.auth.signedIn()); },
      async send(payload) {
        const s = sbNow();
        if (!s || !s.auth.signedIn()) throw sbErr('signed_out', 'וואטסאפ עסקי עובד רק במצב Supabase, אחרי כניסה');
        if (!d.gate || !d.gate.consume('wa')) throw sbErr('not_confirmed', 'השליחה לא אושרה בחלון האישור');
        const doc = waDocFromPayload(payload);
        if (!doc) throw sbErr('bad_payload', 'הודעה לא תקינה');
        const u = s.auth.user, at = new Date(now()).toISOString(), id = 'wa-ok-' + rnd();
        const path = 'data/users/' + u.id + '/lists/whatsapp/' + id;
        await s.db.doc(path).set(Object.assign({ id, date: at, status: 'approved', approvedAt: at, approvedBy: u.id }, doc));
        let r;
        try { r = await s.callFunction('wa-send', { id }); }
        catch (e) { try { await s.db.doc(path).delete(); } catch (e2) { /* stays as failed */ } throw e; }
        try { await s.db.doc(path).delete(); } catch (e) { /* the app keeps its own record either way */ }
        return { id: r.wamid, mode: r.mode };
      }
    };
  }
  IOP.createWaBridge = createWaBridge;
  IOP.createSupabase = createSupabase;
  IOP.SupabaseLib = { checkConfig, EMAIL_RE };
})(typeof window !== 'undefined' ? window : globalThis);

/* ---- google.js ---- */
/* IO Capital PWA · Google: the app's Gmail / Google Calendar connector calls mapped to Google's REST APIs.
   Inputs and outputs keep the shapes the app reads from the claude.ai connectors (see src/calc_v2.js normThread,
   parseLabels, replyTarget, parseCalendars, parseEventsPayload and src/v5.js makeCompose / makeInvite).
   Nothing here sends on its own: send_message and create_event with attendees run only when the app's own confirm
   button ("שלח עכשיו" / "שלח זימון") was pressed by the owner a moment before (SendGate). */
(function (G) {
  'use strict';
  const IOP = G.IOP = G.IOP || {};
  const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me';
  const CAL = 'https://www.googleapis.com/calendar/v3';
  const TZ = 'Asia/Jerusalem';
  const SCOPES = ['https://www.googleapis.com/auth/gmail.readonly', 'https://www.googleapis.com/auth/gmail.compose', 'https://www.googleapis.com/auth/gmail.send',
    'https://www.googleapis.com/auth/gmail.labels', 'https://www.googleapis.com/auth/calendar.events', 'https://www.googleapis.com/auth/calendar.readonly'];
  const gErr = (code, message, extra) => Object.assign({ code, message: String(message || '') }, extra || {});

  /* ---------- bytes, base64, base64url ---------- */
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const utf8 = (s) => new TextEncoder().encode(String(s));
  function b64(bytes) {
    const b = bytes instanceof Uint8Array ? bytes : utf8(bytes);
    let out = '', i = 0;
    for (; i + 2 < b.length; i += 3) { const n = (b[i] << 16) | (b[i + 1] << 8) | b[i + 2]; out += B64[n >> 18] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63] + B64[n & 63]; }
    if (i < b.length) { const n = (b[i] << 16) | ((i + 1 < b.length ? b[i + 1] : 0) << 8); out += B64[n >> 18] + B64[(n >> 12) & 63] + (i + 1 < b.length ? B64[(n >> 6) & 63] : '=') + '='; }
    return out;
  }
  function unb64(s) {
    const str = String(s || '').replace(/-/g, '+').replace(/_/g, '/').replace(/[^A-Za-z0-9+/]/g, '');
    const out = new Uint8Array(Math.floor(str.length * 3 / 4));
    let o = 0, buf = 0, bits = 0;
    for (let i = 0; i < str.length; i++) { buf = (buf << 6) | B64.indexOf(str[i]); bits += 6; if (bits >= 8) { bits -= 8; out[o++] = (buf >> bits) & 255; } }
    return out.slice(0, o);
  }
  const b64url = (bytes) => b64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const wrap76 = (s) => String(s).replace(/(.{76})/g, '$1\r\n').replace(/\r\n$/, '');
  function decodeText(bytes, charset) {
    const cs = String(charset || 'utf-8').toLowerCase().replace(/^"|"$/g, '');
    try { return new TextDecoder(cs).decode(bytes); } catch (e) { return new TextDecoder('utf-8').decode(bytes); }
  }

  /* ---------- MIME (RFC 2822 / 2045 / 2047 / 2231) ---------- */
  const noCrlf = (s, what) => { const v = String(s == null ? '' : s); if (/[\r\n]/.test(v)) throw gErr('tool_error', 'שורה חדשה לא מותרת ב' + what); return v; };
  // =?UTF-8?B?...?= words of at most 75 characters, never splitting a character
  function encodeHeader(s) {
    const v = String(s == null ? '' : s);
    if (/^[\x20-\x7e]*$/.test(v)) return v;
    const words = []; let cur = '';
    for (const ch of v) { if (utf8(cur + ch).length > 45) { words.push(cur); cur = ch; } else cur += ch; }
    if (cur) words.push(cur);
    return words.map((w) => '=?UTF-8?B?' + b64(utf8(w)) + '?=').join('\r\n ');
  }
  function decodeHeader(s) {
    return String(s || '').replace(/\r\n\s/g, ' ').replace(/=\?([^?]+)\?([BbQq])\?([^?]*)\?=(\s+(?==\?))?/g, (m, cs, kind, data) => {
      if (kind.toUpperCase() === 'B') return decodeText(unb64(data), cs);
      const bytes = []; const t = data.replace(/_/g, ' ');
      for (let i = 0; i < t.length; i++) { if (t[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(t.slice(i + 1, i + 3))) { bytes.push(parseInt(t.slice(i + 1, i + 3), 16)); i += 2; } else bytes.push(t.charCodeAt(i) & 255); }
      return decodeText(new Uint8Array(bytes), cs);
    });
  }
  const EMAIL_RE = /^[^\s@<>"',;:()[\]\\]+@[^\s@<>"',;:()[\]\\]+\.[^\s@<>"',;:()[\]\\]+$/;
  const addrList = (arr, what) => (Array.isArray(arr) ? arr : arr ? [arr] : []).map((x) => noCrlf(String(x).trim(), what)).filter(Boolean).map((x) => { if (!EMAIL_RE.test(x)) throw gErr('tool_error', 'כתובת לא תקינה: ' + x); return x; });
  const safeName = (s) => noCrlf(String(s || 'file'), 'שם הקובץ').replace(/["\\]/g, '_').slice(0, 120) || 'file';
  const fileParam = (name) => (/^[\x20-\x7e]*$/.test(name) ? 'filename="' + name + '"' : "filename*=UTF-8''" + encodeURIComponent(name).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase()));
  const htmlToText = (h) => String(h || '').replace(/<(br|\/p|\/div|\/li|\/h\d)[^>]*>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\n{3,}/g, '\n\n').trim();
  function textPart(type, text) { return 'Content-Type: ' + type + '; charset="UTF-8"\r\nContent-Transfer-Encoding: base64\r\n\r\n' + wrap76(b64(utf8(text))) + '\r\n'; }
  function multipart(sub, parts, boundary) { return 'Content-Type: multipart/' + sub + '; boundary="' + boundary + '"\r\n\r\n' + parts.map((p) => '--' + boundary + '\r\n' + p).join('') + '--' + boundary + '--\r\n'; }
  // { to[], cc[], subject, body | htmlBody, attachments[{ content(base64), filename, mimeType, inline }], inReplyTo, references } -> RFC 2822 text
  function buildMime(m, boundaryFn) {
    const o = m || {};
    let bn = 0; const nb = boundaryFn || (() => '=_io_' + Date.now().toString(36) + '_' + (bn++) + '_' + Math.random().toString(36).slice(2, 10));
    const to = addrList(o.to, 'הנמען'), cc = addrList(o.cc, 'העותק');
    const subject = noCrlf(o.subject, 'הנושא');
    const atts = (Array.isArray(o.attachments) ? o.attachments : []).map((a, i) => ({
      content: String(a && a.content || '').replace(/^data:[^,]*,/, '').replace(/[^A-Za-z0-9+/=]/g, ''), filename: safeName(a && a.filename || 'att' + i),
      mimeType: noCrlf(a && a.mimeType || 'application/octet-stream', 'סוג הקובץ').replace(/[^\w.+/-]/g, '') || 'application/octet-stream', inline: !!(a && a.inline), cid: 'att' + i
    }));
    const html = o.htmlBody != null && String(o.htmlBody) !== '' ? String(o.htmlBody) : '';
    const text = o.body != null && String(o.body) !== '' ? String(o.body) : (html ? htmlToText(html) : '');
    let core = html ? multipart('alternative', [textPart('text/plain', text), textPart('text/html', html)], nb()) : textPart('text/plain', text);
    const attPart = (a, inline) => 'Content-Type: ' + a.mimeType + '; name="' + a.filename.replace(/[^\x20-\x7e]/g, '_') + '"\r\nContent-Transfer-Encoding: base64\r\n' +
      (inline ? 'Content-ID: <' + a.cid + '>\r\nContent-Disposition: inline; ' : 'Content-Disposition: attachment; ') + fileParam(a.filename) + '\r\n\r\n' + wrap76(a.content) + '\r\n';
    const inl = atts.filter((a) => a.inline), att = atts.filter((a) => !a.inline);
    if (inl.length) core = multipart('related', [core].concat(inl.map((a) => attPart(a, true))), nb());
    if (att.length) core = multipart('mixed', [core].concat(att.map((a) => attPart(a, false))), nb());
    const h = ['MIME-Version: 1.0'];
    if (to.length) h.push('To: ' + to.join(', '));
    if (cc.length) h.push('Cc: ' + cc.join(', '));
    h.push('Subject: ' + encodeHeader(subject));
    if (o.inReplyTo) h.push('In-Reply-To: ' + noCrlf(o.inReplyTo, 'הכותרת'));
    if (o.references) h.push('References: ' + noCrlf(o.references, 'הכותרת'));
    return h.join('\r\n') + '\r\n' + core;
  }
  const rawOf = (mime) => b64url(utf8(mime));

  /* ---------- Gmail API JSON -> the app's thread / message shape ---------- */
  const headerOf = (msg, name) => { const hs = (msg && msg.payload && Array.isArray(msg.payload.headers)) ? msg.payload.headers : []; const h = hs.find((x) => x && String(x.name).toLowerCase() === name); return h ? String(h.value || '') : ''; };
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  const unEntity = (s) => String(s || '').replace(/&(#x?[0-9a-fA-F]+|\w+);/g, (m, k) => (k[0] === '#' ? String.fromCodePoint(k[1] === 'x' || k[1] === 'X' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10)) : ENT[k] != null ? ENT[k] : m));
  const emailsIn = (s) => (String(s || '').match(/[^\s<>"',;:()]+@[^\s<>"',;:()]+\.[^\s<>"',;:()]+/g) || []).map((x) => x.toLowerCase());
  function partCharset(p) { const ct = (p && Array.isArray(p.headers) ? p.headers : []).find((h) => String(h.name).toLowerCase() === 'content-type'); const m = ct && /charset="?([^";\s]+)"?/i.exec(ct.value); return m ? m[1] : 'utf-8'; }
  function extractPlainText(payload) {
    let plain = '', html = '';
    const walk = (p, depth) => {
      if (!p || depth > 8) return;
      const mt = String(p.mimeType || '').toLowerCase();
      const isAtt = p.filename && String(p.filename).length > 0;
      if (!isAtt && p.body && p.body.data) {
        const t = decodeText(unb64(p.body.data), partCharset(p));
        if (mt === 'text/plain' && !plain) plain = t; else if (mt === 'text/html' && !html) html = t;
      }
      (Array.isArray(p.parts) ? p.parts : []).forEach((c) => walk(c, depth + 1));
    };
    walk(payload, 0);
    return (plain || htmlToText(html.replace(/<(style|script)[\s\S]*?<\/\1>/gi, ''))).replace(/\r\n/g, '\n').trim();
  }
  const isoOf = (ms) => { const n = +ms; return isFinite(n) && n > 0 ? new Date(n).toISOString() : ''; };
  function gmailMessageToApp(m, withBody) {
    if (!m || typeof m !== 'object') return null;
    const from = decodeHeader(headerOf(m, 'from')), to = decodeHeader(headerOf(m, 'to')), cc = decodeHeader(headerOf(m, 'cc'));
    const subject = decodeHeader(headerOf(m, 'subject'));
    const date = isoOf(m.internalDate) || (headerOf(m, 'date') ? new Date(headerOf(m, 'date')).toISOString() : '');
    const out = {
      id: String(m.id || ''), threadId: String(m.threadId || ''), labelIds: Array.isArray(m.labelIds) ? m.labelIds.map(String) : [],
      snippet: unEntity(m.snippet || ''), subject, from, sender: from, to, cc, toRecipients: emailsIn(to), date, internalDate: date,
      headers: [['From', from], ['To', to], ['Cc', cc], ['Subject', subject], ['Date', headerOf(m, 'date')]].filter((x) => x[1]).map(([name, value]) => ({ name, value }))
    };
    if (withBody) out.plaintextBody = extractPlainText(m.payload).slice(0, 20000);
    return out;
  }
  function gmailThreadToApp(t, withBody) {
    if (!t || typeof t !== 'object' || !t.id) return null;
    const msgs = (Array.isArray(t.messages) ? t.messages : []).map((m) => gmailMessageToApp(m, withBody)).filter(Boolean);
    const first = msgs[0] || {}, last = msgs[msgs.length - 1] || first;
    const labels = []; msgs.forEach((m) => m.labelIds.forEach((x) => { if (labels.indexOf(x) < 0) labels.push(x); }));
    return {
      id: String(t.id), threadId: String(t.id), historyId: String(t.historyId || ''), snippet: unEntity(t.snippet || last.snippet || ''),
      subject: first.subject || last.subject || '', sender: first.from || '', from: first.from || '', toRecipients: first.toRecipients || [],
      date: last.date || '', labelIds: labels, messages: msgs, viewUrl: 'https://mail.google.com/mail/u/0/#all/' + encodeURIComponent(String(t.id))
    };
  }

  /* ---------- calendar time helpers (the app works in Asia/Jerusalem local time) ---------- */
  function tzOffset(utcMs, tz) {
    try {
      const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const p = {}; f.formatToParts(new Date(utcMs)).forEach((x) => { p[x.type] = x.value; });
      return Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - utcMs) / 60000);
    } catch (e) { return 120; }
  }
  const fmtOff = (min) => (min < 0 ? '-' : '+') + String(Math.floor(Math.abs(min) / 60)).padStart(2, '0') + ':' + String(Math.abs(min) % 60).padStart(2, '0');
  // 'YYYY-MM-DDTHH:MM[:SS]' local (tz) -> RFC 3339 with offset; strings with an offset or Z pass through
  function zonedToRfc3339(local, tz) {
    const s = String(local || '').trim();
    if (/([zZ]|[+-]\d{2}:?\d{2})$/.test(s)) return s;
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(s);
    if (!m) throw gErr('tool_error', 'זמן לא תקין: ' + s);
    const wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    let off = tzOffset(wall - 120 * 60000, tz || TZ); off = tzOffset(wall - off * 60000, tz || TZ);
    return m[1] + '-' + m[2] + '-' + m[3] + 'T' + (m[4] || '00') + ':' + (m[5] || '00') + ':' + (m[6] || '00') + fmtOff(off);
  }
  const localDateTime = (s) => { const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::(\d{2}))?/.exec(String(s || '')); if (!m) throw gErr('tool_error', 'זמן לא תקין: ' + s); return m[1] + 'T' + m[2] + ':' + (m[3] || '00'); };
  // the app's create_event input -> { body, sendUpdates }
  function eventInputToApi(i) {
    const x = i || {};
    const attendees = (Array.isArray(x.attendees) ? x.attendees : []).map((a) => String(a && a.email || '').trim()).filter(Boolean);
    attendees.forEach((a) => { if (!EMAIL_RE.test(a)) throw gErr('tool_error', 'כתובת לא תקינה: ' + a); });
    const body = { summary: String(x.summary || '').slice(0, 300), start: { dateTime: localDateTime(x.startTime), timeZone: TZ }, end: { dateTime: localDateTime(x.endTime || x.startTime), timeZone: TZ } };
    if (x.location) body.location = String(x.location).slice(0, 500);
    if (x.description) body.description = String(x.description).slice(0, 4000);
    if (attendees.length) body.attendees = attendees.map((email) => ({ email }));
    const sendUpdates = attendees.length && String(x.notificationLevel || '').toUpperCase() === 'ALL' ? 'all' : 'none';
    return { body, sendUpdates, calendarId: x.calendarId ? String(x.calendarId) : 'primary', hasAttendees: attendees.length > 0 };
  }

  /* ---------- send gate: only a real press of the app's confirm button opens one send ---------- */
  const GATE_MS = 60000;
  // wa: the app's WhatsApp Business confirm dialog ("שליחה בוואטסאפ העסקי · <client>"), matched by its title prefix
  const GATES = { send: { title: 'אישור שליחה', button: 'שלח עכשיו' }, invite: { title: 'אישור זימון', button: 'שלח זימון' }, wa: { titlePrefix: 'שליחה בוואטסאפ העסקי · ', button: 'שלח עכשיו' } };
  function createSendGate(now) {
    const clock = now || (() => Date.now());
    let armed = null;
    const api = {
      arm(kind) { if (GATES[kind]) armed = { kind, at: clock() }; },
      consume(kind) { const ok = !!armed && armed.kind === kind && clock() - armed.at <= GATE_MS; if (ok) armed = null; return ok; },
      // capture-phase "submit" listener on document: trusted events from the confirm dialog only
      onSubmit(e) {
        if (!e || e.isTrusted !== true || !e.target || typeof e.target.querySelector !== 'function') return;
        const btn = e.target.querySelector('[type=submit]'), h = e.target.querySelector('.modal-head h2');
        const label = String(btn && btn.textContent || '').trim(), title = String(h && h.textContent || '').trim();
        Object.keys(GATES).forEach((k) => { const g = GATES[k]; if (g.button === label && (g.title ? g.title === title : title.indexOf(g.titlePrefix) === 0 && title.length > g.titlePrefix.length)) api.arm(k); });
      },
      get armed() { return armed ? armed.kind : ''; }
    };
    return api;
  }

  /* ---------- token (Google Identity Services token client; token kept in memory only) ---------- */
  function createAuth(deps) {
    const d = deps || {};
    const now = d.now || (() => Date.now());
    let token = '', exp = 0, granted = '', tc = null, tcFor = '', gisP = null, pending = null;
    const api = {
      SCOPES,
      hasToken() { return !!token && now() < exp - 60000; },
      expiresAt() { return token ? exp : 0; },
      linked() { return !!(d.cfg && d.cfg().googleLinked); },
      getToken() {
        if (api.hasToken()) return token;
        if (token || api.linked()) throw gErr('needs_reauth', 'החיבור לגוגל פג');
        throw gErr('server_not_connected', 'לא מחובר לגוגל');
      },
      invalidate() { token = ''; exp = 0; },
      setToken(t, expiresInSec, scope) { token = String(t || ''); exp = now() + Math.max(60, +expiresInSec || 3600) * 1000; granted = String(scope || ''); },
      grantedScopes() { return granted.split(/\s+/).filter(Boolean); },
      missingScopes() { const g = api.grantedScopes(); return g.length ? SCOPES.filter((s) => g.indexOf(s) < 0) : []; },
      loadGis() {
        if (G.google && G.google.accounts && G.google.accounts.oauth2) return Promise.resolve(G.google.accounts.oauth2);
        if (!gisP) gisP = (d.loadScript ? d.loadScript('https://accounts.google.com/gsi/client') : Promise.reject(new Error('no loader'))).then(() => {
          if (!(G.google && G.google.accounts && G.google.accounts.oauth2)) throw new Error('gis missing');
          return G.google.accounts.oauth2;
        }).catch((e) => { gisP = null; throw e; });
        return gisP;
      },
      gisReady() { return !!(G.google && G.google.accounts && G.google.accounts.oauth2); },
      // must run inside the click handler (popup); resolves when Google answers
      connect(clientId, opts) {
        const o = opts || {};
        const oauth2 = G.google && G.google.accounts && G.google.accounts.oauth2;
        if (!oauth2) return Promise.reject(gErr('gis_not_loaded', 'ספריית ההתחברות של Google עוד לא נטענה'));
        const cid = String(clientId || '').trim();
        if (!/^[\w.-]+\.apps\.googleusercontent\.com$/.test(cid)) return Promise.reject(gErr('bad_client_id', 'מזהה הלקוח (Client ID) לא תקין. הוא נגמר ב־.apps.googleusercontent.com'));
        return new Promise((res, rej) => {
          if (!tc || tcFor !== cid) {
            // one token client per Client ID; its callbacks answer whichever request is pending
            tc = oauth2.initTokenClient({
              client_id: cid, scope: SCOPES.join(' '),
              callback: (r) => {
                const p = pending; pending = null; if (!p) return;
                if (!r || r.error || !r.access_token) { p.rej(gErr('denied', r && (r.error_description || r.error) || 'ההתחברות בוטלה')); return; }
                api.setToken(r.access_token, r.expires_in, r.scope);
                p.res({ scope: r.scope, missing: api.missingScopes() });
              },
              error_callback: (e) => { const p = pending; pending = null; if (p) p.rej(gErr(e && e.type === 'popup_closed' ? 'popup_closed' : 'denied', e && (e.type === 'popup_failed_to_open' ? 'הדפדפן חסם את חלון ההתחברות. לחצו שוב.' : e.message || e.type) || 'ההתחברות לא הושלמה')); }
            });
            tcFor = cid;
          }
          if (pending) pending.rej(gErr('replaced', 'בקשת התחברות חדשה'));
          pending = { res, rej };
          tc.requestAccessToken({ prompt: o.consent ? 'consent' : '' });
        });
      },
      disconnect() {
        const t = token; api.invalidate();
        try { if (t && G.google && G.google.accounts && G.google.accounts.oauth2) G.google.accounts.oauth2.revoke(t, () => {}); } catch (e) { /* ignore */ }
      }
    };
    return api;
  }

  /* ---------- the mcp surface: callTool(server, tool, input) -> { payload }, listTools(), watchTool() ---------- */
  function createMcp(deps) {
    const d = deps || {};
    const fetchFn = d.fetch || (G.fetch && G.fetch.bind(G));
    const auth = d.auth, gate = d.gate;
    const onReauth = d.onReauth || (() => {});
    const timers = { set: d.setInterval || ((f, ms) => setInterval(f, ms)), clear: d.clearInterval || ((h) => clearInterval(h)) };

    async function api(method, url, body) {
      let t;
      try { t = auth.getToken(); } catch (e) { if (e.code === 'needs_reauth') onReauth(); throw e; }
      let r;
      try {
        r = await fetchFn(url, { method, headers: Object.assign({ Authorization: 'Bearer ' + t }, body ? { 'Content-Type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
      } catch (e) { throw gErr('server_unavailable', 'אין חיבור לרשת'); }
      let j = null; try { j = await r.json(); } catch (e) { j = null; }
      if (r.ok) return j || {};
      const msg = j && j.error ? (j.error.message || j.error.status || '') : '';
      const reason = j && j.error && Array.isArray(j.error.errors) && j.error.errors[0] ? j.error.errors[0].reason : '';
      if (r.status === 401) { auth.invalidate(); onReauth(); throw gErr('needs_reauth', msg); }
      if (r.status === 403 && /insufficient|scope/i.test(msg + ' ' + reason)) { onReauth(); throw gErr('needs_reauth', 'חסרות הרשאות. התחברו מחדש ואשרו את כל ההרשאות.'); }
      if (r.status === 429 || r.status >= 500 || /rateLimit|userRateLimit|backendError/.test(reason)) throw gErr('server_unavailable', msg);
      throw gErr('tool_error', msg || ('HTTP ' + r.status));
    }
    const qs = (o) => Object.keys(o).filter((k) => o[k] != null && o[k] !== '').map((k) => (Array.isArray(o[k]) ? o[k].map((v) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&') : encodeURIComponent(k) + '=' + encodeURIComponent(o[k]))).join('&');
    async function pool(items, n, fn) { const out = new Array(items.length); let i = 0; await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } })); return out; }
    const META_HDRS = ['From', 'To', 'Cc', 'Subject', 'Date'];

    const gmail = {
      async search_threads(i) {
        const x = i || {};
        const list = await api('GET', GMAIL + '/threads?' + qs({ q: x.query || '', maxResults: Math.max(1, Math.min(50, +x.pageSize || 20)), pageToken: x.pageToken || '' }));
        const ids = (Array.isArray(list.threads) ? list.threads : []).map((t) => t && t.id).filter(Boolean);
        const full = await pool(ids, 5, (id) => api('GET', GMAIL + '/threads/' + encodeURIComponent(id) + '?' + qs({ format: 'metadata', metadataHeaders: META_HDRS })).catch((e) => { if (e.code === 'needs_reauth') throw e; return { id }; }));
        const snip = new Map((list.threads || []).map((t) => [t.id, t.snippet]));
        return { threads: full.map((t) => gmailThreadToApp(Object.assign({ snippet: snip.get(t.id) }, t), false)).filter(Boolean), nextPageToken: list.nextPageToken || '' };
      },
      async get_thread(i) {
        const id = String((i && i.threadId) || '').trim(); if (!id) throw gErr('tool_error', 'חסר threadId');
        const t = await api('GET', GMAIL + '/threads/' + encodeURIComponent(id) + '?format=full');
        return gmailThreadToApp(t, true);
      },
      async list_labels() {
        const r = await api('GET', GMAIL + '/labels');
        return { labels: (Array.isArray(r.labels) ? r.labels : []).map((l) => ({ id: l.id, name: l.name, type: String(l.type || '').toLowerCase() })) };
      },
      async create_draft(i) {
        const x = i || {};
        const mime = buildMime(x);
        const msg = { raw: rawOf(mime) };
        if (x.replyThreadId) msg.threadId = String(x.replyThreadId);
        const r = await api('POST', GMAIL + '/drafts', { message: msg });
        return { id: String(r.id || ''), messageId: String(r.message && r.message.id || ''), threadId: String(r.message && r.message.threadId || ''), viewUrl: 'https://mail.google.com/mail/u/0/#drafts' };
      },
      async send_message(i) {
        if (!gate || !gate.consume('send')) throw gErr('approval_required', 'השליחה נפתחת רק בלחיצה על "שלח עכשיו" במסך האישור.');
        const x = i || {};
        let inReplyTo = '', references = '';
        if (x.replyThreadId) {
          const t = await api('GET', GMAIL + '/threads/' + encodeURIComponent(String(x.replyThreadId)) + '?' + qs({ format: 'metadata', metadataHeaders: ['Message-ID', 'References'] }));
          const msgs = Array.isArray(t.messages) ? t.messages : [], last = msgs[msgs.length - 1];
          const mid = headerOf(last, 'message-id');
          if (mid && /^<[^<>\s]+>$/.test(mid.trim())) { inReplyTo = mid.trim(); references = (headerOf(last, 'references').replace(/[\r\n]+/g, ' ').trim() + ' ' + inReplyTo).trim().slice(-900); }
        }
        const mime = buildMime(Object.assign({}, x, { htmlBody: '', inReplyTo, references }));
        const msg = { raw: rawOf(mime) };
        if (x.replyThreadId) msg.threadId = String(x.replyThreadId);
        const r = await api('POST', GMAIL + '/messages/send', msg);
        return { id: String(r.id || ''), threadId: String(r.threadId || ''), labelIds: r.labelIds || [], viewUrl: r.id ? 'https://mail.google.com/mail/u/0/#sent/' + encodeURIComponent(String(r.id)) : '' };
      }
    };
    const cal = {
      async list_calendars() {
        const r = await api('GET', CAL + '/users/me/calendarList?' + qs({ maxResults: 250 }));
        return { calendars: (Array.isArray(r.items) ? r.items : []).map((c) => ({ id: c.id, summary: c.summary, summaryOverride: c.summaryOverride, backgroundColor: c.backgroundColor, primary: !!c.primary, selected: c.selected === true || !!c.primary, accessRole: c.accessRole, deleted: !!c.deleted })) };
      },
      async list_events(i) {
        const x = i || {};
        const calId = x.calendarId ? String(x.calendarId) : 'primary';
        const base = CAL + '/calendars/' + encodeURIComponent(calId) + '/events?';
        const p = { timeMin: x.startTime ? zonedToRfc3339(x.startTime) : '', timeMax: x.endTime ? zonedToRfc3339(x.endTime) : '', singleEvents: 'true', orderBy: 'startTime', maxResults: Math.max(1, Math.min(250, +x.pageSize || 250)), timeZone: TZ };
        let events = [], token = '';
        for (let k = 0; k < 4; k++) {
          const r = await api('GET', base + qs(Object.assign({}, p, { pageToken: token })));
          events = events.concat(Array.isArray(r.items) ? r.items : []);
          token = r.nextPageToken || ''; if (!token) break;
        }
        return { events };
      },
      async create_event(i) {
        const e = eventInputToApi(i);
        if (e.hasAttendees && (!gate || !gate.consume('invite'))) throw gErr('approval_required', 'זימון נשלח רק בלחיצה על "שלח זימון" במסך האישור.');
        const r = await api('POST', CAL + '/calendars/' + encodeURIComponent(e.calendarId) + '/events?' + qs({ sendUpdates: e.sendUpdates }), e.body);
        return { id: String(r.id || ''), htmlLink: r.htmlLink || '', status: r.status || '' };
      }
    };
    const SERVERS = { 'Gmail': gmail, 'Google Calendar': cal };
    const mcp = {
      async callTool(server, tool, input) {
        const s = SERVERS[server];
        if (!s || !Object.prototype.hasOwnProperty.call(s, tool)) throw gErr('server_not_connected', server + ' לא מחובר באפליקציה בטלפון');
        return { payload: await s[tool](input || {}) };
      },
      async listTools() {
        const on = auth.hasToken();
        return [{ server: 'Gmail', connected: on, tools: Object.keys(gmail) }, { server: 'Google Calendar', connected: on, tools: Object.keys(cal) }, { server: 'Zapier', connected: false, tools: [] }];
      },
      // in-tab polling with the same event shape the app reads: { type: 'data', result } | { type: 'error', error }
      watchTool(server, tool, input, handler, opts) {
        let stopped = false;
        const tick = () => { if (stopped) return; mcp.callTool(server, tool, input).then((result) => { if (!stopped) handler({ type: 'data', result }); }, (error) => { if (!stopped) handler({ type: 'error', error }); }); };
        const ms = Math.max(60000, (opts && +opts.refetchInterval) || 600000);
        const h = timers.set(() => { if (!d.isVisible || d.isVisible()) tick(); }, ms);
        Promise.resolve().then(tick);
        return () => { stopped = true; timers.clear(h); };
      },
      _servers: SERVERS
    };
    return mcp;
  }

  IOP.Google = { SCOPES, TZ, b64, unb64, b64url, utf8, encodeHeader, decodeHeader, buildMime, rawOf, extractPlainText, gmailMessageToApp, gmailThreadToApp, zonedToRfc3339, eventInputToApi, decodeText };
  IOP.createSendGate = createSendGate;
  IOP.createAuth = createAuth;
  IOP.createMcp = createMcp;
})(typeof globalThis !== 'undefined' ? globalThis : window);

/* ---- mailsync.js ---- */
/* IO Capital PWA · "סנכרון מיילים" while the app is open: on open, every 15 minutes, on return to the app, and on the button.
   It runs the app's own mail sync (TASK_FNS.mail in src/features.js): the same query, de-duplication, label fields and
   rule-based sorting (Calc.classifyRules / Calc.extractAmount / Calc.mailLabelFields) and the same mail doc shape as the
   claude.ai page and the README routine contract. Read-only: it never labels, moves, deletes or sends mail. */
(function (G) {
  'use strict';
  const IOP = G.IOP = G.IOP || {};
  const EVERY_MS = 15 * 60 * 1000;
  // pure: should a background (not manual) sync start now?
  function syncDue(lastRunMs, nowMs, opts) {
    const o = opts || {};
    if (!o.tokenOk || o.hidden || o.running) return false;
    return !lastRunMs || nowMs - lastRunMs >= (o.every || EVERY_MS) - 1000;
  }
  function createMailSync(deps) {
    const d = deps || {};
    const now = d.now || (() => Date.now());
    let lastRun = 0, running = false, timer = null;
    const app = () => d.getApp && d.getApp();
    const api = {
      EVERY_MS,
      get lastRun() { return lastRun; },
      get running() { return running; },
      async run(manual) {
        const A = app();
        if (!A || !A.Tasks) return { ok: false, msg: 'האפליקציה עוד נטענת' };
        if (!d.auth.hasToken()) return { ok: false, msg: d.auth.linked() ? 'החיבור לגוגל פג. התחברו מחדש כדי לסנכרן.' : 'צריך להתחבר לגוגל קודם.' };
        if (running) return { ok: false, msg: 'סנכרון כבר רץ' };
        running = true; lastRun = now();
        try {
          await A.Tasks.run('mail', { interactive: !!manual });
          const st = A.Tasks.get ? A.Tasks.get('mail') : null;
          return { ok: !st || st.status !== 'error', msg: (st && st.msg) || '' };
        } catch (e) { return { ok: false, msg: (e && e.message) || 'הסנכרון נכשל' }; }
        finally { running = false; if (d.onDone) d.onDone(); }
      },
      tick() {
        const hidden = !!(d.isHidden && d.isHidden());
        if (syncDue(lastRun, now(), { tokenOk: d.auth.hasToken(), hidden, running })) return api.run(false);
        return null;
      },
      start() {
        if (timer) return;
        api.tick();
        timer = (d.setInterval || setInterval)(() => api.tick(), 60 * 1000);
      },
      stop() { if (timer) (d.clearInterval || clearInterval)(timer); timer = null; }
    };
    return api;
  }
  IOP.syncDue = syncDue;
  IOP.createMailSync = createMailSync;
})(typeof globalThis !== 'undefined' ? globalThis : window);

/* ---- prices.js ---- */
/* IO Capital PWA · prices while the app is open.
   alpha-engine (default, free, no key): GET https://raw.githubusercontent.com/ilayovad18-sketch/alpha-engine/main/data.json
               -> { at: epoch ms, usdils, market: [{ sym, price, chg, cur }] } (.TA already in ILS). Parsed with the
               backend's own prices_core (IOP.Shared), so the phone and the hourly prices-cron function read it the same way.
   Finnhub  GET https://finnhub.io/api/v1/quote?symbol=<SYM>&token=<KEY>   -> { c, pc, t }
   Twelve Data GET https://api.twelvedata.com/eod?symbol=<SYM>[&exchange=TASE]&apikey=<KEY> -> { close, datetime, currency }
               GET https://api.twelvedata.com/exchange_rate?symbol=USD/ILS&apikey=<KEY>     -> { rate }
   The key is typed by the owner in the settings and kept in this phone's localStorage ('io_pwa_cfg'); it is never part of
   the code, a backup, a log or an error message. Read-only: GET requests without cookies or referrer.
   Registered as the "Prices" server of the in-app mcp, so the app's TASK_FNS.prices calls Conn.call('Prices', 'quote'). */
(function (G) {
  'use strict';
  const IOP = G.IOP = G.IOP || {};
  const BASE = { finnhub: 'https://finnhub.io/api/v1/', twelvedata: 'https://api.twelvedata.com/' };
  const ALPHA_URL = 'https://raw.githubusercontent.com/ilayovad18-sketch/alpha-engine/main/data.json';
  const PROVIDERS = ['alphaengine', 'finnhub', 'twelvedata'];
  const NEEDS_KEY = { alphaengine: false, finnhub: true, twelvedata: true };
  const DEFAULT_PROVIDER = 'alphaengine';
  const LABEL = { alphaengine: 'alpha-engine', finnhub: 'Finnhub', twelvedata: 'Twelve Data' };
  const SNAP_TTL = 5 * 60 * 1000;
  const str = (v) => (v == null ? '' : String(v)).trim();
  const KEY_RE = /^[A-Za-z0-9_-]{8,80}$/;
  const SYM_RE = /^[A-Z0-9.^=-]{1,20}$/;
  const pErr = (message, code) => { const e = new Error(message); e.code = code || 'parse'; return e; };
  // pure: a key as typed (spaces dropped); '' when it does not look like a key
  const cleanKey = (k) => { const s = str(k).replace(/\s+/g, ''); return KEY_RE.test(s) ? s : ''; };
  // pure: the request URL for a tool (the key is only ever put in the query string of these two hosts)
  function urlFor(provider, tool, input, key, Calc) {
    const enc = encodeURIComponent;
    if (tool === 'fx') {
      const cur = str(input && input.currency).toUpperCase();
      if (!/^[A-Z]{3}$/.test(cur)) throw pErr('מטבע לא תקין');
      if (provider !== 'twelvedata') throw pErr('שערי מטבע זמינים רק עם Twelve Data. השערים בהגדרות נשארים.', 'unsupported');
      return BASE.twelvedata + 'exchange_rate?symbol=' + enc(cur + '/ILS') + '&apikey=' + enc(key);
    }
    const sym = str(input && input.symbol).toUpperCase();
    if (!SYM_RE.test(sym)) throw pErr('סימול לא תקין');
    if (provider === 'twelvedata') {
      const ps = Calc && Calc.providerSymbol ? Calc.providerSymbol('twelvedata', sym) : { symbol: sym, exchange: '' };
      return BASE.twelvedata + 'eod?symbol=' + enc(ps.symbol) + (ps.exchange ? '&exchange=' + enc(ps.exchange) : '') + '&apikey=' + enc(key);
    }
    return BASE.finnhub + 'quote?symbol=' + enc(sym) + '&token=' + enc(key);
  }
  function createPrices(deps) {
    const d = deps || {};
    const cfg = () => (d.cfg ? d.cfg() : {}) || {};
    const calc = () => (d.getCalc && d.getCalc()) || null;
    const fetchFn = d.fetch || ((u, o) => G.fetch(u, o));
    const provider = () => { const p = str(cfg().priceProvider); return PROVIDERS.indexOf(p) >= 0 ? p : ''; };
    const key = () => cleanKey(cfg().priceKey);
    const now = d.now || (() => Date.now());
    const shared = () => (IOP.Shared && IOP.Shared.prices_core) || null;
    let snap = null, snapAt = 0, snapP = null, raw = null;
    async function getJson(url) {
      let ctl = null, timer = null;
      try { ctl = typeof AbortController !== 'undefined' ? new AbortController() : null; } catch (e) { ctl = null; }
      if (ctl) timer = setTimeout(() => ctl.abort(), 15000);
      let r;
      try { r = await fetchFn(url, { method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: ctl ? ctl.signal : undefined }); }
      catch (e) { throw pErr('אין חיבור לספק המחירים כרגע. ננסה שוב בפעם הבאה.', 'server_unavailable'); }
      finally { if (timer) clearTimeout(timer); }
      if (r.status === 401 || r.status === 403) throw pErr('ספק המחירים לא קיבל את המפתח. בדקו אותו בהגדרות.');
      if (r.status === 429) throw pErr('יותר מדי בקשות לספק המחירים. ננסה שוב מאוחר יותר.');
      if (!r.ok) throw pErr('ספק המחירים החזיר שגיאה (' + r.status + ')');
      try { return await r.json(); } catch (e) { throw pErr('תשובה לא תקינה מספק המחירים'); }
    }
    function need() {
      const p = provider(), k = key();
      if (!p || (NEEDS_KEY[p] && !k)) throw pErr('לא הוגדר ספק מחירים. בוחרים ספק בהגדרות, ב"אפליקציה בטלפון".', 'server_not_connected');
      return { p, k };
    }
    // alpha-engine: one GET serves every symbol; kept 5 minutes in memory (never stored: prices docs are the app's job)
    async function snapshot(force) {
      if (!force && snap && now() - snapAt < SNAP_TTL) return snap;
      if (snapP) return snapP;
      snapP = (async () => {
        const P = shared(); if (!P) throw pErr('רכיב המחירים לא נטען', 'parse');
        const j = await getJson(ALPHA_URL);
        const s = P.parseAlpha(j);
        if (!s.ok) throw pErr('תשובה לא תקינה ממקור המחירים (' + s.error + ')');
        snap = s; snapAt = now(); raw = j;
        return s;
      })();
      try { return await snapP; } finally { snapP = null; }
    }
    const api = {
      PROVIDERS, LABEL, ALPHA_URL,
      ready: () => { const p = provider(); return !!p && (!NEEDS_KEY[p] || !!key()); },
      needsKey: (p) => !!NEEDS_KEY[p || provider()],
      snapshot,
      // the raw alpha-engine JSON of the last snapshot (what the app's applyPriceSnapshot takes)
      async rawSnapshot(force) { await snapshot(force); return raw; },
      get provider() { return provider(); },
      label: () => LABEL[provider()] || '',
      async quote(input) {
        const { p, k } = need(), C = calc();
        const sym = str(input && input.symbol).toUpperCase();
        if (p === 'alphaengine') {
          if (!SYM_RE.test(sym)) throw pErr('סימול לא תקין');
          const q = shared().quoteFrom(await snapshot(false), sym);
          if (!q) throw pErr('אין מחיר עבור ' + sym + ' במקור המחירים (alpha-engine)');
          q.source = 'alpha'; // the app's own name for this feed (Calc.PRICE_SOURCES)
          return q;
        }
        const j = await getJson(urlFor(p, 'quote', input, k, C));
        if (p === 'twelvedata') {
          if (j && j.status === 'error') throw pErr(/api ?key/i.test(str(j.message)) ? 'ספק המחירים לא קיבל את המפתח. בדקו אותו בהגדרות.' : 'לא נמצא מחיר עבור ' + sym);
          const q = C ? C.parseTwelveEod(j) : null;
          if (!q) throw pErr('לא נמצא מחיר עבור ' + sym);
          return { symbol: sym, close: q.close, prevClose: null, date: q.date, currency: C.providerCurrency(sym, q.currency), source: 'twelvedata' };
        }
        const q = C ? C.parseFinnhubQuote(j) : null;
        if (!q) throw pErr('לא נמצא מחיר עבור ' + sym);
        return { symbol: sym, close: q.close, prevClose: q.prevClose, date: q.date, currency: C.providerCurrency(sym, ''), source: 'finnhub' };
      },
      async fx(input) {
        const { p, k } = need();
        if (p === 'alphaengine') {
          const cur = str(input && input.currency).toUpperCase();
          const s = await snapshot(false);
          if (cur !== 'USD' || !(s.usdils > 0)) throw pErr('במקור המחירים יש רק שער דולר', 'unsupported');
          return { currency: 'USD', rate: s.usdils };
        }
        const j = await getJson(urlFor(p, 'fx', input, k, calc()));
        const rate = +(j && j.rate);
        if (!(rate > 0)) throw pErr('לא נמצא שער עבור ' + str(input && input.currency).toUpperCase());
        return { currency: str(input && input.currency).toUpperCase(), rate };
      }
    };
    // the mcp server surface: callTool('Prices', 'quote' | 'fx', input)
    api.server = { quote: (i) => api.quote(i), fx: (i) => api.fx(i) };
    return api;
  }
  IOP.createPrices = createPrices;
  IOP.PricesLib = { BASE, ALPHA_URL, PROVIDERS, NEEDS_KEY, DEFAULT_PROVIDER, LABEL, cleanKey, urlFor };
})(typeof window !== 'undefined' ? window : globalThis);

/* ---- ui.js ---- */
/* IO Capital PWA · screens that are not part of the app: lock / first run / forgot passphrase / restore offer,
   the "אפליקציה בטלפון" section shown at the top of the app's settings, the reconnect banner and the install prompt (phone and computer).
   Hebrew, RTL, brand navy #0B1B3A and gold #C9A24A, 48 px touch targets. All dynamic text is escaped. */
(function (G) {
  'use strict';
  const IOP = G.IOP = G.IOP || {};
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const IDLE_CHOICES = [1, 5, 10, 15, 30, 60];
  const IDLE_DEFAULT = 5;
  const pad = (n) => String(n).padStart(2, '0');
  const hhmm = (ms) => { const d = new Date(ms); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const stamp = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };

  const CSS = [
    '.pwa-ov{position:fixed;inset:0;z-index:2147483000;background:#0B1B3A;color:#F7F5EF;display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:calc(env(safe-area-inset-top,0px) + 28px) 16px calc(env(safe-area-inset-bottom,0px) + 28px);font-family:Heebo,system-ui,-apple-system,"Segoe UI",Arial,sans-serif;direction:rtl;text-align:right}',
    '.pwa-card{width:100%;max-width:440px;background:#121B3A;border:1px solid rgba(201,162,74,.35);border-radius:22px;padding:24px 20px;box-shadow:0 18px 50px rgba(0,0,0,.35)}',
    '.pwa-brand{display:flex;align-items:center;gap:14px;margin-bottom:18px}.pwa-brand img{width:64px;height:64px;border-radius:16px;flex:none}',
    '.pwa-brand h1{margin:0;font-size:24px;color:#C9A24A;font-weight:700}.pwa-tag{font-size:12px;letter-spacing:.3em;color:#E3C77A;direction:ltr;text-align:right}',
    '.pwa-ov h2{font-size:19px;margin:0 0 8px;color:#F7F5EF}.pwa-ov p{line-height:1.6;margin:0 0 12px;color:#D8D5CB;font-size:15.5px}',
    '.pwa-ov label{display:block;font-size:15px;margin:14px 0 6px;color:#F7F5EF}',
    '.pwa-in{width:100%;box-sizing:border-box;min-height:48px;padding:10px 14px;border-radius:13px;border:1px solid rgba(201,162,74,.45);background:#0F2347;color:#F7F5EF;font-size:17px;font-family:inherit}',
    '.pwa-in:focus{outline:2px solid #E3C77A;outline-offset:2px}',
    '.pwa-btn{display:flex;align-items:center;justify-content:center;width:100%;min-height:48px;margin-top:14px;border-radius:14px;border:1px solid rgba(201,162,74,.5);background:transparent;color:#E3C77A;font-size:16.5px;font-weight:600;font-family:inherit;cursor:pointer;padding:10px 16px}',
    '.pwa-btn.gold{background:linear-gradient(135deg,#A88534 0%,#E3C77A 55%,#C9A24A 100%);color:#1A1405;border-color:transparent;font-weight:700}',
    '.pwa-btn.danger{border-color:#d46a6a;color:#f2a3a3}.pwa-btn[disabled]{opacity:.5;cursor:not-allowed}.pwa-btn:focus-visible{outline:2px solid #E3C77A;outline-offset:2px}',
    '.pwa-link{background:none;border:0;color:#E3C77A;text-decoration:underline;font-size:15.5px;min-height:48px;padding:8px 4px;cursor:pointer;font-family:inherit}',
    '.pwa-err{background:rgba(212,106,106,.14);border:1px solid #d46a6a;color:#ffd1d1;border-radius:12px;padding:10px 12px;margin-top:12px;font-size:15px}',
    '.pwa-note{background:rgba(201,162,74,.12);border:1px solid rgba(201,162,74,.4);border-radius:12px;padding:10px 12px;margin:10px 0;font-size:14.5px;line-height:1.55;color:#F2E6C4}',
    '.pwa-row{display:flex;align-items:center;gap:10px;min-height:48px;font-size:15px}.pwa-row input{width:22px;height:22px}',
    '.pwa-steps{margin:0 0 12px;padding-inline-start:20px;line-height:1.7;color:#D8D5CB}',
    '.pwa-bar{position:fixed;inset-inline:0;z-index:2147482000;display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 14px;background:#121B3A;color:#F7F5EF;border:1px solid rgba(201,162,74,.5);font-family:Heebo,system-ui,sans-serif;direction:rtl;font-size:15px}',
    '.pwa-bar.top{top:0;padding-top:calc(env(safe-area-inset-top,0px) + 10px);border-width:0 0 1px}',
    '.pwa-bar.bottom{bottom:calc(env(safe-area-inset-bottom,0px) + 74px);margin:0 10px;border-radius:16px}',
    '.pwa-bar .t{flex:1 1 180px}.pwa-bar button{min-height:48px;min-width:48px;border-radius:12px;border:1px solid rgba(201,162,74,.5);background:transparent;color:#E3C77A;font-weight:600;font-size:15px;padding:6px 14px;font-family:inherit;cursor:pointer}',
    '.pwa-bar button.gold{background:linear-gradient(135deg,#A88534 0%,#E3C77A 55%,#C9A24A 100%);color:#1A1405;border-color:transparent}',
    '.pwa-toast{position:fixed;inset-inline:12px;bottom:calc(env(safe-area-inset-bottom,0px) + 90px);z-index:2147483600;background:#0F2347;color:#F7F5EF;border:1px solid #C9A24A;border-radius:14px;padding:12px 14px;font-family:Heebo,system-ui,sans-serif;direction:rtl;font-size:15px;text-align:center}',
    '#pwaSettings .pwa-grid{display:grid;gap:10px}#pwaSettings .btn,#pwaSettings select,#pwaSettings .input{min-height:48px}',
    '#pwaSettings .pwa-ready{list-style:none;margin:6px 0 14px;padding:0;display:flex;flex-direction:column;gap:6px}#pwaSettings .pwa-ready li{display:flex;gap:10px;align-items:flex-start;line-height:1.5}#pwaSettings .pwa-ready i{font-style:normal;flex:none;width:20px;text-align:center;font-weight:700}#pwaSettings .pwa-ready li.ok i{color:#3FB984}#pwaSettings .pwa-ready li.todo i{color:#C9A24A}#pwaSettings .pwa-ready li.todo span{color:var(--muted)}',
    '#pwaSettings .pwa-status{display:inline-flex;align-items:center;gap:8px;font-weight:600}#pwaSettings .pwa-status i{width:10px;height:10px;border-radius:50%;background:#8a8f9e;display:inline-block}',
    '#pwaSettings .pwa-status.ok i{background:#5fbf7f}#pwaSettings .pwa-status.warn i{background:#C9A24A}',
    '.pwa-splash{display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:60vh;text-align:center;gap:14px}.pwa-splash img{width:112px;height:112px;border-radius:26px;box-shadow:0 10px 40px rgba(201,162,74,.25)}',
    '.pwa-splash h1{margin:0;color:#C9A24A;font-size:30px;font-weight:700}.pwa-splash .pwa-tag{text-align:center}',
    '.pwa-dots{display:flex;gap:8px}.pwa-dots i{width:8px;height:8px;border-radius:50%;background:#C9A24A;opacity:.3;animation:pwaDot 1.2s infinite}.pwa-dots i:nth-child(2){animation-delay:.2s}.pwa-dots i:nth-child(3){animation-delay:.4s}',
    '@keyframes pwaDot{40%{opacity:1}}@media (prefers-reduced-motion:reduce){.pwa-dots i{animation:none;opacity:.8}}',
    '.pwa-nav-ok{cursor:default;color:var(--muted,#B5BED3)}.pwa-nav-ok:hover{background:none}.pwa-nav-ok svg{color:#5fbf7f}.pwa-nav-install svg{color:#C9A24A}',
    // v9.2 desktop: the bars and the toast away from the sidebar; the installed window's title bar stays draggable
    '@media (min-width:1024px){.pwa-bar.bottom{bottom:24px;left:24px;right:auto;width:min(620px,calc(100vw - 340px));margin:0}.pwa-toast{left:50%;right:auto;bottom:24px;transform:translateX(-50%);width:max-content;max-width:min(560px,calc(100vw - 48px))}}',
    '@media (display-mode:window-controls-overlay){.pwa-bar.top{top:env(titlebar-area-height,0px)}.pwa-ov{padding-top:calc(env(titlebar-area-height,0px) + 28px)}' +
      '.pwa-ov::before{content:"";position:fixed;top:0;left:0;right:0;height:env(titlebar-area-height,0px);-webkit-app-region:drag;app-region:drag}.pwa-ov .pwa-card{-webkit-app-region:no-drag;app-region:no-drag}}',
    '.pwa-rep{width:100%;border-collapse:collapse;font-size:13.5px;margin:8px 0}.pwa-rep th,.pwa-rep td{border-bottom:1px solid rgba(201,162,74,.25);padding:6px 4px;text-align:right}.pwa-rep .bad{color:#f2a3a3}.pwa-rep .ok{color:#8fd3a5}',
    // v9.4 luxury: the lock / splash screen is the logo on deep navy with a faint gold glow; calmer card and type
    '.pwa-ov{background:radial-gradient(560px 360px at 50% 22%,rgba(201,162,74,.13),transparent 70%),radial-gradient(120% 90% at 50% 0%,#11285A 0%,#0A1938 48%,#061028 100%)}',
    '.pwa-card{background:rgba(13,31,67,.9);border-color:rgba(201,162,74,.26);box-shadow:inset 0 1px 0 rgba(255,255,255,.04),0 24px 60px rgba(1,5,18,.45)}',
    '.pwa-brand img{box-shadow:0 0 0 1px rgba(227,200,134,.32),0 8px 24px rgba(201,162,74,.16)}.pwa-brand h1,.pwa-splash h1{color:#E3C886;font-weight:600;letter-spacing:.01em}',
    '.pwa-splash{min-height:72vh}.pwa-splash img{width:128px;height:128px;border-radius:30px;box-shadow:0 0 0 1px rgba(227,200,134,.32),0 20px 64px rgba(201,162,74,.22)}',
    '.pwa-in:focus,.pwa-btn:focus-visible,.pwa-link:focus-visible{outline:2px solid #E3C886;outline-offset:2px}',
    // v9.8 login: a soft raised card, a big ring that holds the IO logo (fills while opening), a rounded password field with a round arrow, and Face ID
    '.pwa-card.lg98c{max-width:400px;margin-top:4vh;padding:30px 22px 22px;border-radius:30px;background:linear-gradient(160deg,#13295A 0%,#0C1D42 100%);border:1px solid rgba(227,200,134,.16);box-shadow:-10px -10px 26px rgba(40,72,140,.18),14px 18px 40px rgba(1,6,20,.6),inset 0 1px 0 rgba(255,255,255,.05)}',
    '.lg98{display:flex;flex-direction:column;align-items:center;text-align:center}',
    '.lg98-ring{position:relative;width:176px;height:176px;border-radius:50%;display:grid;place-items:center;margin:4px auto 18px;padding:0;border:0;color:inherit;font:inherit;background:linear-gradient(145deg,#0E2149,#15306A);box-shadow:-9px -9px 22px rgba(46,82,156,.22),12px 14px 30px rgba(1,6,20,.62)}',
    'button.lg98-ring{cursor:pointer}button.lg98-ring:focus-visible{outline:2px solid #E3C886;outline-offset:4px}',
    '.lg98-ring svg{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg)}.lg98-ring .tr{fill:none;stroke:rgba(227,200,134,.12);stroke-width:7}',
    '.lg98-ring .ar{fill:none;stroke:url(#lg98g);stroke-width:7;stroke-linecap:round;stroke-dasharray:502;stroke-dashoffset:452;transition:stroke-dashoffset .9s ease}',
    '.lg98-ring.on .ar{stroke-dashoffset:0}.lg98-ring.spin .ar{stroke-dashoffset:330;animation:lg98s 1.1s linear infinite;transform-origin:50% 50%}@keyframes lg98s{to{transform:rotate(360deg)}}',
    '.lg98-in-ring{width:118px;height:118px;border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle at 35% 30%,#173576,#0A1938);box-shadow:inset 6px 6px 14px rgba(1,6,20,.7),inset -5px -5px 12px rgba(46,82,156,.25)}',
    '.lg98-in-ring img{width:84px;height:84px;border-radius:50%;object-fit:cover;box-shadow:0 0 0 1px rgba(227,200,134,.35),0 6px 22px rgba(201,162,74,.25)}',
    '.lg98-ok{position:absolute;inset-block-end:10px;inset-inline-end:14px;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;background:#3FB984;color:#06240F;box-shadow:0 4px 12px rgba(0,0,0,.35)}',
    '.lg98-fid-badge{position:absolute;inset-block-end:8px;inset-inline-end:10px;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:linear-gradient(135deg,#A88534,#E3C77A);color:#1A1405;box-shadow:0 4px 12px rgba(0,0,0,.4)}',
    '.lg98 h1{margin:0;font-size:27px;font-weight:700;color:#F7F5EF;letter-spacing:.01em}.lg98-sub{margin:6px 0 20px!important;color:#B9C2D6!important;font-size:15px!important}.lg98-sub b{color:#E3C886;font-weight:600}',
    '.lg98 form{width:100%;text-align:right}.lg98 .pwa-note,.lg98 > p{text-align:right;width:100%}',
    '.lg98-field{position:relative;display:flex;align-items:center;width:100%;border-radius:999px;background:#0A1A3D;box-shadow:inset 5px 5px 12px rgba(1,6,20,.7),inset -4px -4px 10px rgba(46,82,156,.2);padding:5px;padding-inline-start:6px;margin-top:6px}',
    '.lg98-field .pwa-in{flex:1;min-width:0;border:0;background:transparent;border-radius:999px;padding-inline:16px;min-height:50px;box-shadow:none}.lg98-field .pwa-in:focus{outline:0}.lg98-field:focus-within{outline:2px solid #E3C886;outline-offset:2px}',
    '.lg98-go{flex:none;width:50px;height:50px;border-radius:50%;border:0;display:grid;place-items:center;cursor:pointer;background:linear-gradient(135deg,#A88534 0%,#E3C77A 55%,#C9A24A 100%);color:#1A1405;box-shadow:0 6px 16px rgba(201,162,74,.3)}.lg98-go:focus-visible{outline:2px solid #F7F5EF;outline-offset:2px}',
    '.lg98-go svg{width:22px;height:22px}.pwa-ov .lg98-go svg{transform:scaleX(-1)}',
    '.lg98 .pwa-ov label,.lg98 label{margin:12px 4px 4px}.lg98 .pwa-row{justify-content:flex-start;margin-top:6px}',
    '.lg98-or{display:flex;align-items:center;gap:10px;width:100%;margin:16px 0 2px;color:#8F9AB4;font-size:13px}.lg98-or::before,.lg98-or::after{content:"";flex:1;height:1px;background:rgba(227,200,134,.18)}',
    '.pwa-btn.lg98-fid{gap:10px;border-radius:999px;background:linear-gradient(145deg,#112657,#0B1C44);border-color:rgba(227,200,134,.35);box-shadow:-5px -5px 14px rgba(46,82,156,.16),7px 8px 18px rgba(1,6,20,.5)}.lg98-fid svg{width:24px;height:24px}',
    '.lg98-dots{display:flex;gap:6px;justify-content:center;margin:14px 0 0}.lg98-dots i{width:7px;height:7px;border-radius:50%;background:rgba(227,200,134,.25)}.lg98-dots i.on{width:20px;border-radius:5px;background:#E3C886}',
    '.lg98 .pwa-link{display:block;margin:6px auto 0;text-decoration:none;color:#B9C2D6}.lg98 .pwa-link:hover{color:#E3C886}',
    '@media (prefers-reduced-motion:reduce){.lg98-ring .ar{transition:none}.lg98-ring.spin .ar{animation:none}}',
    // v9.9 login: deep space with the globe and the IO logo from the banner (icons/bg-space.jpg), the card is frosted glass under it
    '.pwa-ov.sp99{background:#030612 url("icons/bg-space.jpg") center top/cover no-repeat}',
    '.pwa-ov.sp99 .pwa-card.lg98c{margin-top:clamp(150px,29vh,290px);background:linear-gradient(160deg,rgba(22,40,90,.52),rgba(8,18,46,.62));border-color:rgba(227,200,134,.2);box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 24px 60px rgba(0,0,0,.55)}',
    '@supports ((backdrop-filter:blur(2px)) or (-webkit-backdrop-filter:blur(2px))){.pwa-ov.sp99 .pwa-card.lg98c{-webkit-backdrop-filter:blur(18px) saturate(140%);backdrop-filter:blur(18px) saturate(140%)}}',
    '@supports not ((backdrop-filter:blur(2px)) or (-webkit-backdrop-filter:blur(2px))){.pwa-ov.sp99 .pwa-card.lg98c{background:rgba(10,22,54,.92)}}',
    '.pwa-ov.sp99 .lg98-ring{width:132px;height:132px;margin-top:-4px}.pwa-ov.sp99 .lg98-in-ring{width:92px;height:92px}.pwa-ov.sp99 .lg98-in-ring img{width:64px;height:64px}',
    '@media (min-aspect-ratio:4/5){.pwa-ov.sp99{background-size:auto 190vh;background-position:center -18vh}.pwa-ov.sp99 .pwa-card.lg98c{margin-top:max(24vh,120px)}}',
    // v9.9 the aurora sky (aurora.js): the canvas sits under the login overlay, which turns see-through; the card forms out of light
    '#pwa-sky{position:fixed;inset:0;width:100%;height:100%;z-index:2147482990;pointer-events:none;transform-origin:50% 40%}#pwa-sky.out{opacity:0;filter:blur(14px) saturate(160%) brightness(1.4);transform:scale(1.08);transition:opacity 1.3s ease,filter 1.3s ease,transform 1.3s ease}',
    '.pwa-ov.sp99.sky99{background:transparent}.pwa-ov.sky99 .pwa-card.lg98c{margin-top:clamp(120px,24vh,240px);background:linear-gradient(155deg,rgba(255,255,255,.13),rgba(255,255,255,.03) 45%,rgba(120,255,220,.05)),rgba(6,14,34,.38);border:1px solid rgba(200,255,240,.24);box-shadow:inset 0 1px 0 rgba(255,255,255,.28),inset 0 0 0 1px rgba(255,255,255,.04),0 30px 80px rgba(0,0,0,.5),0 0 60px rgba(80,255,210,.08)}.pwa-ov.sky99 .lg98-field{background:rgba(2,8,22,.45);box-shadow:inset 0 1px 6px rgba(0,0,0,.45),0 0 0 1px rgba(200,255,240,.12)}.pwa-ov.sky99 .pwa-btn.lg98-fid{background:rgba(255,255,255,.07);border-color:rgba(200,255,240,.28)}',
    '.pwa-card.form99{animation:lg99form 1.3s cubic-bezier(.2,.8,.2,1) .35s both}.pwa-ov.melt99 .pwa-card{opacity:0;filter:blur(12px) brightness(2.4);transform:scale(1.05);transition:opacity .55s ease,filter .55s ease,transform .6s ease}',
    '@keyframes lg99form{0%{opacity:0;clip-path:inset(49% 2% 49% 2% round 30px);filter:blur(10px) brightness(2.6)}45%{opacity:1;clip-path:inset(0 0 0 0 round 30px);filter:blur(4px) brightness(1.6)}100%{opacity:1;clip-path:inset(0 0 0 0 round 30px);filter:none}}',
    '.pwa-card.shake99{animation:lg99shake .45s ease}@keyframes lg99shake{20%{transform:translateX(-9px)}40%{transform:translateX(8px)}60%{transform:translateX(-5px)}80%{transform:translateX(3px)}}',
    '.pwa-welcome{position:fixed;inset:0;z-index:2147483500;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;pointer-events:none;font-family:Heebo,system-ui,sans-serif;animation:lg99hi .9s cubic-bezier(.2,.8,.2,1) .35s both;transition:opacity 1.1s ease,transform 1.1s ease}.pwa-welcome b{font-size:38px;font-weight:700;color:#FFF7DE;text-shadow:0 0 18px rgba(255,236,170,.9),0 0 50px rgba(120,255,220,.55)}.pwa-welcome span{font-size:13px;letter-spacing:.45em;color:#E3C886;text-shadow:0 0 12px rgba(227,200,122,.7)}.pwa-welcome.out{opacity:0;transform:translateY(-14px)}',
    '@keyframes lg99hi{from{opacity:0;transform:scale(.9);filter:blur(8px)}to{opacity:1;transform:none;filter:none}}',
    '@media (prefers-reduced-motion:reduce){.pwa-card.form99,.pwa-card.shake99,.pwa-welcome{animation:none}#pwa-sky.out,.pwa-welcome,.pwa-ov.melt99 .pwa-card{transition:none;filter:none;transform:none}}'
  ].join('\n');

  // prices: alpha-engine by default (free, no key); Finnhub / Twelve Data with the owner's own key, kept on this phone only
  const PROV_LABEL = { alphaengine: 'alpha-engine (חינם, בלי מפתח)', finnhub: 'Finnhub', twelvedata: 'Twelve Data' };
  const NEEDS_KEY = { alphaengine: false, finnhub: true, twelvedata: true };
  function pricesHtml(p) {
    const prov = PROV_LABEL[p.provider] ? p.provider : '';
    const status = p.ready ? '<span class="pwa-status ok"><i></i>מחירים מ־' + esc(PROV_LABEL[prov]) + '</span>' : prov ? '<span class="pwa-status warn"><i></i>חסר מפתח ל־' + esc(PROV_LABEL[prov]) + '</span>' : '<span class="pwa-status"><i></i>אין ספק מחירים</span>';
    return '<h3 class="step-h">מחירים</h3><p>' + status + (p.lastRun ? ' · עדכון אחרון: <bdi>' + esc(stamp(p.lastRun)) + '</bdi>' : '') + (p.msg ? ' · ' + esc(p.msg) : '') + '</p>' +
      '<div class="pwa-grid"><div class="field"><label for="pwaPriceProv">מקור</label><select class="input" id="pwaPriceProv"><option value=""' + (prov ? '' : ' selected') + '>בלי מקור (שווי ידני)</option>' +
      Object.keys(PROV_LABEL).map((k) => '<option value="' + k + '"' + (k === prov ? ' selected' : '') + '>' + esc(PROV_LABEL[k]) + '</option>').join('') + '</select></div>' +
      (NEEDS_KEY[prov] ? '<div class="field"><label for="pwaPriceKey">מפתח API אישי</label><input class="input" type="password" id="pwaPriceKey" dir="ltr" autocomplete="off" spellcheck="false" placeholder="' + (p.keySet ? 'שמור מפתח · להחלפה כותבים חדש' : 'המפתח מהחשבון שלך אצל הספק') + '"></div>' : '') + '</div>' +
      '<div class="btn-row" style="margin-top:8px"><button type="button" class="btn" data-pwa="price-save">שמירה</button>' +
      (p.ready ? '<button type="button" class="btn btn-gold" data-pwa="prices-now"' + (p.busy ? ' disabled' : '') + '>' + (p.busy ? 'מעדכן…' : 'רענון מחירים עכשיו') + '</button>' : '') +
      (p.keySet ? '<button type="button" class="btn btn-ghost" data-pwa="price-clear">מחיקת המפתח</button>' : '') + '</div>' +
      '<p class="caption">' + (prov === 'alphaengine' || !prov ? 'alpha-engine: קובץ מחירים ציבורי ב־GitHub (מניות בת"א בשקלים, בארה"ב בדולרים, ושער הדולר). מתעדכן בפתיחת האפליקציה ואז כל שעה כשהיא פתוחה; שום דבר לא נשלח – רק קריאה.' : 'המפתח נשמר רק בטלפון הזה ולא נכנס לגיבוי.') +
      ' השווי בתיקים זז לפי כמות × מחיר × שער. בלי מקור – השווי לפי העדכון הידני האחרון.</p>';
  }
  function notifyHtml(n) {
    if (!n.supported) return '';
    const on = n.on && n.permission === 'granted';
    return '<h3 class="step-h">התראת יום עבודה</h3><p>' + (on ? '<span class="pwa-status ok"><i></i>פעיל</span>' : n.permission === 'denied' ? '<span class="pwa-status warn"><i></i>חסום בדפדפן</span>' : '<span class="pwa-status"><i></i>כבוי</span>') + '</p>' +
      '<div class="btn-row">' + (on ? '<button type="button" class="btn btn-ghost" data-pwa="notify-off">כיבוי</button>' : '<button type="button" class="btn" data-pwa="notify-on">הפעלת התראה</button>') + '</div>' +
      '<p class="caption">פעם ביום, כשהאפליקציה פתוחה: כמה פריטים פתוחים ביום העבודה. בלי שמות לקוחות ובלי שרת התראות.</p>';
  }

  function passkeyHtml(k) {
    if (!k.supported) return '<p class="caption">פתיחה עם Face ID / טביעת אצבע: לא זמינה בדפדפן הזה. הפתיחה בסיסמה.</p>';
    return '<h3 class="step-h">פתיחה עם Face ID / טביעת אצבע</h3><p>' + (k.enrolled ? '<span class="pwa-status ok"><i></i>מוגדר במכשיר הזה</span>' : '<span class="pwa-status"><i></i>לא מוגדר</span>') + (k.msg ? ' · ' + esc(k.msg) : '') + '</p>' +
      (k.enrolled ? '<div class="btn-row"><button type="button" class="btn btn-ghost" data-pwa="passkey-remove">הסרה</button></div>'
        : '<div class="pwa-grid"><div class="field"><label for="pwaPkPass">הסיסמה (פעם אחת, כדי לקשר אותה ל־Face ID)</label><input class="input" type="password" id="pwaPkPass" autocomplete="current-password"></div></div><div class="btn-row" style="margin-top:8px"><button type="button" class="btn" data-pwa="passkey-add">הגדרת Face ID</button></div>') +
      '<p class="caption">Face ID פותח את הסיסמה שנשמרה מוצפנת במפתח שרק המכשיר מחזיק (WebAuthn PRF). שום דבר לא נשלח לשרת. החלפת סיסמה מבטלת את ההגדרה. הסיסמה תמיד עובדת גם בלי Face ID.</p>';
  }
  // where the data lives: encrypted on this phone (default) or the owner's own Supabase project
  function dataHtml(x) {
    const sb = x.mode === 'supabase';
    let h = '<h3 class="step-h">מקום הנתונים</h3>' +
      '<div class="field"><label for="pwaMode">איפה הנתונים נשמרים</label><select class="input" id="pwaMode" data-pwa-change="mode"><option value="local"' + (sb ? '' : ' selected') + '>מקומי מוצפן (ברירת מחדל)</option><option value="supabase"' + (sb ? ' selected' : '') + '>Supabase (הפרויקט שלך)</option></select></div>';
    if (!sb && !x.editing) return h + '<p class="caption">מקומי מוצפן: הנתונים רק בטלפון הזה. Supabase: הנתונים בפרויקט Supabase שלך, זמינים מכל מכשיר שלך, עם גיבוי יומי בשרת. ההגדרה ב־docs/SETUP-he.md.</p>';
    h += '<div class="pwa-grid"><div class="field"><label for="pwaSbUrl">כתובת הפרויקט (Project URL)</label><input class="input" id="pwaSbUrl" dir="ltr" autocomplete="off" spellcheck="false" placeholder="https://abcd.supabase.co" value="' + esc(x.url || '') + '"></div>' +
      '<div class="field"><label for="pwaSbKey">מפתח ציבורי (anon / publishable)</label><input class="input" id="pwaSbKey" dir="ltr" autocomplete="off" spellcheck="false" placeholder="sb_publishable_… או eyJ…" value="' + esc(x.key || '') + '"></div></div>';
    if (!x.user) {
      h += '<div class="pwa-grid" style="margin-top:8px"><div class="field"><label for="pwaSbEmail">המייל של חשבון הבעלים ב־Supabase</label><input class="input" id="pwaSbEmail" type="email" dir="ltr" autocomplete="email" value="' + esc(x.email || '') + '"></div>' +
        (x.codeSent ? '<div class="field"><label for="pwaSbCode">הקוד שהגיע במייל</label><input class="input" id="pwaSbCode" inputmode="numeric" autocomplete="one-time-code" dir="ltr"></div>'
          : '<div class="field"><label for="pwaSbPass">הסיסמה של חשבון הבעלים ב־Supabase</label><input class="input" id="pwaSbPass" type="password" dir="ltr" autocomplete="current-password"></div>') + '</div>' +
        '<div class="btn-row" style="margin-top:8px">' + (x.codeSent ? '<button type="button" class="btn btn-gold" data-pwa="sb-verify">כניסה</button><button type="button" class="btn btn-ghost" data-pwa="sb-code">קוד חדש</button>'
          : '<button type="button" class="btn btn-gold" data-pwa="sb-pass">כניסה</button><button type="button" class="btn btn-ghost" data-pwa="sb-code">כניסה עם קוד במייל</button>') + '</div>' +
        (x.codeSent ? '' : '<p class="caption">קוד במייל עובד רק אם הוגדר SMTP משלך ב־Supabase. בלי זה נכנסים עם סיסמה.</p>');
    } else {
      h += '<p><span class="pwa-status ' + (x.online === false ? 'warn' : 'ok') + '"><i></i>' + (x.online === false ? 'אין חיבור – עובדים מהעותק המוצפן בטלפון' : 'מחובר ל־Supabase') + ' · <bdi>' + esc(x.user.email || '') + '</bdi></span>' + (x.outbox ? ' · ' + esc(String(x.outbox)) + ' שינויים ממתינים לשליחה' : '') + '</p>' +
        '<div class="btn-row"><button type="button" class="btn" data-pwa="sb-migrate-check">העבר את הנתונים המקומיים ל־Supabase</button><button type="button" class="btn btn-ghost" data-pwa="sb-signout">התנתקות</button>' +
        (x.pushSupported ? (x.push ? '<button type="button" class="btn btn-ghost" data-pwa="push-off">כיבוי התראות דחיפה</button>' : '<button type="button" class="btn btn-ghost" data-pwa="push-on">התראות דחיפה</button>') : '') + '</div>';
    }
    if (x.msg) h += '<p class="caption" role="status">' + esc(x.msg) + '</p>';
    if (x.report) h += x.report;
    if (x.needsReload) h += '<div class="btn-row"><button type="button" class="btn btn-gold" data-pwa="reload">פתיחה מחדש עם ' + (sb ? 'Supabase' : 'הנתונים המקומיים') + '</button></div>';
    return h + '<p class="caption">רק המפתח הציבורי נכנס לטלפון (לא service_role ולא sb_secret_). הכניסה עם מייל וסיסמה (הסיסמה לא נשמרת בטלפון); אסימון החידוש נשמר מוצפן בכספת. בלי רשת – קוראים מהעותק המוצפן, והשינויים נשלחים כשהרשת חוזרת.</p>';
  }
  // the migration report: before (counts) or after (per-field checksums), from migrate_core.compareLists
  function reportHtml(rep, phase) {
    const rows = (rep.lists || []).filter((l) => l.backup || l.imported).map((l) => '<tr><td>' + esc(l.list) + '</td><td>' + esc(String(l.backup)) + '</td><td>' + esc(String(l.imported)) + '</td>' +
      (phase === 'after' ? '<td class="' + (l.ok ? 'ok' : 'bad') + '">' + (l.ok ? 'תואם' : esc((l.missing.length ? l.missing.length + ' חסרים ' : '') + (l.differ.length ? 'שדות: ' + l.differ.slice(0, 4).join(', ') : ''))) + '</td>' : '') + '</tr>').join('');
    const head = '<tr><th>רשימה</th><th>בטלפון</th><th>ב־Supabase</th>' + (phase === 'after' ? '<th>בדיקה</th>' : '') + '</tr>';
    return '<table class="pwa-rep"><thead>' + head + '</thead><tbody>' + rows + '</tbody></table>' +
      (phase === 'before' ? '<p class="caption">ההעברה מעתיקה כל רשומה מהטלפון ל־Supabase (אותו מזהה – מתעדכן, לא משוכפל). שום דבר לא נמחק משום מקום. אחרי ההעברה תופיע בדיקה לכל שדה.</p><div class="btn-row"><button type="button" class="btn btn-gold" data-pwa="sb-migrate-go">העברה עכשיו</button><button type="button" class="btn btn-ghost" data-pwa="sb-migrate-cancel">ביטול</button></div>'
        : '<p class="caption">' + (rep.ok ? 'הכול תואם: כל רשומה וכל שדה זהים בשני המקומות. אפשר לעבור ל־Supabase.' : 'יש הבדלים – הנתונים המקומיים נשארו כמו שהם. לא לעבור עד שההבדלים מוסברים.') + '</p>');
  }

  // install: a button when the browser offers it (Chrome / Edge on a computer, Chrome on Android), the steps on an
  // iPhone and in browsers that install from their own menu, "מותקנת ✓" in the installed window
  function installHtml(i) {
    const label = i.desktop ? 'התקנה במחשב' : 'התקנה בטלפון';
    let h;
    if (i.standalone) h = '<p><span class="pwa-status ok"><i></i>מותקנת ✓</span> · האפליקציה פתוחה בחלון משלה' + (i.desktop ? ' (במחשב: מתפריט התחל, משולחן העבודה או מה־Dock).' : ' (מהאייקון במסך הבית).') + '</p>';
    else if (i.canPrompt) h = '<div class="btn-row"><button type="button" class="btn btn-gold" data-pwa="install">' + label + '</button></div>';
    else if (i.ios) h = '<p>באייפון ובאייפד: ב־Safari לוחצים על <b>שתף</b> ואז <b>הוספה למסך הבית</b> (בגרסאות ישנות: "הוסף למסך הבית").</p>';
    else if (i.desktop && i.browser === 'edge') h = '<p>ב־Edge: תפריט <b>⋯</b> ← <b>אפליקציות</b> ← <b>התקנת אתר זה כאפליקציה</b>.</p>';
    else if (i.desktop && i.browser === 'safari') h = '<p>ב־Safari במק (macOS 14 ומעלה): תפריט <b>קובץ</b> ← <b>הוספה ל־Dock</b>.</p>';
    else if (i.desktop && i.browser === 'firefox') h = '<p>Firefox במחשב לא מתקין אפליקציות רשת. פותחים את אותה כתובת ב־Chrome או ב־Edge ומתקינים משם.</p>';
    else if (i.desktop) h = '<p>ב־Chrome במחשב: סמל ההתקנה בצד שורת הכתובת, או תפריט <b>⋮</b> ← <b>התקנת IO Capital</b> (לפעמים תחת "העברה, שמירה ושיתוף").</p>';
    else h = '<p>ב־Chrome באנדרואיד: תפריט ⋮ ואז <b>התקנת אפליקציה</b>.</p>';
    return h + '<p class="caption">במחשב (Windows או Mac, ב־Chrome או ב־Edge) האפליקציה נפתחת בחלון משלה, עם קיצורים בלחיצה ימנית על האייקון: לקוחות, סגירת חודש, מיילים, סיכום שבועי. לכל מכשיר כספת מוצפנת משלו: מעבירים נתונים בגיבוי JSON, או עובדים מכמה מכשירים במצב Supabase.</p>';
  }

  // v9.4.2: one plain list of what works on this device now and what needs a setup step (state in, HTML out)
  // the Claude routines' last writes (from ingest_recent_runs): one line per kind, newest first
  const RUN_KIND = { mail: 'מיילים', tasks: 'משימות', meetings: 'פגישות', prospects: 'לידים', settings: 'זמני סנכרון', state: 'קריאת מצב', prices: 'מחירים',
    ledger_candidate: 'הכנסות והוצאות', summary: 'סיכומים', meeting_prep: 'הכנה לפגישה', exception: 'חריגים', report_draft: 'טיוטות דוחות' };
  function runsRow(runs, row) {
    if (runs === null || runs === undefined) return '';
    if (!Array.isArray(runs) || !runs.length) return row(false, 'שגרות Claude: עוד לא כתבו לכאן. ההקמה ב־AUTOMATION-he.md (פרויקט Supabase, טוקן קליטה וסביבת ענן לשגרות).');
    const seen = {}, parts = [];
    runs.forEach((r) => { const k = String(r && r.kind || ''); if (!k || seen[k] || k === 'state') return; seen[k] = 1; parts.push(esc(RUN_KIND[k] || k) + ' <bdi>' + esc(stamp(r.at)) + '</bdi>'); });
    const newest = runs[0] && runs[0].at ? new Date(runs[0].at).getTime() : 0;
    const fresh = newest && Date.now() - newest < 36 * 3600000;
    return row(!!fresh, 'שגרות Claude כותבות לכאן. אחרונות: ' + (parts.slice(0, 6).join(' · ') || 'קריאת מצב בלבד') + (fresh ? '' : '. לא היתה כתיבה ב־36 השעות האחרונות, כדאי לבדוק את השגרות.'));
  }
  function readinessHtml(st) {
    const g = st.google || {}, d = st.data || {}, p = st.prices || {};
    const sb = d.mode === 'supabase' && !!d.user;
    const row = (ok, txt) => '<li class="' + (ok ? 'ok' : 'todo') + '"><i aria-hidden="true">' + (ok ? '✓' : '○') + '</i><span>' + txt + '</span></li>';
    return '<h3 class="step-h">מה עובד במכשיר הזה</h3><ul class="pwa-ready">' +
      row(true, 'כספת מוצפנת, לקוחות, משימות, פגישות, דוחות, סגירת חודש, סקירות, סיכום שבועי וגיבוי JSON: עובדים בלי שום הגדרה.') +
      row(true, 'וואטסאפ ללקוחות דרך wa.me: עובד בלי חשבון. ההודעה נפתחת בוואטסאפ שלך ואתה שולח.') +
      row(!!p.ready, p.ready ? 'מחירי מניות ושווי תיקים: מתעדכנים מ־alpha-engine בפתיחה ואז כל שעה כשהאפליקציה פתוחה.' : 'מחירי מניות: לבחור מקור למטה, ב"מחירים" (alpha-engine חינם).') +
      row(!!g.connected, g.connected ? 'Gmail ויומן Google: מחוברים.' : 'Gmail ויומן Google: צריך Client ID של Google פעם אחת (הוראות ב־SETUP-he.md, סעיף 2), ואז "התחבר לגוגל".') +
      row(sb, sb ? 'Supabase: מחובר. סנכרון בין מכשירים, גיבוי יומי בשרת ומחירים מתעדכנים בשרת גם כשהטלפון סגור.' : 'סנכרון בין טלפון למחשב, גיבוי יומי בשרת, מחירים כשהטלפון סגור וכתיבה משגרות Claude: צריך פרויקט Supabase חינמי (SETUP-he.md, מסלול ב). בלי זה כל מכשיר שומר לעצמו.') +
      (sb ? runsRow(d.runs, row) : '') +
      '</ul>';
  }

  // the settings section (pure: state in, HTML out); buttons carry data-pwa, read by the shim's click handler
  function settingsHtmlFor(s) {
    const st = s || {};
    const g = st.google || {};
    const status = g.connected ? '<span class="pwa-status ok"><i></i>מחובר לגוגל' + (g.until ? ' · עד ' + esc(hhmm(g.until)) : '') + '</span>'
      : g.linked ? '<span class="pwa-status warn"><i></i>החיבור לגוגל פג – צריך להתחבר מחדש</span>' : '<span class="pwa-status"><i></i>לא מחובר לגוגל</span>';
    const idle = IDLE_CHOICES.indexOf(+st.idleMin) >= 0 ? +st.idleMin : IDLE_DEFAULT;
    const ins = st.install || {};
    return '<section class="card settings-sec" id="pwaSettings" style="margin-bottom:16px" aria-labelledby="pwaSetH">' +
      '<div class="card-head"><div><h2 id="pwaSetH">אפליקציה בטלפון</h2><p class="muted small">הנתונים נשמרים מוצפנים במכשיר הזה בלבד. Gmail ויומן Google מחוברים ישירות מהטלפון שלך, בלי Claude.</p></div></div>' + readinessHtml(st) +
      '<h3 class="step-h">חיבור לגוגל (Gmail ויומן)</h3><p>' + status + '</p>' +
      '<div class="field"><label for="pwaClientId">מזהה לקוח OAuth של Google (Client ID)</label><input class="input" id="pwaClientId" dir="ltr" autocomplete="off" spellcheck="false" placeholder="1234-abc.apps.googleusercontent.com" value="' + esc(st.clientId || '') + '"></div>' +
      '<div class="btn-row" style="margin-top:8px"><button type="button" class="btn" data-pwa="save-client">שמירת המזהה</button>' +
      (g.connected ? '<button type="button" class="btn btn-ghost" data-pwa="disconnect">התנתקות</button>' : '<button type="button" class="btn btn-gold" data-pwa="connect">' + (g.linked ? 'התחבר מחדש' : 'התחבר לגוגל') + '</button>') + '</div>' +
      '<p class="caption">הרשאות: קריאת מיילים ותוויות, יצירת טיוטות, שליחה (רק מ"שלח עכשיו" במסך האישור), קריאה ויצירה של אירועים ביומן. הכניסה תקפה כשעה, ואז מבקשים להתחבר מחדש בלחיצה. האסימון נשמר רק בזיכרון.</p>' +
      '<h3 class="step-h">סנכרון מיילים</h3><p>סנכרון אחרון: ' + (st.mailLastSync ? '<bdi>' + esc(stamp(st.mailLastSync)) + '</bdi>' : 'עדיין לא') + (st.syncMsg ? ' · ' + esc(st.syncMsg) : '') + '</p>' +
      '<div class="btn-row"><button type="button" class="btn" data-pwa="sync"' + (st.syncing ? ' disabled' : '') + '>' + (st.syncing ? 'מסנכרן…' : 'סנכרון מיילים') + '</button></div>' +
      '<p class="caption">רץ כשהאפליקציה פתוחה: בפתיחה, כל 15 דקות, ובלחיצה. קריאה בלבד – לא מוסיף תוויות, לא מעביר, לא מוחק ולא שולח. מיון לפי הכללים של האפליקציה (בלי Claude).</p>' +
      (st.mailLastScan && st.mailLastScan.at ? '<p class="caption">סריקה אחרונה: <bdi>' + esc(stamp(st.mailLastScan.at)) + '</bdi> · נוספו ' + esc(String(+st.mailLastScan.added || 0)) + ' מיילים עסקיים, דולגו ' + esc(String(+st.mailLastScan.dropped || 0)) + ' לא עסקיים</p>' : '') +
      dataHtml(st.data || {}) + pricesHtml(st.prices || {}) + notifyHtml(st.notify || {}) +
      '<h3 class="step-h">נעילה והצפנה</h3>' +
      '<div class="field"><label for="pwaIdle">נעילה אוטומטית אחרי חוסר פעילות</label><select class="input" id="pwaIdle" data-pwa-change="idle">' + IDLE_CHOICES.map((m) => '<option value="' + m + '"' + (m === idle ? ' selected' : '') + '>' + m + ' דקות</option>').join('') + '</select></div>' +
      '<div class="btn-row" style="margin-top:8px"><button type="button" class="btn" data-pwa="lock">נעל עכשיו</button><button type="button" class="btn btn-ghost" data-pwa="pass-open" aria-expanded="' + (st.passOpen ? 'true' : 'false') + '">שינוי סיסמה</button></div>' +
      (st.passOpen ? '<div class="pwa-grid" style="margin-top:10px"><div class="field"><label for="pwaOld">הסיסמה הנוכחית</label><input class="input" type="password" id="pwaOld" autocomplete="current-password"></div>' +
        '<div class="field"><label for="pwaNew1">סיסמה חדשה (8 תווים לפחות)</label><input class="input" type="password" id="pwaNew1" autocomplete="new-password"></div>' +
        '<div class="field"><label for="pwaNew2">הסיסמה החדשה שוב</label><input class="input" type="password" id="pwaNew2" autocomplete="new-password"></div>' +
        '<div class="btn-row"><button type="button" class="btn btn-gold" data-pwa="pass-save">החלפת סיסמה</button></div></div>' : '') +
      passkeyHtml(st.passkey || {}) +
      '<p class="caption">הצפנה: AES-GCM 256 עם מפתח מהסיסמה (PBKDF2-SHA256, ' + esc(String(st.iter || 310000)) + ' סבבים). את הסיסמה אי אפשר לשחזר.</p>' +
      '<h3 class="step-h">הורדות</h3><label class="pwa-row" style="min-height:48px"><input type="checkbox" data-pwa-change="share"' + (st.share ? ' checked' : '') + '> לפתוח את תפריט השיתוף של הטלפון (שמירה לקבצים, וואטסאפ, מייל) במקום הורדה רגילה</label>' +
      '<h3 class="step-h">התקנה במחשב ובטלפון</h3>' + installHtml(ins) +
      '<p>' + (st.persisted === true ? 'הדפדפן אישר שמירה קבועה של הנתונים.' : st.persisted === false ? 'השמירה הקבועה לא אושרה עדיין. התקנה למסך הבית בדרך כלל פותרת את זה.' : '') + '</p>' +
      (st.persisted === true ? '' : '<div class="btn-row"><button type="button" class="btn btn-ghost" data-pwa="persist">בקשת שמירה קבועה</button></div>') +
      '<p class="caption">גרסה ' + esc(st.build || '') + '. אין סנכרון אוטומטי עם האפליקציה ב־claude.ai: מעבירים נתונים בגיבוי JSON (למטה בעמוד).</p>' +
      '<h3 class="step-h">מחיקת הנתונים מהמכשיר</h3><p class="caption">מוחק את הכספת המוצפנת מהטלפון הזה. אי אפשר לבטל. כדאי לשמור קודם גיבוי JSON.</p>' +
      '<div class="btn-row"><button type="button" class="btn btn-danger" data-pwa="wipe-open">מחיקת כל הנתונים…</button></div></section>';
  }

  // v9.8 login: the ring with the IO logo. state: '' (resting), 'spin' (opening), 'on' (open, with a check); tap: a button that opens with Face ID
  const FACE_ID = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><path d="M9 9.5v1M15 9.5v1M12 9.5v3.5h-1M9.5 16c1.5 1.2 3.5 1.2 5 0"/></svg>';
  const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  const ring = (state, tap) => {
    const inner = '<svg viewBox="0 0 176 176" aria-hidden="true"><defs><linearGradient id="lg98g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#A88534"/><stop offset=".55" stop-color="#E3C77A"/><stop offset="1" stop-color="#C9A24A"/></linearGradient></defs><circle class="tr" cx="88" cy="88" r="80"/><circle class="ar" cx="88" cy="88" r="80"/></svg>' +
      '<span class="lg98-in-ring"><img src="icons/icon-180.png" alt="IO Capital" width="84" height="84"></span>' +
      (state === 'on' ? '<span class="lg98-ok" aria-hidden="true">✓</span>' : tap ? '<span class="lg98-fid-badge" aria-hidden="true">' + FACE_ID + '</span>' : '');
    const cls = 'lg98-ring' + (state ? ' ' + state : '');
    return tap ? '<button type="button" class="' + cls + '" data-pwa="passkey-unlock" aria-label="פתיחה עם Face ID">' + inner + '</button>' : '<div class="' + cls + '">' + inner + '</div>';
  };
  const login = (state, title, sub, body, tap) => '<div class="lg98">' + ring(state, tap) + '<h1 id="pwaTitle">' + esc(title) + '</h1>' + (sub ? '<p class="lg98-sub">' + sub + '</p>' : '') + body + '</div>';
  const brand = (title) => '<div class="pwa-brand"><img src="icons/icon-180.png" alt="" width="64" height="64"><div><h1 id="pwaTitle">IO Capital</h1><div class="pwa-tag">PLAN • INVEST • GROW</div></div></div>' + (title ? '<h2>' + esc(title) + '</h2>' : '');
  const SCREENS = {
    loading: () => '<div class="pwa-splash"><img src="icons/icon-180.png" alt="" width="112" height="112"><h1 id="pwaTitle">IO Capital</h1><div class="pwa-tag">PLAN • INVEST • GROW</div><div class="pwa-dots" role="status" aria-label="טוען"><i></i><i></i><i></i></div></div>',
    busy: (o) => login(o.done ? 'on' : 'spin', 'IO Capital', '<span role="status">' + esc(o.text || 'רגע…') + '</span>', ''),
    setup: (o) => login('', 'ברוכים הבאים', '<b>IO Capital</b> · יוצרים כניסה מאובטחת', '<p>הנתונים של האפליקציה יישמרו <b>מוצפנים בטלפון הזה בלבד</b>. בחרו סיסמה – רק איתה אפשר לפתוח אותם.</p>' +
      '<div class="pwa-note">אין שחזור לסיסמה. אם תשכחו אותה, הדרך היחידה חזרה היא מחיקה ושחזור מגיבוי JSON.</div>' +
      '<form data-pwa-form="setup" novalidate><label for="pwaP1">סיסמה (8 תווים לפחות)</label><input class="pwa-in" type="password" id="pwaP1" autocomplete="new-password" required>' +
      '<label for="pwaP2">הסיסמה שוב</label><input class="pwa-in" type="password" id="pwaP2" autocomplete="new-password" required>' +
      '<label class="pwa-row"><input type="checkbox" id="pwaShow"> הצגת הסיסמה</label>' +
      (o.err ? '<div class="pwa-err" role="alert">' + esc(o.err) + '</div>' : '') +
      '<button class="pwa-btn gold" type="submit">יצירת כספת והמשך</button></form>' + '<div class="lg98-dots" aria-hidden="true"><i class="on"></i><i></i><i></i></div>'),
    unlock: (o) => login('', 'ברוך שובך', '<b>IO Capital</b> · כניסה למרחב שלך',
      '<form data-pwa-form="unlock" novalidate><label for="pwaPass">סיסמה</label>' +
      '<div class="lg98-field"><input class="pwa-in" type="password" id="pwaPass" autocomplete="current-password" placeholder="הסיסמה שלך" required>' +
      '<button class="lg98-go" type="submit" aria-label="פתיחה">' + ARROW + '</button></div>' +
      (o.err ? '<div class="pwa-err" role="alert">' + esc(o.err) + '</div>' : '') +
      (!o.passkey && o.pkCan ? '<label class="pwa-row"><input type="checkbox" id="pwaPkWant" checked> להפעיל Face ID אחרי הכניסה</label>' : '') + '</form>' +
      (o.passkey ? '<div class="lg98-or">או</div><button class="pwa-btn lg98-fid" type="button" data-pwa="passkey-unlock">' + FACE_ID + '<span>כניסה עם Face ID</span></button>' : '') +
      '<button class="pwa-link" type="button" data-pwa="forgot">שכחתי את הסיסמה</button>', !!o.passkey),
    // v9.8: right after a passphrase unlock, one tap sets up Face ID for the next time (the tap is needed for WebAuthn)
    pkoffer: (o) => login('on', 'להפעיל Face ID?', 'בפעם הבאה נכנסים במבט, בלי להקליד סיסמה.',
      (o.err ? '<div class="pwa-err" role="alert">' + esc(o.err) + '</div>' : '') +
      '<button class="pwa-btn gold lg98-fid" type="button" data-pwa="pk-offer-yes">' + FACE_ID + '<span>הפעלת Face ID</span></button>' +
      '<button class="pwa-link" type="button" data-pwa="pk-offer-no">לא עכשיו</button>'),
    // Supabase mode, after the vault opened, when the saved sign-in no longer works
    sbsignin: (o) => brand('כניסה ל־Supabase') +
      '<p>הנתונים נשמרים בפרויקט Supabase שלך. כדי להמשיך, נכנסים עם המייל והסיסמה של חשבון הבעלים.</p>' +
      '<form data-pwa-form="sb-signin" novalidate><label for="pwaSbE">מייל</label><input class="pwa-in" type="email" id="pwaSbE" dir="ltr" autocomplete="email" value="' + esc(o.email || '') + '">' +
      (o.codeSent ? '<label for="pwaSbC">הקוד מהמייל</label><input class="pwa-in" id="pwaSbC" inputmode="numeric" autocomplete="one-time-code" dir="ltr">'
        : '<label for="pwaSbP">סיסמה</label><input class="pwa-in" type="password" id="pwaSbP" dir="ltr" autocomplete="current-password">') +
      (o.err ? '<div class="pwa-err" role="alert">' + esc(o.err) + '</div>' : '') +
      '<button class="pwa-btn gold" type="submit">כניסה</button></form>' +
      (o.codeSent ? '' : '<button class="pwa-link" type="button" data-pwa="sb-signin-code">כניסה עם קוד במייל (רק עם SMTP משלך)</button>') +
      '<button class="pwa-link" type="button" data-pwa="sb-to-local">לחזור לנתונים המקומיים</button>',
    forgot: (o) => brand('שכחתי את הסיסמה') +
      '<p>את הסיסמה <b>אי אפשר לשחזר</b>: הנתונים בטלפון מוצפנים בה, ואין ממנה עותק בשום מקום – לא אצלנו, לא בגוגל ולא ב־Claude.</p>' +
      '<p>מה אפשר לעשות: למחוק את הכספת מהטלפון, ליצור סיסמה חדשה ולשחזר מגיבוי JSON (מהאפליקציה ב־claude.ai: הגדרות ← "גיבוי מלא (JSON)", או מגיבוי ששמרתם מהטלפון).</p>' +
      '<div class="pwa-note">המחיקה מוחקת את כל מה שנשמר בטלפון מאז הגיבוי האחרון. אי אפשר לבטל.</div>' +
      '<form data-pwa-form="wipe" novalidate><label for="pwaWipe">כדי לאשר, הקלידו: מחיקה</label><input class="pwa-in" id="pwaWipe" autocomplete="off">' +
      (o.err ? '<div class="pwa-err" role="alert">' + esc(o.err) + '</div>' : '') +
      '<button class="pwa-btn danger" type="submit">מחיקה ושחזור מגיבוי</button></form>' +
      (o.back === false ? '' : '<button class="pwa-btn" type="button" data-pwa="back-unlock">חזרה</button>'),
    restore: (o) => brand('להעביר את הנתונים?') +
      '<p>אם יש לכם נתונים באפליקציה ב־claude.ai, אפשר להעביר אותם עכשיו:</p>' +
      '<ol class="pwa-steps"><li>באפליקציה ב־claude.ai: הגדרות ← <b>גיבוי מלא (JSON)</b>, ושמירת הקובץ.</li><li>כאן: <b>בחירת קובץ גיבוי</b>, בדיקת הסיכום, ואז <b>שחזור</b>.</li></ol>' +
      '<label class="pwa-btn" for="pwaFile">בחירת קובץ גיבוי…</label><input type="file" id="pwaFile" accept=".json,application/json,text/plain" style="position:absolute;width:1px;height:1px;opacity:0">' +
      '<div id="pwaRestoreSum" aria-live="polite" style="margin-top:12px">' + (o.summary || '') + '</div>' +
      (o.err ? '<div class="pwa-err" role="alert">' + esc(o.err) + '</div>' : '') +
      (o.ready ? '<button class="pwa-btn gold" type="button" data-pwa="restore-go">שחזור</button>' : '') +
      '<button class="pwa-btn" type="button" data-pwa="restore-skip">' + (o.ready ? 'ביטול' : 'להתחיל בלי נתונים') + '</button>',
    restored: (o) => brand('הנתונים הועברו') + '<p>' + esc(o.text || '') + '</p><button class="pwa-btn gold" type="button" data-pwa="restore-skip">המשך לאפליקציה</button>'
  };

  const LOGIN_SCREENS = ['unlock', 'setup', 'busy', 'pkoffer'];
  IOP.UI = { esc, CSS, LOGIN_SCREENS, settingsHtmlFor, SCREENS, IDLE_CHOICES, IDLE_DEFAULT, hhmm, stamp, reportHtml, dataHtml, pricesHtml, passkeyHtml, installHtml };
})(typeof globalThis !== 'undefined' ? globalThis : window);

/* ---- aurora.js ---- */
/* IO Capital PWA · v9.9 the login sky: a living aurora over dark peaks and a still lake, drawn on one canvas behind the login
   card. It opens in a burst of light that settles into calm green and teal curtains while the card forms out of the light;
   a wrong passphrase turns the sky red for a moment; a good one (passphrase or Face ID) breaks the card into sparks, floods the
   sky with colour and a white bloom, says "ברוך שובך", and then the whole sky melts away into the app behind it.
   Nothing here reads or sends anything; it only draws. Phones: at most 30 frames a second, at most 1.5× pixels, a cheap glow
   from a small copy, it stops while the page is hidden, and with "reduce motion" it draws still frames only.
   Without canvas it does nothing and the space picture behind the card stays. */
(function (G) {
  'use strict';
  const IOP = G.IOP = G.IOP || {};
  const doc = G.document;
  // four curtains each: [r, g, b]
  const MOODS = {
    calm: [[60, 255, 190], [40, 210, 230], [120, 255, 170], [150, 110, 255]],
    error: [[255, 84, 70], [255, 140, 60], [255, 60, 110], [255, 170, 90]],
    success: [[255, 120, 220], [90, 230, 255], [130, 255, 160], [255, 214, 130]]
  };
  const now = () => (G.performance && G.performance.now ? G.performance.now() : Date.now());
  let cv = null, cx = null, sm = null, smx = null, raf = 0, last = 0, t0 = 0, W = 0, H = 0, dpr = 1, running = false, still = false;
  let pal = MOODS.success.map((c) => c.slice()), target = MOODS.calm, moodUntil = 0, boost = 1, flash = 0.55, wonAt = 0, fadeTimer = 0;
  let stars = [], peaks = [], sprites = {}, parts = [], meteor = null, note = null;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const reduce = () => !!(G.matchMedia && G.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const canDraw = () => !!(doc && doc.createElement && G.requestAnimationFrame && (function () { try { const c = doc.createElement('canvas'); return !!(c && c.getContext && c.getContext('2d')); } catch (e) { return false; } })());
  const rgb = (c, a) => 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + (a == null ? 1 : a) + ')';

  // one ray of light: bright near its top, fading down; tinted per curtain and added with "lighter"
  function strip() {
    const s = doc.createElement('canvas'); s.width = 4; s.height = 256;
    const g = s.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.08, 'rgba(255,255,255,.95)'); gr.addColorStop(0.3, 'rgba(255,255,255,.55)'); gr.addColorStop(0.7, 'rgba(255,255,255,.14)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256); return s;
  }
  function tint(c) {
    const s = doc.createElement('canvas'); s.width = 4; s.height = 256; const g = s.getContext('2d');
    g.drawImage(sprites.base, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = rgb(c); g.fillRect(0, 0, 4, 256); return s;
  }
  function size() {
    dpr = Math.min(1.5, G.devicePixelRatio || 1); W = G.innerWidth || 390; H = G.innerHeight || 844;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sm.width = Math.max(8, Math.round(W / 7)); sm.height = Math.max(8, Math.round(H / 7));
    stars = []; for (let i = 0; i < Math.round(W * H / 1500); i++) stars.push({ x: Math.random() * W, y: Math.random() * H * 0.7, r: Math.random() < 0.05 ? 1.6 : Math.random() < 0.3 ? 1 : 0.6, p: Math.random() * 6.28, s: rnd(0.6, 1.8) });
    // a low row of sharp peaks, like a far range, with a nearer darker one
    peaks = [0, 1].map((j) => { const pts = [], n = 14 + j * 6; for (let i = 0; i <= n; i++) pts.push([i / n + rnd(-0.015, 0.015), (i % 2 ? rnd(0.55, 1) : rnd(0.15, 0.45)) * (j ? 0.75 : 1)]); return pts; });
  }
  const horizon = () => H * 0.76;
  function sky(t) {
    const hz = horizon();
    const bg = cx.createLinearGradient(0, 0, 0, hz); bg.addColorStop(0, '#01030B'); bg.addColorStop(0.55, '#04102A'); bg.addColorStop(1, '#0A1E3E');
    cx.globalCompositeOperation = 'source-over'; cx.globalAlpha = 1; cx.fillStyle = bg; cx.fillRect(0, 0, W, hz);
    cx.fillStyle = '#E4ECFF';
    stars.forEach((s) => { cx.globalAlpha = 0.25 + 0.6 * Math.abs(Math.sin(t * 0.0011 * s.s + s.p)); cx.fillRect(s.x, s.y, s.r, s.r); });
    // the curtains: rays across the width, their tops on a slow wave, brighter in drifting streaks
    const key = pal.map((c) => c.map((v) => Math.round(v / 4)).join(',')).join('|');
    if (key !== sprites.key) { sprites.key = key; sprites.tints = pal.map(tint); }
    cx.globalCompositeOperation = 'lighter';
    const step = Math.max(3, Math.round(W / 120)), lift = 1 + boost * 0.9;
    for (let b = 0; b < 4; b++) {
      const base = hz * (0.05 + b * 0.075), amp = hz * (0.05 + b * 0.02), sp = 0.00016 + b * 0.00005, len = hz * (0.5 - b * 0.05) * lift;
      for (let x = -step; x < W + step; x += step) {
        const u = x / W, ph = t * sp;
        const top = base + amp * (Math.sin(u * (2.6 + b) + ph * 6) * 0.65 + Math.sin(u * (7.1 - b) - ph * 9) * 0.35) - boost * hz * 0.04;
        const streak = 0.5 + 0.5 * Math.sin(x * 0.29 + ph * 22 + b * 1.7) * Math.sin(x * 0.083 - ph * 11);
        const env = 0.35 + 0.65 * Math.max(0, Math.sin(u * (3.3 + b * 1.4) + ph * 7 + b * 2.1));
        const a = Math.min(0.62, (0.05 + 0.2 * streak * env) * (1 + boost * 2.2));
        const h = len * (0.55 + 0.45 * streak);
        cx.globalAlpha = a; cx.drawImage(sprites.tints[b], x, top, step + 1.2, Math.max(24, h));
      }
    }
    // a cheap glow: a tiny copy of the sky added back, scaled up (soft, like a bloom)
    smx.globalCompositeOperation = 'source-over'; smx.globalAlpha = 1; smx.clearRect(0, 0, sm.width, sm.height); smx.drawImage(cv, 0, 0, sm.width, sm.height);
    cx.globalAlpha = Math.min(0.95, 0.45 + boost * 0.5); cx.drawImage(sm, 0, 0, W, hz + 20);
    cx.globalAlpha = 1;
    if (meteor) { const m = meteor, k = (t - m.t) / 800; if (k > 1) meteor = null; else { const g = cx.createLinearGradient(m.x + m.dx * (k - 0.18), m.y + m.dy * (k - 0.18), m.x + m.dx * k, m.y + m.dy * k); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,' + (0.9 * (1 - k)) + ')'); cx.strokeStyle = g; cx.lineWidth = 1.6; cx.beginPath(); cx.moveTo(m.x + m.dx * (k - 0.18), m.y + m.dy * (k - 0.18)); cx.lineTo(m.x + m.dx * k, m.y + m.dy * k); cx.stroke(); } }
    else if (!still && Math.random() < 0.004) meteor = { t, x: rnd(W * 0.4, W * 1.1), y: rnd(0, hz * 0.25), dx: -rnd(W * 0.35, W * 0.7), dy: rnd(hz * 0.12, hz * 0.25) };
    // the peaks, dark against the light, with a faint rim where the aurora catches them
    cx.globalCompositeOperation = 'source-over';
    peaks.forEach((pts, j) => {
      const hgt = H * (j ? 0.055 : 0.085);
      cx.fillStyle = j ? '#01040C' : '#040B1C'; cx.beginPath(); cx.moveTo(0, hz);
      pts.forEach((p) => cx.lineTo(p[0] * W, hz - p[1] * hgt)); cx.lineTo(W, hz); cx.closePath(); cx.fill();
      if (!j) { cx.strokeStyle = rgb(pal[0], Math.min(1, 0.18 + boost * 0.25)); cx.lineWidth = 1; cx.beginPath(); pts.forEach((p, i) => (i ? cx.lineTo(p[0] * W, hz - p[1] * hgt) : cx.moveTo(p[0] * W, hz - p[1] * hgt))); cx.stroke(); }
    });
  }
  function lake() {
    const hz = horizon(), lh = H - hz;
    cx.save(); cx.globalAlpha = 0.42; cx.translate(0, hz * 2); cx.scale(1, -1);
    cx.drawImage(cv, 0, Math.max(0, (hz - lh) * dpr), W * dpr, lh * dpr, 0, hz - lh, W, lh); cx.restore();
    const w = cx.createLinearGradient(0, hz, 0, H); w.addColorStop(0, 'rgba(4,12,30,.15)'); w.addColorStop(1, 'rgba(1,4,12,.92)');
    cx.fillStyle = w; cx.fillRect(0, hz, W, lh);
    cx.fillStyle = 'rgba(190,230,255,.07)'; for (let y = hz + 3; y < H; y += 6) cx.fillRect(0, y, W, 1);
  }
  function sparks(t) {
    if (!parts.length) return;
    cx.globalCompositeOperation = 'lighter';
    parts = parts.filter((p) => {
      if (t < p.t0) return true;
      const k = Math.min(1, (t - p.t0) / p.d); if (k >= 1) return false;
      const e = p.burst ? 1 - Math.pow(1 - k, 2) : 1 - Math.pow(1 - k, 3), x = p.x0 + (p.x1 - p.x0) * e, y = p.y0 + (p.y1 - p.y0) * e;
      const tw = 0.6 + 0.4 * Math.sin(t * 0.03 + p.ph);
      cx.globalAlpha = Math.max(0, Math.min(1, (p.burst ? 1 - k : Math.min(1, k * 1.8) * (1 - k * 0.5)) * tw)); cx.fillStyle = p.c; cx.fillRect(x - p.s / 2, y - p.s / 2, p.s, p.s); return true;
    });
    cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over';
  }
  function frame(t) {
    raf = 0; if (!running) return;
    if (doc.hidden) { raf = G.requestAnimationFrame(frame); return; }
    if (t - last < 33) { raf = G.requestAnimationFrame(frame); return; } // about 30 frames a second
    last = t;
    if (moodUntil && t > moodUntil) { target = MOODS.calm; moodUntil = 0; }
    const ease = wonAt ? 0.14 : 0.05;
    pal = pal.map((c, i) => c.map((v, j) => v + (target[i][j] - v) * ease));
    boost += ((wonAt ? 1.25 : 0) - boost) * (wonAt ? 0.12 : 0.03);
    if (wonAt) { const k = (t - wonAt) / 1000; flash = k < 0.35 ? Math.max(0, k) / 0.35 * 0.85 : Math.max(0, 0.85 - (k - 0.35) * 0.9); } else flash *= 0.94;
    sky(t - t0); lake(); sparks(t);
    if (flash > 0.01) { cx.globalCompositeOperation = 'source-over'; cx.globalAlpha = Math.min(1, flash); cx.fillStyle = '#FFFFFF'; cx.fillRect(0, 0, W, H); cx.globalAlpha = 1; }
    if (!still) raf = G.requestAnimationFrame(frame);
  }
  // sparks that fly in from the sky to the card's edge, so the card "forms out of the light"
  function gather(el) {
    if (!el || !el.getBoundingClientRect || still) return;
    const r = el.getBoundingClientRect(), n0 = now();
    for (let i = 0; i < 220; i++) {
      const side = i % 4, f = Math.random(), x1 = side < 2 ? r.left + f * r.width : (side === 2 ? r.left : r.right), y1 = side < 2 ? (side === 0 ? r.top : r.bottom) : r.top + f * r.height;
      parts.push({ x0: rnd(0, W), y0: rnd(0, horizon() * 0.55), x1, y1, t0: n0 + rnd(0, 420), d: rnd(700, 1150), s: Math.random() < 0.2 ? 2.4 : 1.5, ph: rnd(0, 6.28), c: rgb(i % 5 ? pal[i % 4] : [255, 255, 255]) });
    }
  }
  // the card breaks into sparks that rise into the sky
  function shatter(el) {
    if (!el || !el.getBoundingClientRect || still) return;
    const r = el.getBoundingClientRect(), n0 = now(), cols = MOODS.success.concat([[255, 255, 255]]);
    for (let i = 0; i < 420; i++) {
      const x0 = r.left + Math.random() * r.width, y0 = r.top + Math.random() * r.height;
      parts.push({ x0, y0, x1: x0 + rnd(-70, 70), y1: y0 - rnd(120, Math.max(200, r.top + 120)), t0: n0 + (y0 - r.top) / Math.max(1, r.height) * 260, d: rnd(900, 1500), s: Math.random() < 0.25 ? 2.6 : 1.6, ph: rnd(0, 6.28), c: rgb(cols[i % cols.length]), burst: true });
    }
  }
  function start() {
    if (running) return true;
    if (!canDraw()) return false;
    cv = doc.getElementById('pwa-sky');
    if (!cv) { cv = doc.createElement('canvas'); cv.id = 'pwa-sky'; cv.setAttribute('aria-hidden', 'true'); doc.body.appendChild(cv); }
    cv.className = ''; cx = cv.getContext('2d'); sm = doc.createElement('canvas'); smx = sm.getContext('2d');
    sprites = { base: strip(), key: '' }; still = reduce(); running = true; t0 = now(); wonAt = 0; moodUntil = 0; parts = []; fadeTimer = 0;
    // it opens in a burst of colour that settles into the calm curtains (still frames start calm)
    pal = (still ? MOODS.calm : MOODS.success).map((c) => c.slice()); target = MOODS.calm; boost = still ? 0 : 1; flash = still ? 0 : 0.55;
    size(); if (!start.bound) { start.bound = true; G.addEventListener('resize', () => { if (running) { size(); if (still) frame(now() + 99); } }); }
    if (still) { last = -99; frame(now()); } else raf = G.requestAnimationFrame(frame);
    return true;
  }
  function stop(fade) {
    if (!cv) return;
    const done = () => { running = false; if (raf) G.cancelAnimationFrame(raf); raf = 0; parts = []; wonAt = 0; if (cv && cv.parentNode) cv.parentNode.removeChild(cv); cv = null; if (note && note.parentNode) note.parentNode.removeChild(note); note = null; fadeTimer = 0; };
    if (!fade || still) { done(); return; }
    if (fadeTimer) return;
    // after a good sign-in the sky first shows its burst, then the whole of it melts away into the app behind
    const wait = wonAt ? Math.max(0, wonAt + 1250 - now()) : 0;
    fadeTimer = G.setTimeout(() => { if (cv) cv.className = 'out'; if (note) note.className = 'pwa-welcome out'; G.setTimeout(done, 1300); }, wait) || 1;
  }
  // moods: 'form' gathers the card out of light; 'error' turns the sky red for a moment; 'success' (see the top)
  function mood(m, el) {
    if (!running) return;
    if (m === 'error') { target = MOODS.error; moodUntil = now() + 1700; flash = still ? 0 : 0.12; }
    if (m === 'form') gather(el);
    if (m === 'success') {
      target = MOODS.success; moodUntil = 0; wonAt = now(); shatter(el);
      if (doc.createElement && !note) { note = doc.createElement('div'); note.className = 'pwa-welcome'; note.setAttribute('role', 'status'); note.innerHTML = '<b>ברוך שובך</b><span>IO CAPITAL</span>'; doc.body.appendChild(note); }
    }
    if (still) frame(now() + 99);
  }
  IOP.aurora = { start, stop, mood, running: () => running, MOODS };
})(typeof globalThis !== 'undefined' ? globalThis : window);

/* ---- shim.js ---- */
/* IO Capital PWA · glue: defines window.claude = { use(name) } before the app script runs, outside claude.ai only,
   shows the lock / first-run screens, loads the app (app.js) after the vault is unlocked, auto-locks when idle,
   registers the service worker and the install prompt (phone and computer), and opens the screen a shortcut asks for. Loaded after shared.js (the backend's shared modules), vault.js,
   passkey.js, supabase.js, google.js, mailsync.js, prices.js and ui.js; config.js (optional) gives build-time defaults. */
(function (G) {
  'use strict';
  const IOP = G.IOP;
  const doc = G.document;
  if (!IOP || !doc) return;
  // inside claude.ai the host already provides claude.use: leave everything alone
  if (typeof G.claude !== 'undefined' && G.claude && typeof G.claude.use === 'function' && !G.claude.__ioPwa) return;
  const UI = IOP.UI;
  const BUILD = IOP.BUILD || 'dev';
  const CFG_KEY = 'io_pwa_cfg';
  const CONF = IOP.CONFIG || {};
  const DEF_CFG = { cfgV: 2, clientId: '', idleMin: 5, share: false, googleLinked: false, installDismissed: false, priceProvider: 'alphaengine', priceKey: '', notify: false,
    dataMode: 'local', sbUrl: String(CONF.supabaseUrl || ''), sbKey: String(CONF.supabaseAnonKey || ''), sbEmail: '', push: false };
  const cfg = () => {
    let stored = {};
    try { stored = JSON.parse(G.localStorage.getItem(CFG_KEY) || '{}') || {}; } catch (e) { stored = {}; }
    // settings saved before version 2: alpha-engine becomes the price source when none was chosen, auto-lock 10 -> 5 minutes
    if (Object.keys(stored).length && !stored.cfgV) {
      if (!stored.priceProvider) stored.priceProvider = 'alphaengine';
      if (+stored.idleMin === 10) stored.idleMin = 5;
      stored.cfgV = 2;
      try { G.localStorage.setItem(CFG_KEY, JSON.stringify(stored)); } catch (e) { /* private mode */ }
    }
    return Object.assign({}, DEF_CFG, stored);
  };
  const saveCfg = (patch) => { const c = Object.assign(cfg(), patch); try { G.localStorage.setItem(CFG_KEY, JSON.stringify(c)); } catch (e) { /* private mode */ } return c; };
  const $ = (s) => doc.querySelector(s);
  const app = () => G.ioApp || null;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const isHidden = () => doc.visibilityState === 'hidden';
  const loadScript = (src) => new Promise((res, rej) => { const s = doc.createElement('script'); s.src = src; s.async = true; s.onload = () => res(); s.onerror = () => rej(new Error('load failed: ' + src)); doc.head.appendChild(s); });

  /* ---------- capabilities ---------- */
  const vault = IOP.createVault();
  const localDb = IOP.createDb(vault);
  const passkey = IOP.createPasskey ? IOP.createPasskey({ vault }) : null;
  // data location: the local vault (default) or the owner's Supabase project (chosen in settings; takes effect after a reload)
  let sb = null, sbDb = null;
  const sbConfigured = () => cfg().dataMode === 'supabase' && !IOP.SupabaseLib.checkConfig(cfg().sbUrl, cfg().sbKey);
  const db = { collection: (p) => (sbDb || localDb).collection(p), doc: (p) => (sbDb || localDb).doc(p), onChange: (cb) => (sbDb || localDb).onChange(cb) };
  const gate = IOP.createSendGate();
  const auth = IOP.createAuth({ cfg, loadScript });
  const mcp = IOP.createMcp({ auth, gate, onReauth: () => showReauth(), isVisible: () => !isHidden() });
  // prices: alpha-engine by default (no key); or the owner's own Finnhub / Twelve Data key (kept in this phone's localStorage only)
  const prices = IOP.createPrices({ cfg, getCalc: () => (app() || {}).Calc });
  IOP.prices = prices;
  if (mcp._servers) mcp._servers.Prices = prices.server;
  const user = {
    id: async () => vault.uid(),
    async name() { try { const uid = await vault.uid(); const s = await vault.get('data/users/' + uid + '/settings'); return (s && String(s.ownerName || '').trim()) || 'בעלים'; } catch (e) { return 'בעלים'; } },
    async whoami() { return { id: await vault.uid(), name: await user.name() }; }
  };
  user.displayName = user.name;
  const downloads = {
    // the app calls save({ filename, data: Blob }); save(name, blobOrText, mime) also works
    async save(a, b, c) {
      let filename, data, mime;
      if (a && typeof a === 'object' && !(typeof Blob !== 'undefined' && a instanceof Blob)) { filename = a.filename || a.name; data = a.data != null ? a.data : a.content; mime = a.mimeType || a.type; } else { filename = a; data = b; mime = c; }
      filename = String(filename || 'IO-Capital').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 120);
      const blob = data instanceof Blob ? data : new Blob([data == null ? '' : data], { type: mime || 'application/octet-stream' });
      const nav = G.navigator;
      if (cfg().share && nav && typeof nav.share === 'function' && typeof nav.canShare === 'function' && typeof File === 'function') {
        const f = new File([blob], filename, { type: blob.type || mime || 'application/octet-stream' });
        if (nav.canShare({ files: [f] })) {
          try { await nav.share({ files: [f], title: filename }); return { shared: true }; }
          catch (e) { if (e && e.name === 'AbortError') throw { code: 'declined', message: 'בוטל' }; /* no user activation left: fall back to a download */ }
        }
      }
      const url = URL.createObjectURL(blob);
      const el = doc.createElement('a'); el.href = url; el.download = filename; el.rel = 'noopener'; el.style.display = 'none';
      doc.body.appendChild(el); el.click(); el.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      return { saved: true };
    }
  };
  IOP.noPlainStorage = true; // read by the PWA build of the app: never fall back to unencrypted localStorage
  G.claude = {
    __ioPwa: true,
    async use(name) {
      if ((name === 'db' || name === 'user') && !vault.unlocked) throw { code: 'locked', message: 'locked' };
      return { db, user, mcp, downloads }[name] || null; // 'sample' (Claude) is not available in the phone app
    }
  };

  /* ---------- toasts and bars ---------- */
  let toastT = null;
  function toast(msg) {
    let t = $('#pwa-toast');
    if (!t) { t = doc.createElement('div'); t.id = 'pwa-toast'; t.className = 'pwa-toast'; t.setAttribute('role', 'status'); doc.body.appendChild(t); }
    t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 4500);
  }
  function bar(id, cls, html) {
    let b = doc.getElementById(id);
    if (!html) { if (b) b.remove(); return null; }
    if (!b) { b = doc.createElement('div'); b.id = id; doc.body.appendChild(b); }
    b.className = 'pwa-bar ' + cls; b.innerHTML = html; return b;
  }
  let reauthShown = false;
  function showReauth() {
    if (reauthShown || !booted) return; reauthShown = true;
    bar('pwa-reauth', 'top', '<span class="t">החיבור לגוגל פג (כך זה בגוגל: כשעה לכל כניסה).</span><button type="button" class="gold" data-pwa="connect">התחבר מחדש</button><button type="button" data-pwa="reauth-close" aria-label="סגירה">✕</button>');
  }
  const hideReauth = () => { reauthShown = false; bar('pwa-reauth', '', ''); };

  /* ---------- overlay screens ---------- */
  let screen = '', screenOpts = {};
  function show(name, opts) {
    screen = name; screenOpts = opts || {};
    if (name === 'unlock') screenOpts.pkCan = !!passkey && pkSupported && !pkEnrolled;
    let ov = $('#pwa-lock');
    if (!ov) { ov = doc.createElement('div'); ov.id = 'pwa-lock'; ov.className = 'pwa-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-labelledby', 'pwaTitle'); doc.body.appendChild(ov); }
    ov.hidden = false;
    const login98 = (UI.LOGIN_SCREENS || []).indexOf(name) >= 0;
    if (ov.classList) ov.classList[login98 ? 'add' : 'remove']('sp99'); // v9.9: the space background on the login screens
    // v9.9: the living aurora behind the login screens (aurora.js); the card forms out of its light the first time
    const sky = IOP.aurora, fresh = login98 && sky && !sky.running() && sky.start();
    if (!login98 && sky && sky.running()) sky.stop(false);
    if (!login98 && ov.classList) ov.classList.remove('melt99');
    const skyOn = login98 && sky && sky.running();
    if (ov.classList) ov.classList[skyOn ? 'add' : 'remove']('sky99');
    ov.innerHTML = '<div class="pwa-card' + (login98 ? ' lg98c' : '') + (fresh ? ' form99' : '') + (skyOn && screenOpts.err ? ' shake99' : '') + '">' + UI.SCREENS[name](screenOpts) + '</div>';
    if (fresh) sky.mood('form', ov.querySelector('.pwa-card'));
    if (skyOn && screenOpts.err) sky.mood('error');
    const f = ov.querySelector('input:not([type=checkbox]):not([type=file])'); if (f) setTimeout(() => f.focus(), 30);
    const main = $('#main'); if (main) main.setAttribute('aria-hidden', 'true');
  }
  // v9.9: a good sign-in: the card breaks into light and the whole login screen melts into the app (aurora.js does the sky)
  function skyWon() {
    const ov = $('#pwa-lock'); if (!IOP.aurora || !IOP.aurora.running() || !ov) return;
    IOP.aurora.mood('success', ov.querySelector('.pwa-card'));
    if (ov.classList) ov.classList.add('melt99');
  }
  function hide() { const ov = $('#pwa-lock'); if (ov) { ov.hidden = true; ov.innerHTML = ''; } if (IOP.aurora && IOP.aurora.running()) IOP.aurora.stop(true); screen = ''; const main = $('#main'); if (main) main.removeAttribute('aria-hidden'); }

  /* ---------- the app ---------- */
  let booted = false, firstRun = false, restoreText = '', pkEnrolled = false, pkHeld = '';
  // after the vault opened: in Supabase mode, sign in again with the saved (encrypted) refresh token, else ask for a code
  async function openData() {
    if (!sbConfigured()) { loadApp(); return; }
    show('busy', { text: 'מתחבר ל־Supabase…' });
    try { sb = IOP.createSupabase({ url: cfg().sbUrl, anonKey: cfg().sbKey, vault, onAuthLost: () => toast('החיבור ל־Supabase פג. בהגדרות ← "מקום הנתונים" מתחברים שוב.') }); }
    catch (e) { saveCfg({ dataMode: 'local' }); toast(e.message || 'הגדרות Supabase לא תקינות – חוזרים לנתונים המקומיים'); loadApp(); return; }
    try {
      const u = await sb.auth.restore();
      if (!u) { show('sbsignin', { email: cfg().sbEmail }); return; }
    } catch (e) {
      if (e && e.code === 'offline') { sbDb = sb.db; toast('אין חיבור – הנתונים מהעותק המוצפן בטלפון. שינויים יישלחו כשהרשת תחזור.'); loadApp(); return; }
      show('sbsignin', { email: cfg().sbEmail, err: e.message }); return;
    }
    sbDb = sb.db; loadApp();
  }
  const mailSync = IOP.createMailSync({ getApp: app, auth, isHidden, onDone: () => rerenderSettings() });
  async function loadApp() {
    show('busy', { text: 'פותח את הנתונים…' });
    await loadScript('app.js?v=' + encodeURIComponent(BUILD));
    const t0 = Date.now();
    while (Date.now() - t0 < 30000) { const A = app(); if (A && A.Storage && (A.Storage.mode === 'cloud' || A.Storage.cloudFailed)) break; await sleep(80); }
    const A = app();
    booted = true;
    if (!A || A.Storage.mode !== 'cloud') { hide(); bar('pwa-err', 'top', '<span class="t">לא הצלחתי לפתוח את הנתונים המוצפנים. השינויים נשמרים זמנית בלבד – ייצאו גיבוי JSON ופתחו את האפליקציה מחדש.</span>'); return; }
    if (firstRun && !sbDb) { show('restore', {}); return; }
    hide(); afterOpen();
  }
  function afterOpen() {
    if (auth.linked() && !auth.gisReady() && cfg().clientId) auth.loadGis().catch(() => {}); // reconnect taps stay instant once the owner chose Google
    setTimeout(() => mailSync.start(), 2500);
    setTimeout(workdayTick, 8000);
    if (!wdTimer) wdTimer = setInterval(workdayTick, 15 * 60 * 1000);
    setTimeout(() => pricesTick(false), 4000);
    if (!priceTimer) priceTimer = setInterval(() => pricesTick(false), 60 * 60 * 1000);
    if (sb) {
      G.addEventListener('online', () => sb.flush().then(() => rerenderSettings(), () => {}));
      setInterval(() => { sb.outbox().then((q) => { if (q.length !== dataUi.outbox) { dataUi.outbox = q.length; rerenderSettings(); } }, () => {}); }, 60000);
    }
    startIdle();
    setTimeout(applyLaunchRoute, 0);
    if (G.navigator && G.navigator.storage && typeof G.navigator.storage.persisted === 'function') G.navigator.storage.persisted().then((p) => { persisted = p; }, () => {});
  }
  /* ---------- today's plan: a local notification, only while the app is open and only after the owner allowed it ---------- */
  let wdTimer = null;
  const notifyState = () => {
    const N = G.Notification;
    return { supported: typeof N === 'function', permission: typeof N === 'function' ? String(N.permission || 'default') : 'unsupported', on: !!cfg().notify };
  };
  function workdayTick() {
    try {
      const ns = notifyState();
      if (!ns.on || ns.permission !== 'granted' || isHidden()) return;
      const A = app(); if (!A || !A.v7 || typeof A.v7.workdaySummary !== 'function') return;
      const s = A.v7.workdaySummary(); if (!s || !s.open) return;
      const mark = s.date + ':' + s.open;
      if (G.localStorage.getItem('io_pwa_wd') === mark) return;
      G.localStorage.setItem('io_pwa_wd', mark);
      // counts only: no client names on the lock screen
      new G.Notification('IO Capital · היום', { body: s.open + ' פריטים פתוחים ביום העבודה' + (s.meetings ? ', מתוכם ' + s.meetings + ' פגישות' : ''), tag: 'io-workday', icon: 'icons/icon-192.png', lang: 'he', dir: 'rtl' });
    } catch (e) { /* notifications are optional */ }
  }
  /* ---------- prices: on open and every hour while the app is open ---------- */
  let priceTimer = null;
  // alpha-engine: the whole feed goes to the app's applyPriceSnapshot when the app has it; otherwise (and for Finnhub /
  // Twelve Data) the app's own prices task asks the "Prices" server symbol by symbol
  async function pricesTick(manual) {
    const A = app(); if (!A || isHidden() || pricesBusy || !prices.ready()) return { ok: false };
    const apply = A.applyPriceSnapshot || (A.v8 && A.v8.applyPriceSnapshot);
    pricesBusy = true; if (manual) rerenderSettings();
    try {
      if (prices.provider === 'alphaengine' && typeof apply === 'function') {
        const j = await prices.rawSnapshot(!!manual);
        const r = apply(j) || {};
        pricesMsg = r.ok ? 'עודכנו ' + (+r.saved || 0) + ' מחירים' : (r.error || 'עדכון המחירים נכשל');
        try { if (A.UI && !screen) A.render(); } catch (e) { /* ignore */ }
      } else if (A.Tasks && (manual || (A.S && A.S.holdings && A.S.holdings.length))) {
        const st = await A.Tasks.run('prices'); pricesMsg = (st && st.msg) || '';
      }
    } catch (e) { pricesMsg = (e && e.message) || 'עדכון המחירים נכשל'; }
    pricesBusy = false; rerenderSettings();
    return { ok: true, msg: pricesMsg };
  }
  function rerenderSettings() { const A = app(); if (A && A.UI && A.UI.route === 'settings' && !screen) { try { A.render(); } catch (e) { /* ignore */ } } }
  let persisted = null, passOpen = false, syncMsg = '', pricesMsg = '', pricesBusy = false;
  const dataUi = { editing: false, codeSent: false, msg: '', report: '', needsReload: false, local: null, outbox: 0 };
  let pkSupported = false, pkMsg = '';
  const runsUi = { rows: null, at: 0, busy: false };
  function loadRuns() {
    if (!sb || !sb.auth.user || typeof sb.recentRuns !== 'function' || runsUi.busy || Date.now() - runsUi.at < 300000) return;
    runsUi.busy = true;
    sb.recentRuns(30).then((rows) => { runsUi.rows = Array.isArray(rows) ? rows : []; }, () => { runsUi.rows = runsUi.rows || null; })
      .then(() => { runsUi.busy = false; runsUi.at = Date.now(); rerenderSettings(); });
  }
  IOP.settingsState = () => {
    const A = app(), c = cfg();
    loadRuns();
    return { clientId: c.clientId, idleMin: c.idleMin, share: c.share, google: { connected: auth.hasToken(), linked: auth.linked(), until: auth.expiresAt() }, mailLastSync: A && A.S ? A.S.settings.mailLastSync : '',
      syncing: mailSync.running, syncMsg, passOpen, iter: vault.ITER, persisted, build: BUILD, install: installState(),
      mailLastScan: A && A.S ? A.S.settings.mailLastScan : null,
      prices: { provider: prices.provider, keySet: !!IOP.PricesLib.cleanKey(c.priceKey), ready: prices.ready(), label: prices.label(), lastRun: A && A.S ? A.S.settings.pricesLastRun : '', busy: pricesBusy, msg: pricesMsg },
      notify: notifyState(),
      data: { mode: cfg().dataMode, editing: dataUi.editing, url: cfg().sbUrl, key: cfg().sbKey, email: cfg().sbEmail, user: sb && sb.auth.user, codeSent: dataUi.codeSent, online: sb ? sb.online : true,
        outbox: dataUi.outbox, msg: dataUi.msg, report: dataUi.report, needsReload: dataUi.needsReload, runs: runsUi.rows, push: !!cfg().push, pushSupported: !!(G.navigator && G.navigator.serviceWorker && G.PushManager) },
      passkey: { supported: pkSupported, enrolled: pkEnrolled, msg: pkMsg } };
  };
  IOP.settingsHtml = () => UI.settingsHtmlFor(IOP.settingsState());

  /* ---------- lock ---------- */
  let lastAct = Date.now(), hiddenAt = 0, idleT = null, locking = false;
  const touch = () => { lastAct = Date.now(); };
  function startIdle() {
    if (idleT) return;
    ['pointerdown', 'keydown', 'touchstart', 'wheel', 'input'].forEach((ev) => doc.addEventListener(ev, touch, { capture: true, passive: true }));
    idleT = setInterval(() => { if (Date.now() - lastAct >= cfg().idleMin * 60000) lockNow(); }, 15000);
  }
  async function lockNow() {
    if (locking) return; locking = true;
    show('busy', { text: 'נועל…' });
    const A = app();
    try { await sleep(450); if (A && A.Storage) await Promise.race([A.Storage.chain, sleep(5000)]); } catch (e) { /* write errors are handled by the app */ }
    vault.lock(); auth.invalidate(); if (sb) sb.auth.forget();
    G.location.reload();
  }
  doc.addEventListener('visibilitychange', () => {
    if (isHidden()) { hiddenAt = Date.now(); return; }
    if (booted && vault.unlocked && hiddenAt && Date.now() - hiddenAt >= cfg().idleMin * 60000) { lockNow(); return; }
    hiddenAt = 0;
    if (booted) mailSync.tick();
  });

  /* ---------- forms and buttons ---------- */
  doc.addEventListener('submit', (e) => gate.onSubmit(e), true); // arms one send for a real press of the app's confirm button
  doc.addEventListener('submit', async (e) => {
    const f = e.target && e.target.closest && e.target.closest('[data-pwa-form]'); if (!f) return;
    e.preventDefault();
    const kind = f.getAttribute('data-pwa-form');
    if (kind === 'setup') {
      const p1 = $('#pwaP1').value, p2 = $('#pwaP2').value;
      const bad = vault.validatePassphrase(p1) || (p1 !== p2 ? 'שתי הסיסמאות לא זהות.' : '');
      if (bad) { show('setup', { err: bad }); return; }
      show('busy', { text: 'יוצר כספת מוצפנת…' });
      try { await vault.setup(p1); } catch (err) { show('setup', { err: err.message || 'יצירת הכספת נכשלה' }); return; }
      if (G.navigator && G.navigator.storage && typeof G.navigator.storage.persist === 'function') G.navigator.storage.persist().then((p) => { persisted = p; }, () => {});
      firstRun = true;
      if (passkey) passkey.available().then((ok) => { pkSupported = ok; }, () => {});
      loadApp();
    } else if (kind === 'unlock') {
      const p = $('#pwaPass').value, wantPk = !!($('#pwaPkWant') || {}).checked;
      if (!p) { show('unlock', { err: 'הקלידו את הסיסמה.', passkey: pkEnrolled }); return; }
      show('busy', { text: 'פותח…' });
      try { await vault.unlock(p); } catch (err) { show('unlock', { err: err.message || 'הפתיחה נכשלה', passkey: pkEnrolled }); return; }
      // v9.8: Face ID offered on the login screen; set up with one more tap, holding the passphrase only until then
      if (wantPk && passkey && pkSupported && !pkEnrolled) { pkHeld = p; show('pkoffer', {}); return; }
      skyWon();
      openData();
    } else if (kind === 'sb-signin') {
      const email = String(($('#pwaSbE') || {}).value || '').trim(), code = String(($('#pwaSbC') || {}).value || '').trim();
      const pwEl = $('#pwaSbP'), pw = pwEl ? String(pwEl.value || '') : '';
      try {
        if (screenOpts.codeSent) {
          if (!code) { await sb.auth.sendCode(email); saveCfg({ sbEmail: email }); show('sbsignin', { email, codeSent: true }); return; }
          show('busy', { text: 'נכנס…' });
          await sb.auth.verify(email, code);
        } else {
          if (pwEl) pwEl.value = '';
          show('busy', { text: 'נכנס…' });
          await sb.auth.signInPassword(email, pw); saveCfg({ sbEmail: email });
        }
        if (!(await sb.auth.isOwner())) { await sb.auth.signOut(); show('sbsignin', { email, err: 'החשבון הזה אינו מוגדר כבעלים בפרויקט (טבלת app_owners). ההוראות ב־docs/SETUP-he.md.' }); return; }
        sbDb = sb.db; loadApp();
      } catch (err) { show('sbsignin', { email, codeSent: screenOpts.codeSent, err: err.message || 'הכניסה נכשלה' }); }
    } else if (kind === 'wipe') {
      if (String($('#pwaWipe').value || '').trim() !== 'מחיקה') { show('forgot', Object.assign({}, screenOpts, { err: 'כדי למחוק צריך להקליד בדיוק: מחיקה' })); return; }
      show('busy', { text: 'מוחק…' });
      try {
        await vault.wipe();
        Object.keys(G.localStorage).filter((k) => k.indexOf('io_app_v1_') === 0).forEach((k) => G.localStorage.removeItem(k));
        saveCfg({ googleLinked: false });
      } catch (err) { show('forgot', { err: 'המחיקה נכשלה: ' + (err.message || '') }); return; }
      G.location.reload();
    }
  });
  doc.addEventListener('change', (e) => {
    const el = e.target;
    if (el && el.id === 'pwaShow') { ['#pwaP1', '#pwaP2'].forEach((s) => { const x = $(s); if (x) x.type = el.checked ? 'text' : 'password'; }); return; }
    if (el && el.id === 'pwaFile' && el.files && el.files[0]) {
      const fr = new FileReader();
      fr.onload = () => {
        const A = app(); restoreText = String(fr.result || '');
        const s = A.v6.backupCheck(restoreText);
        show('restore', s.ok ? { summary: A.v6.backupSummaryHtml(s), ready: true } : { err: s.error || 'הקובץ אינו גיבוי תקין' });
      };
      fr.onerror = () => show('restore', { err: 'לא הצלחתי לקרוא את הקובץ' });
      fr.readAsText(el.files[0]);
      return;
    }
    const k = el && el.getAttribute && el.getAttribute('data-pwa-change');
    if (k === 'idle') { saveCfg({ idleMin: UI.IDLE_CHOICES.indexOf(+el.value) >= 0 ? +el.value : UI.IDLE_DEFAULT }); toast('נעילה אוטומטית אחרי ' + cfg().idleMin + ' דקות'); }
    if (k === 'mode') {
      const m = el.value === 'supabase' ? 'supabase' : 'local';
      if (m === 'local') { const was = cfg().dataMode; saveCfg({ dataMode: 'local' }); dataUi.editing = false; dataUi.needsReload = was === 'supabase' || !!sbDb; dataUi.msg = dataUi.needsReload ? 'נשמר. הנתונים המקומיים ייפתחו אחרי פתיחה מחדש.' : ''; }
      else { dataUi.editing = true; dataUi.msg = sbDb ? '' : 'ממלאים כתובת ומפתח, נכנסים עם קוד במייל, ואז אפשר להעביר את הנתונים.'; }
      rerenderSettings();
    }
    if (k === 'share') saveCfg({ share: !!el.checked });
  });
  // the local vault's lists and settings (for the move to Supabase): every list the app knows, plus the backend's list names
  async function readLocal() {
    const uid = await vault.uid(), A = app();
    const names = new Set(Object.keys((IOP.Shared && IOP.Shared.lists && IOP.Shared.lists.LIST_TABLES) || {}));
    if (A && A.S) Object.keys(A.S).forEach((k) => { if (Array.isArray(A.S[k]) && /^[A-Za-z][A-Za-z0-9_]{0,40}$/.test(k)) names.add(k); });
    const lists = {};
    for (const l of names) { const rows = await vault.list('data/users/' + uid + '/lists/' + l); if (rows.length) lists[l] = rows.map((r) => r.data); }
    return { lists, settings: (await vault.get('data/users/' + uid + '/settings')) || null };
  }
  const ACTIONS = {
    forgot: () => show('forgot', {}),
    'back-unlock': () => (booted ? hide() : show('unlock', { passkey: pkEnrolled })),
    'wipe-open': () => show('forgot', { back: true }),
    'restore-skip': () => { restoreText = ''; firstRun = false; hide(); const A = app(); if (A) A.render(); afterOpen(); },
    'restore-go': () => {
      const A = app(); if (!A || !restoreText) return;
      const err = A.v6.restoreBackup(restoreText, 'replace');
      if (err) { show('restore', { err }); return; }
      restoreText = '';
      try { A.render(); } catch (e) { /* ignore */ }
      const n = ['clients', 'valuations', 'tasks', 'meetings'].map((l) => (A.S[l] || []).length);
      show('restored', { text: 'שוחזרו ' + n[0] + ' לקוחות, ' + n[1] + ' עדכוני שווי, ' + n[2] + ' משימות ו־' + n[3] + ' פגישות. הכול נשמר מוצפן בטלפון.' });
    },
    'reauth-close': () => hideReauth(),
    'save-client': () => {
      const v = String(($('#pwaClientId') || {}).value || '').trim();
      if (v && !/^[\w.-]+\.apps\.googleusercontent\.com$/.test(v)) { toast('המזהה צריך להיגמר ב־.apps.googleusercontent.com'); return; }
      saveCfg({ clientId: v }); toast(v ? 'המזהה נשמר' : 'המזהה נמחק'); rerenderSettings();
    },
    connect: (btn) => connect(btn),
    disconnect: () => { auth.disconnect(); saveCfg({ googleLinked: false }); toast('התנתקת מגוגל. האסימון נמחק מהזיכרון.'); rerenderSettings(); },
    sync: async () => { const p = mailSync.run(true); rerenderSettings(); const r = await p; syncMsg = r.msg || ''; if (!r.ok && r.msg) toast(r.msg); rerenderSettings(); },
    lock: () => lockNow(),
    'pass-open': () => { passOpen = !passOpen; rerenderSettings(); },
    'pass-save': async () => {
      const o = $('#pwaOld').value, n1 = $('#pwaNew1').value, n2 = $('#pwaNew2').value;
      if (n1 !== n2) { toast('שתי הסיסמאות החדשות לא זהות'); return; }
      const A = app();
      try { if (A && A.Storage) await A.Storage.chain; const n = await vault.changePassphrase(o, n1); passOpen = false; toast('הסיסמה הוחלפה. ' + n + ' רשומות הוצפנו מחדש.'); rerenderSettings(); }
      catch (err) { toast(err.message || 'החלפת הסיסמה נכשלה'); }
    },
    persist: async () => { try { persisted = await G.navigator.storage.persist(); } catch (e) { persisted = false; } rerenderSettings(); },
    'price-save': () => {
      const prov = String(($('#pwaPriceProv') || {}).value || '');
      const typed = String(($('#pwaPriceKey') || {}).value || '').trim();
      const k = typed ? IOP.PricesLib.cleanKey(typed) : '';
      if (typed && !k) { toast('המפתח לא נראה תקין: אותיות, ספרות, מקף או קו תחתון, 8 תווים לפחות'); return; }
      if (prov && IOP.PricesLib.PROVIDERS.indexOf(prov) < 0) return;
      const patch = { priceProvider: prov };
      if (k) patch.priceKey = k;
      if (!prov) patch.priceKey = '';
      saveCfg(patch); pricesMsg = '';
      toast(!prov ? 'בלי מקור מחירים: השווי לפי העדכון הידני' : prices.ready() ? 'מקור המחירים נשמר' : 'נשמר. חסר מפתח');
      rerenderSettings();
    },
    'price-clear': () => { saveCfg({ priceProvider: '', priceKey: '' }); pricesMsg = ''; toast('המפתח נמחק מהטלפון'); rerenderSettings(); },
    'prices-now': async () => {
      if (pricesBusy) return;
      if (!prices.ready()) { toast('צריך לבחור מקור מחירים (ומפתח, אם המקור צריך) קודם'); return; }
      await pricesTick(true); if (pricesMsg) toast(pricesMsg);
    },
    'notify-on': async () => {
      const N = G.Notification;
      if (typeof N !== 'function') { toast('הדפדפן הזה לא תומך בהתראות'); return; }
      let p = N.permission;
      if (p === 'default') { try { p = await N.requestPermission(); } catch (e) { p = 'denied'; } }
      if (p !== 'granted') { toast('ההתראות לא אושרו בדפדפן. אפשר לאשר בהגדרות האתר.'); rerenderSettings(); return; }
      saveCfg({ notify: true }); toast('התראה על יום העבודה תופיע פעם ביום כשהאפליקציה פתוחה'); rerenderSettings(); workdayTick();
    },
    'notify-off': () => { saveCfg({ notify: false }); toast('ההתראות כבויות'); rerenderSettings(); },
    reload: () => { G.location.reload(); },
    'sb-code': async () => {
      const url = String(($('#pwaSbUrl') || {}).value || cfg().sbUrl).trim(), key = String(($('#pwaSbKey') || {}).value || cfg().sbKey).trim(), email = String(($('#pwaSbEmail') || {}).value || cfg().sbEmail).trim();
      const bad = IOP.SupabaseLib.checkConfig(url, key);
      if (bad) { dataUi.msg = bad; rerenderSettings(); return; }
      saveCfg({ sbUrl: new URL(url).origin, sbKey: key, sbEmail: email });
      try {
        if (!sb || sb.url !== new URL(url).origin) sb = IOP.createSupabase({ url, anonKey: key, vault });
        await sb.auth.sendCode(email); dataUi.codeSent = true; dataUi.msg = 'נשלח קוד ל־' + email + '. הוא תקף לזמן קצר.';
      } catch (e) { dataUi.msg = e.message || 'שליחת הקוד נכשלה'; }
      rerenderSettings();
    },
    'sb-pass': async () => {
      const url = String(($('#pwaSbUrl') || {}).value || cfg().sbUrl).trim(), key = String(($('#pwaSbKey') || {}).value || cfg().sbKey).trim(), email = String(($('#pwaSbEmail') || {}).value || cfg().sbEmail).trim();
      const pwEl = $('#pwaSbPass'), pw = pwEl ? String(pwEl.value || '') : '';
      if (pwEl) pwEl.value = '';
      const bad = IOP.SupabaseLib.checkConfig(url, key);
      if (bad) { dataUi.msg = bad; rerenderSettings(); return; }
      saveCfg({ sbUrl: new URL(url).origin, sbKey: key, sbEmail: email });
      try {
        if (!sb || sb.url !== new URL(url).origin) sb = IOP.createSupabase({ url, anonKey: key, vault });
        await sb.auth.signInPassword(email, pw);
        if (!(await sb.auth.isOwner())) { await sb.auth.signOut(); dataUi.msg = 'החשבון הזה אינו מוגדר כבעלים בפרויקט (טבלת app_owners). ההוראות ב־docs/SETUP-he.md.'; rerenderSettings(); return; }
        dataUi.codeSent = false;
        dataUi.msg = sbDb ? 'מחובר.' : 'מחובר. אפשר להעביר את הנתונים המקומיים (מומלץ), או לפתוח מחדש עם Supabase אם הנתונים כבר שם.';
        if (!sbDb) { saveCfg({ dataMode: 'supabase' }); dataUi.needsReload = true; }
      } catch (e) { dataUi.msg = e.message || 'הכניסה נכשלה'; }
      rerenderSettings();
    },
    'sb-signin-code': async () => {
      const email = String(($('#pwaSbE') || {}).value || cfg().sbEmail || '').trim();
      try { await sb.auth.sendCode(email); saveCfg({ sbEmail: email }); show('sbsignin', { email, codeSent: true }); }
      catch (err) { show('sbsignin', { email, err: err.message || 'שליחת הקוד נכשלה' }); }
    },
    'sb-verify': async () => {
      const code = String(($('#pwaSbCode') || {}).value || '').trim();
      try {
        await sb.auth.verify(cfg().sbEmail, code);
        if (!(await sb.auth.isOwner())) { await sb.auth.signOut(); dataUi.msg = 'החשבון הזה אינו מוגדר כבעלים בפרויקט (טבלת app_owners). ההוראות ב־docs/SETUP-he.md.'; rerenderSettings(); return; }
        dataUi.codeSent = false;
        dataUi.msg = sbDb ? 'מחובר.' : 'מחובר. אפשר להעביר את הנתונים המקומיים (מומלץ), או לפתוח מחדש עם Supabase אם הנתונים כבר שם.';
        if (!sbDb) { saveCfg({ dataMode: 'supabase' }); dataUi.needsReload = true; }
      } catch (e) { dataUi.msg = e.message || 'הכניסה נכשלה'; }
      rerenderSettings();
    },
    'sb-signout': async () => { if (sb) await sb.auth.signOut(); saveCfg({ dataMode: 'local', push: false }); dataUi.editing = false; dataUi.needsReload = !!sbDb; dataUi.msg = 'התנתקת מ־Supabase. אסימון החידוש נמחק מהטלפון.'; rerenderSettings(); },
    'sb-to-local': () => { saveCfg({ dataMode: 'local' }); G.location.reload(); },
    'sb-migrate-check': async () => {
      const M = IOP.Shared && IOP.Shared.migrate_core;
      if (!sb || !M) return;
      dataUi.msg = 'קורא את הנתונים המקומיים ואת מה שיש ב־Supabase…'; dataUi.report = ''; rerenderSettings();
      try {
        dataUi.local = await readLocal();
        const rep = await sb.compare(dataUi.local.lists, M);
        dataUi.report = UI.reportHtml(rep, 'before'); dataUi.msg = 'לפני ההעברה:';
      } catch (e) { dataUi.msg = e.message || 'הקריאה נכשלה'; }
      rerenderSettings();
    },
    'sb-migrate-cancel': () => { dataUi.report = ''; dataUi.local = null; dataUi.msg = ''; rerenderSettings(); },
    'sb-migrate-go': async () => {
      const M = IOP.Shared && IOP.Shared.migrate_core;
      if (!sb || !M || !dataUi.local) return;
      dataUi.report = '';
      try {
        const rep = await sb.importLists(dataUi.local.lists, dataUi.local.settings, M, (n, all) => { dataUi.msg = 'מעביר… ' + n + '/' + all; rerenderSettings(); });
        dataUi.report = UI.reportHtml(rep, 'after');
        dataUi.msg = rep.ok ? 'ההעברה הושלמה. אחרי:' : 'ההעברה הסתיימה עם הבדלים. אחרי:';
        if (rep.ok && !sbDb) { saveCfg({ dataMode: 'supabase' }); dataUi.needsReload = true; }
      } catch (e) { dataUi.msg = 'ההעברה נעצרה: ' + (e.message || '') + '. שום דבר לא נמחק; אפשר לנסות שוב (מה שכבר הועבר יתעדכן, לא ישוכפל).'; }
      dataUi.local = null; rerenderSettings();
    },
    'push-on': async () => {
      try {
        if (!sb || !sb.auth.signedIn()) throw new Error('צריך להתחבר ל־Supabase קודם');
        const N = G.Notification; let perm = N && N.permission;
        if (perm === 'default') perm = await N.requestPermission();
        if (perm !== 'granted') throw new Error('ההתראות לא אושרו בדפדפן');
        let vapid = String(CONF.vapidPublic || '');
        if (!vapid) { const r = await G.fetch(sb.fnUrl('push'), { credentials: 'omit' }); const j = await r.json(); vapid = String(j.publicKey || ''); }
        if (!/^[A-Za-z0-9_-]{80,100}$/.test(vapid)) throw new Error('חסר מפתח VAPID ציבורי בפרויקט (docs/SETUP-he.md)');
        const reg = await G.navigator.serviceWorker.ready;
        const raw = G.atob(vapid.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((vapid.length + 3) % 4));
        const subn = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(raw, (c) => c.charCodeAt(0)) });
        await sb.savePushSubscription(subn, 'טלפון');
        saveCfg({ push: true }); toast('התראות דחיפה פעילות: מספרים בלבד, בלי שמות.');
      } catch (e) { toast(e.message || 'הפעלת ההתראות נכשלה'); }
      rerenderSettings();
    },
    'push-off': async () => {
      try { const reg = await G.navigator.serviceWorker.ready; const subn = await reg.pushManager.getSubscription(); if (subn) { if (sb) await sb.removePushSubscription(subn.endpoint).catch(() => {}); await subn.unsubscribe(); } } catch (e) { /* ignore */ }
      saveCfg({ push: false }); toast('התראות הדחיפה כבויות'); rerenderSettings();
    },
    'passkey-add': async () => {
      const p = String(($('#pwaPkPass') || {}).value || '');
      if (!p) { pkMsg = 'הקלידו את הסיסמה'; rerenderSettings(); return; }
      try { await vault.unlock(p); } catch (e) { pkMsg = e.message || 'הסיסמה שגויה'; rerenderSettings(); return; }
      try { await passkey.enroll(p, 'IO Capital'); pkEnrolled = true; pkMsg = 'מוגדר. בפעם הבאה אפשר לפתוח עם Face ID.'; }
      catch (e) { pkMsg = e.code === 'declined' ? 'בוטל' : (e.message || 'ההגדרה נכשלה'); }
      rerenderSettings();
    },
    'pk-offer-yes': async () => {
      const p = pkHeld; pkHeld = '';
      if (!p) { openData(); return; }
      show('busy', { text: 'מגדיר Face ID…' });
      try { await passkey.enroll(p, 'IO Capital'); pkEnrolled = true; toast('Face ID מוגדר. בפעם הבאה נכנסים במבט.'); }
      catch (e) { toast(e.code === 'declined' ? 'Face ID לא הוגדר. אפשר בהגדרות.' : (e.message || 'ההגדרה נכשלה')); }
      openData();
    },
    'pk-offer-no': () => { pkHeld = ''; openData(); },
    'passkey-remove': async () => { await passkey.remove(); pkEnrolled = false; pkMsg = 'הוסר'; rerenderSettings(); },
    'passkey-unlock': async () => {
      show('busy', { text: 'פותח עם Face ID…' });
      try { await passkey.unlock(); } catch (e) { if (e.code === 'mismatch') { await passkey.remove().catch(() => {}); pkEnrolled = false; } show('unlock', { err: e.message, passkey: pkEnrolled }); return; }
      skyWon();
      openData();
    },
    install: () => { const m = $('#moreSheet'); if (m) m.hidden = true; promptInstall(); },
    'install-close': () => { saveCfg({ installDismissed: true }); bar('pwa-install', '', ''); }
  };
  doc.addEventListener('click', (e) => {
    const b = e.target && e.target.closest && e.target.closest('[data-pwa]'); if (!b) return;
    const fn = ACTIONS[b.getAttribute('data-pwa')]; if (!fn) return;
    e.preventDefault(); fn(b);
  });

  /* ---------- Google sign-in (the popup must open from the tap itself) ---------- */
  async function connect(btn) {
    const cid = cfg().clientId || String(($('#pwaClientId') || {}).value || '').trim();
    if (!cid) { toast('הדביקו קודם את ה־Client ID בהגדרות ← "אפליקציה בטלפון" ושמרו'); const A = app(); if (A) A.nav('settings'); return; }
    if (!auth.gisReady()) {
      const t0 = Date.now();
      if (btn) { btn.disabled = true; btn.textContent = 'טוען…'; }
      try { await auth.loadGis(); } catch (e) { if (btn) { btn.disabled = false; btn.textContent = 'התחבר לגוגל'; } toast('לא הצלחתי לטעון את ההתחברות של Google. בדקו חיבור לרשת.'); return; }
      if (btn) { btn.disabled = false; btn.textContent = 'המשך להתחברות'; }
      if (Date.now() - t0 > 1200) { toast('מוכן. לחצו שוב כדי לפתוח את חלון ההתחברות של Google.'); return; }
    }
    try {
      const r = await auth.connect(cid, { consent: !auth.linked() });
      saveCfg({ clientId: cid, googleLinked: true }); hideReauth();
      if (r.missing && r.missing.length) toast('חלק מההרשאות לא אושרו. חלק מהפעולות לא יעבדו עד שתתחברו שוב ותאשרו הכול.'); else toast('מחובר לגוגל');
      const A = app();
      if (A && A.Conn) { A.Conn.mark('Gmail', 'ok'); A.Conn.mark('Google Calendar', 'ok'); }
      if (A && A.Tasks) A.Tasks.run('calendar', { interactive: true });
      mailSync.run(false);
      rerenderSettings();
    } catch (e) { toast(e && e.message ? e.message : 'ההתחברות לא הושלמה'); rerenderSettings(); }
  }

  /* ---------- install prompt (phone and, v9.2, computer: Chrome / Edge on Windows and Mac) ---------- */
  let deferred = null;
  const ua = String((G.navigator && G.navigator.userAgent) || '');
  const isIos = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && G.navigator && G.navigator.maxTouchPoints > 1);
  const isMobile = isIos || /Android|Mobi/i.test(ua);
  const browser = /Edg\//.test(ua) ? 'edge' : /Firefox\//.test(ua) ? 'firefox' : /Chrome\/|CriOS|Chromium/.test(ua) ? 'chrome' : /Safari\//.test(ua) ? 'safari' : 'other';
  const mq = (q) => { try { return !!(G.matchMedia && G.matchMedia(q).matches); } catch (e) { return false; } };
  // an installed window reports "window-controls-overlay" (desktop, title bar hidden) or "standalone"; iPhone: navigator.standalone
  const standalone = () => mq('(display-mode: standalone)') || mq('(display-mode: window-controls-overlay)') || mq('(display-mode: minimal-ui)') || !!(G.navigator && G.navigator.standalone);
  function installState() { return { standalone: standalone(), canPrompt: !!deferred, ios: isIos, desktop: !isMobile, browser }; }
  const installLabel = () => (isMobile ? 'התקנה בטלפון' : 'התקנה במחשב');
  const DL_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11"/><path d="m7.5 10.5 4.5 4.5 4.5-4.5"/><path d="M5 19.5h14"/></svg>';
  const OK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
  // the entry at the end of the side menu and of the "עוד" sheet (the PWA build of the app appends it there)
  IOP.installNavHtml = () => {
    const s = installState();
    if (s.standalone) return '<div class="nav-item pwa-nav-ok" role="note">' + OK_ICON + '<span>האפליקציה מותקנת ✓</span></div>';
    if (s.canPrompt || s.ios) return '<button type="button" class="nav-item pwa-nav-install" data-pwa="install">' + DL_ICON + '<span>' + installLabel() + '</span></button>';
    return '';
  };
  // re-draw the menu and settings after the install state changed, unless the owner is typing or a dialog is open
  function refreshChrome() {
    const A = app(); if (!A || !booted || screen || typeof A.render !== 'function') return;
    const a = doc.activeElement;
    if (doc.querySelector('.modal-back') || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return;
    try { A.render(); } catch (e) { /* ignore */ }
  }
  function installBar() {
    if (standalone() || cfg().installDismissed) return;
    if (deferred) bar('pwa-install', 'bottom', '<span class="t">' + (isMobile ? 'להתקין את IO Capital במסך הבית?' : 'להתקין את IO Capital במחשב? היא תיפתח בחלון משלה, עם קיצור בשולחן העבודה / ב־Dock.') + '</span><button type="button" class="gold" data-pwa="install">התקן</button><button type="button" data-pwa="install-close">לא עכשיו</button>');
    else if (isIos) bar('pwa-install', 'bottom', iosHelp());
  }
  const iosHelp = () => '<span class="t">להתקנה באייפון / אייפד: ב־Safari לוחצים <b>שתף</b> ואז <b>הוספה למסך הבית</b>.</span><button type="button" data-pwa="install-close">הבנתי</button>';
  async function promptInstall() {
    if (standalone()) { toast('האפליקציה כבר מותקנת ✓'); return; }
    if (!deferred) {
      if (isIos) { bar('pwa-install', 'bottom', iosHelp()); return; }
      toast(browser === 'edge' ? 'ב־Edge: תפריט ⋯ ← אפליקציות ← התקנת אתר זה כאפליקציה' : browser === 'safari' ? 'ב־Safari במק: תפריט קובץ ← הוספה ל־Dock' : browser === 'firefox' ? 'Firefox לא מתקין אפליקציות רשת. פתחו את הכתובת ב־Chrome או ב־Edge.' : 'בשורת הכתובת: סמל ההתקנה, או תפריט ⋮ ← התקנת IO Capital');
      return;
    }
    const d = deferred; deferred = null;
    let outcome = '';
    try { d.prompt(); const c = await d.userChoice; outcome = c && c.outcome; } catch (e) { /* ignore */ }
    bar('pwa-install', '', '');
    if (outcome === 'dismissed') toast('ההתקנה בוטלה. אפשר להתקין אחר כך מההגדרות או מתפריט הדפדפן.');
    rerenderSettings(); refreshChrome();
  }
  G.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; installBar(); refreshChrome(); });
  G.addEventListener('appinstalled', () => {
    deferred = null; bar('pwa-install', '', '');
    toast(isMobile ? 'IO Capital הותקנה ✓ – פותחים אותה מהאייקון במסך הבית.' : 'IO Capital הותקנה ✓ – פותחים אותה מתפריט התחל, משולחן העבודה או מה־Dock.');
    refreshChrome();
  });
  ['(display-mode: standalone)', '(display-mode: window-controls-overlay)'].forEach((q) => {
    try { const m = G.matchMedia && G.matchMedia(q); if (m && typeof m.addEventListener === 'function') m.addEventListener('change', () => refreshChrome()); } catch (e) { /* old browsers */ }
  });

  /* ---------- launch routes (v9.2): manifest shortcuts open ./?r=<screen>; a second launch focuses this window ---------- */
  let pendingRoute = '';
  function routeOf(href) {
    try {
      const u = new URL(href, G.location.href);
      if (u.origin !== G.location.origin) return '';
      const r = String(u.searchParams.get('r') || '');
      return /^[a-z][a-z0-9]{1,23}$/.test(r) ? r : '';
    } catch (e) { return ''; }
  }
  function applyLaunchRoute() {
    const r = pendingRoute; if (!r) return;
    const A = app(); if (!A || !booted || screen || typeof A.nav !== 'function') return;
    pendingRoute = '';
    // only a screen the app's router knows, and none that needs an argument
    if (r !== 'client' && A.views && Object.prototype.hasOwnProperty.call(A.views, r)) { try { A.nav(r); } catch (e) { /* ignore */ } }
  }
  pendingRoute = routeOf(G.location.href);
  if (pendingRoute && G.history && typeof G.history.replaceState === 'function') { try { const u = new URL(G.location.href); u.searchParams.delete('r'); G.history.replaceState(null, '', u.pathname + u.search + u.hash); } catch (e) { /* ignore */ } }
  if (G.launchQueue && typeof G.launchQueue.setConsumer === 'function') {
    G.launchQueue.setConsumer((p) => { const r = p && p.targetURL ? routeOf(p.targetURL) : ''; if (r) { pendingRoute = r; applyLaunchRoute(); } });
  }

  /* ---------- start ---------- */
  const st = doc.createElement('style'); st.id = 'pwa-style'; st.textContent = UI.CSS; doc.head.appendChild(st);
  if (G.navigator && 'serviceWorker' in G.navigator && (G.location.protocol === 'https:' || G.location.hostname === 'localhost')) {
    G.addEventListener('load', () => { G.navigator.serviceWorker.register('sw.js').catch(() => {}); });
  }
  show('loading', {});
  vault.isSetUp().then(async (has) => {
    if (has && passkey) { try { pkSupported = await passkey.available(); pkEnrolled = pkSupported && (await passkey.enrolled()); } catch (e) { pkEnrolled = false; } }
    show(has ? 'unlock' : 'setup', { passkey: pkEnrolled }); setTimeout(installBar, 1500);
  }, (e) => {
    show('busy', { text: 'האחסון בדפדפן הזה לא זמין (' + String(e && e.message || '') + '). בגלישה פרטית האפליקציה לא יכולה לשמור נתונים.' });
  });
  // WhatsApp Business for the app (ioApp v8 MessagingProvider "whatsapp-cloud"): Supabase mode only, one send per trusted
  // press of the app's own "שלח עכשיו" in its WhatsApp confirm dialog; the token stays in the backend (wa-send)
  IOP.whatsapp = IOP.createWaBridge({ sb: () => sb, gate });
  IOP.pwa = { vault, db, localDb, gate, auth, mcp, mailSync, prices, pricesTick, passkey, get sb() { return sb; }, workdayTick, lockNow, toast, cfg, saveCfg, readLocal, installState, promptInstall, routeOf, applyLaunchRoute };
})(typeof window !== 'undefined' ? window : globalThis);
