/* IO Capital · the questionnaire checks (backend/supabase/functions/_shared, bundled) */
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
["util","whatsapp_core","questionnaire_core","questionnaire_def"].forEach(function (n) { out[n] = __req(n); });
(G.IOP = G.IOP || {}).QShared = out;
})(typeof window !== "undefined" ? window : globalThis);
