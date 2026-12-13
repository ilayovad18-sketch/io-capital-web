/* IO Capital · the client portal (pwa/portal/): read-only, for a client the owner opened it for.
   Sign-in with an e-mail code (Supabase Auth OTP, create_user: false – the owner's "portal-invite" made the account).
   After sign-in: rpc portal_claim() links the verified address, rpc portal_clients() returns only the fields the
   owner may show (SQL whitelist; nothing while the client file in the app lacks portalEnabled + portalApprovedAt).
   Files: a signed link valid for 5 minutes. The session is kept in memory only: closing or reloading the page signs
   out, and so do 10 minutes without activity. No cookies, no analytics, no third-party scripts. */
(function (G) {
  'use strict';
  const doc = G.document;
  const C = (G.IOP && G.IOP.CONFIG) || {};
  const base = String(C.supabaseUrl || '').replace(/\/+$/, ''), key = String(C.supabaseAnonKey || '');
  const app = doc.getElementById('app');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DISCLAIMER = 'תשואת עבר אינה מבטיחה תשואה בעתיד';
  const IDLE_MS = 10 * 60 * 1000;
  let token = '', email = '', idleT = null;
  const num = (v) => { const n = typeof v === 'number' ? v : parseFloat(v); return isFinite(n) ? n : null; };
  const money = (v, cur) => { const n = num(v); if (n === null) return '–'; try { return new Intl.NumberFormat('he-IL', { style: 'currency', currency: /^[A-Z]{3}$/.test(cur || '') ? cur : 'ILS', maximumFractionDigits: 0 }).format(n); } catch (e) { return Math.round(n).toLocaleString('he-IL') + ' ₪'; } };
  const day = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? m[3] + '.' + m[2] + '.' + m[1] : ''; };

  if (!/^https:\/\//.test(base) || !key) { app.innerHTML = '<div class="card"><h2>הפורטל לא מוגדר</h2><p>הפורטל עדיין לא מחובר. אפשר לפנות ישירות ל־IO Capital.</p></div>'; return; }

  async function call(method, path, body, auth) {
    const h = { apikey: key, 'Content-Type': 'application/json' };
    if (auth) h.Authorization = 'Bearer ' + token;
    let r;
    try { r = await G.fetch(base + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' }); }
    catch (e) { throw new Error('אין חיבור לרשת'); }
    let j = null; try { j = await r.json(); } catch (e) { j = null; }
    if (r.status === 401 && auth) { signOut('החיבור פג. נכנסים שוב עם קוד חדש.'); throw new Error('signed out'); }
    if (!r.ok) throw new Error((j && (j.msg || j.message)) || ('שגיאה ' + r.status));
    return j;
  }
  function touch() { clearTimeout(idleT); if (token) idleT = setTimeout(() => signOut('יצאת אוטומטית אחרי 10 דקות בלי פעילות.'), IDLE_MS); }
  ['pointerdown', 'keydown', 'touchstart'].forEach((ev) => doc.addEventListener(ev, touch, { passive: true, capture: true }));
  function signOut(msg) {
    const t = token; token = ''; clearTimeout(idleT);
    if (t) G.fetch(base + '/auth/v1/logout', { method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + t }, credentials: 'omit' }).catch(() => {});
    loginView({ msg });
  }

  function loginView(o) {
    const s = o || {};
    app.innerHTML = '<form id="lf" class="card" novalidate><h2>הפורטל שלי</h2><p>צפייה בתיק, בדוחות ובמסמכים שלך. נכנסים עם קוד חד־פעמי שנשלח למייל שמסרת ל־IO Capital.</p>' +
      '<label for="em">מייל</label><input class="in" id="em" type="email" dir="ltr" autocomplete="email" value="' + esc(s.email || email) + '">' +
      (s.codeSent ? '<label for="cd">הקוד מהמייל</label><input class="in" id="cd" inputmode="numeric" autocomplete="one-time-code" dir="ltr">' : '') +
      (s.msg ? '<div class="note" role="status">' + esc(s.msg) + '</div>' : '') + (s.err ? '<div class="alert" role="alert">' + esc(s.err) + '</div>' : '') +
      '<button class="btn gold" type="submit">' + (s.codeSent ? 'כניסה' : 'שליחת קוד') + '</button>' + (s.codeSent ? '<button class="btn" type="button" id="again">קוד חדש</button>' : '') + '</form>';
    const f = doc.getElementById('lf');
    const send = async () => {
      email = String(doc.getElementById('em').value || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { loginView({ err: 'כתובת המייל לא תקינה' }); return; }
      try { await call('POST', '/auth/v1/otp', { email, create_user: false }); loginView({ codeSent: true, msg: 'אם יש לכתובת הזו גישה לפורטל, נשלח אליה קוד.' }); }
      catch (e) { loginView({ codeSent: true, msg: 'אם יש לכתובת הזו גישה לפורטל, נשלח אליה קוד.' }); } // the answer never tells who has access
    };
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!s.codeSent) { await send(); return; }
      const code = String(doc.getElementById('cd').value || '').replace(/\s+/g, '');
      if (!/^\d{6,10}$/.test(code)) { loginView({ codeSent: true, err: 'הקוד הוא ספרות בלבד' }); return; }
      try {
        const j = await call('POST', '/auth/v1/verify', { type: 'email', email, token: code });
        token = j.access_token; touch();
        await call('POST', '/rest/v1/rpc/portal_claim', {}, true);
        dataView(await call('POST', '/rest/v1/rpc/portal_clients', {}, true));
      } catch (err) { if (!token) loginView({ codeSent: true, err: 'הקוד שגוי או שפג תוקפו' }); }
    });
    const again = doc.getElementById('again'); if (again) again.addEventListener('click', send);
  }

  function clientHtml(c) {
    const vals = Array.isArray(c.valuations) ? c.valuations.filter((v) => num(v.value) !== null) : [];
    const last = vals[vals.length - 1];
    const flows = Array.isArray(c.flows) ? c.flows : [];
    const holdings = Array.isArray(c.holdings) ? c.holdings : [];
    const docs = Array.isArray(c.documents) ? c.documents : [];
    const inv = Array.isArray(c.invoices) ? c.invoices : [];
    const files = Array.isArray(c.files) ? c.files : [];
    let h = '<div class="card"><h2>' + esc(c.name || 'התיק שלי') + '</h2>' + (c.startDate ? '<p class="muted">לקוח מאז ' + esc(day(c.startDate)) + '</p>' : '') +
      (last ? '<p>שווי אחרון</p><div class="big num">' + esc(money(last.value)) + '</div><p class="muted">נכון ל־' + esc(day(last.date)) + '</p>' : '<p>עוד אין עדכון שווי.</p>') +
      '<p class="muted">' + DISCLAIMER + '. המידע לצפייה בלבד ואינו המלצה.</p></div>';
    if (vals.length > 1) h += '<div class="card"><h3>עדכוני שווי</h3><table><thead><tr><th>תאריך</th><th>שווי</th></tr></thead><tbody>' + vals.slice(-12).reverse().map((v) => '<tr><td>' + esc(day(v.date)) + '</td><td class="num">' + esc(money(v.value)) + '</td></tr>').join('') + '</tbody></table></div>';
    if (holdings.length) h += '<div class="card"><h3>אחזקות</h3><table><thead><tr><th>נייר</th><th>כמות</th><th>מחיר אחרון</th></tr></thead><tbody>' + holdings.map((x) => '<tr><td>' + esc(x.name || x.symbol) + ' <span class="muted num">' + esc(x.symbol || '') + '</span></td><td class="num">' + esc(num(x.quantity) === null ? '' : String(num(x.quantity))) + '</td><td class="num">' + esc(num(x.lastPrice) === null ? '–' : money(x.lastPrice, x.priceCurrency)) + '</td></tr>').join('') + '</tbody></table></div>';
    if (flows.length) h += '<div class="card"><h3>הפקדות ומשיכות</h3><table><thead><tr><th>תאריך</th><th>סוג</th><th>סכום</th></tr></thead><tbody>' + flows.slice(-20).reverse().map((x) => '<tr><td>' + esc(day(x.date)) + '</td><td>' + esc(x.type || '') + '</td><td class="num">' + esc(money(x.amount)) + '</td></tr>').join('') + '</tbody></table></div>';
    if (inv.length) h += '<div class="card"><h3>חשבונות</h3><table><thead><tr><th>מספר</th><th>תאריך</th><th>סכום</th><th>מצב</th></tr></thead><tbody>' + inv.map((x) => '<tr><td class="num">' + esc(x.number || '') + '</td><td>' + esc(day(x.date)) + '</td><td class="num">' + esc(money(x.amount, x.currency)) + '</td><td>' + esc({ paid: 'שולם', issued: 'הופק', sent: 'נשלח', overdue: 'פתוח' }[x.status] || x.status || '') + '</td></tr>').join('') + '</tbody></table></div>';
    if (docs.length) h += '<div class="card"><h3>מסמכים אצלנו</h3><table><thead><tr><th>מסמך</th><th>התקבל</th><th>בתוקף עד</th></tr></thead><tbody>' + docs.map((x) => '<tr><td>' + esc(x.title || x.type || '') + '</td><td>' + esc(day(x.receivedAt)) + '</td><td>' + esc(day(x.expiresAt)) + '</td></tr>').join('') + '</tbody></table></div>';
    if (files.length) h += '<div class="card"><h3>קבצים ששותפו איתך</h3>' + files.map((x, i) => '<button class="btn" type="button" data-file="' + esc(x.path) + '" id="file' + i + '">' + esc(x.name) + '</button>').join('') + '<p class="muted">קישור להורדה נוצר בלחיצה ותקף ל־5 דקות.</p></div>';
    return h;
  }
  function dataView(list) {
    const arr = Array.isArray(list) ? list : [];
    app.innerHTML = (arr.length ? arr.map(clientHtml).join('') : '<div class="card"><h2>אין כרגע מה להציג</h2><p>הפורטל שלך עוד לא נפתח, או שהגישה הסתיימה. אפשר לפנות ל־IO Capital.</p></div>') +
      '<button class="btn" type="button" id="out">יציאה</button>';
    doc.getElementById('out').addEventListener('click', () => signOut('יצאת מהפורטל.'));
    app.querySelectorAll('[data-file]').forEach((b) => b.addEventListener('click', async () => {
      const path = b.getAttribute('data-file');
      try {
        const j = await call('POST', '/storage/v1/object/sign/portal-files/' + path.split('/').map(encodeURIComponent).join('/'), { expiresIn: 300 }, true);
        const u = j && (j.signedURL || j.signedUrl);
        if (!u) throw new Error('x');
        const href = /^https:\/\//.test(u) ? u : base + '/storage/v1' + (u.charAt(0) === '/' ? '' : '/') + u;
        if (new URL(href).origin !== new URL(base).origin) throw new Error('x');
        G.open(href, '_blank', 'noopener');
      } catch (e) { b.textContent = 'ההורדה נכשלה – נסו שוב'; }
    }));
  }
  loginView({});
})(window);
