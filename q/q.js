/* IO Capital · the public intake questionnaire (pwa/q/). The form is drawn from the app's own definition
   (Calc.QUESTIONNAIRE, copied to backend/questionnaire.json and bundled here as IOP.QShared.questionnaire_def), checked
   with the same code the questionnaire-submit function runs, and posted there. No cookies, no analytics, no third-party
   scripts or fonts. The answers go to the owner's Supabase project only; the page keeps nothing after it is closed. */
(function (G) {
  'use strict';
  const doc = G.document;
  const S = (G.IOP && G.IOP.QShared) || {};
  const C = (G.IOP && G.IOP.CONFIG) || {};
  const Q = S.questionnaire_core, DEF = S.questionnaire_def && S.questionnaire_def.QUESTIONNAIRE;
  const app = doc.getElementById('app');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const base = String(C.supabaseUrl || '').replace(/\/+$/, '');
  const headers = () => Object.assign({ 'Content-Type': 'application/json' }, C.supabaseAnonKey ? { apikey: String(C.supabaseAnonKey) } : {});
  if (!Q || !DEF) { app.innerHTML = '<div class="card"><p>השאלון לא נטען. נסו לרענן את הדף.</p></div>'; return; }
  if (!/^https:\/\//.test(base)) { app.innerHTML = '<div class="card"><h2>' + esc(DEF.title) + '</h2><p>השאלון עדיין לא מחובר לשרת. אפשר לפנות ישירות ל־IO Capital.</p></div>'; return; }

  const CONSENT = 'privacyConsent';
  function fieldHtml(f) {
    const id = 'f-' + f.key, req = f.required ? ' <span class="req" aria-hidden="true">*</span>' : '';
    const aria = ' aria-describedby="e-' + f.key + '"' + (f.required ? ' aria-required="true"' : '');
    if (f.type === 'choice') {
      return '<fieldset class="card qset"><legend class="qleg">' + esc(f.label) + req + '</legend><div class="opts">' +
        f.options.map((o, i) => '<label class="opt"><input type="radio" name="' + esc(f.key) + '" value="' + esc(o) + '" id="' + id + '-' + i + '"' + (i === 0 ? aria : '') + '> ' + esc(o) + '</label>').join('') +
        '</div><div class="err" id="e-' + f.key + '"></div></fieldset>';
    }
    if (f.type === 'checkbox') {
      const extra = f.key === CONSENT ? ' (<a href="' + esc(DEF.privacy && DEF.privacy.url || '../privacy.html') + '" target="_blank" rel="noopener">מדיניות הפרטיות</a>)' : '';
      return '<label class="opt qconsent"><input type="checkbox" name="' + esc(f.key) + '" id="' + id + '"' + aria + '> <span>' + esc(f.label) + extra + req + '</span></label><div class="err" id="e-' + f.key + '"></div>';
    }
    const type = f.type === 'email' ? 'email' : f.type === 'tel' ? 'tel' : f.type === 'number' ? 'text' : 'text';
    const im = f.type === 'number' ? ' inputmode="numeric"' : f.type === 'tel' ? ' inputmode="tel"' : '';
    const ac = { fullName: 'name', phone: 'tel', email: 'email' }[f.key] || 'off';
    const dir = f.type === 'email' || f.type === 'tel' || f.type === 'number' ? ' dir="ltr"' : '';
    const input = f.type === 'textarea' ? '<textarea name="' + esc(f.key) + '" id="' + id + '"' + aria + ' maxlength="1000"></textarea>'
      : '<input class="in" type="' + type + '" name="' + esc(f.key) + '" id="' + id + '"' + im + dir + aria + ' autocomplete="' + ac + '" maxlength="' + (f.personal ? 120 : 500) + '">';
    return '<label for="' + id + '">' + esc(f.label) + req + '</label>' + input + '<div class="err" id="e-' + f.key + '"></div>';
  }
  function formHtml() {
    return '<form id="qf" class="card" novalidate><h2>' + esc(DEF.title) + '</h2><p>' + esc(DEF.intro || '') + '</p><div class="note">' + esc(DEF.note) + '</div>' +
      DEF.sections.map((s) => '<h3>' + esc(s.title) + '</h3>' + s.fields.map(fieldHtml).join('')).join('') +
      '<div class="hp" aria-hidden="true"><label for="f-website">אתר</label><input id="f-website" name="website" tabindex="-1" autocomplete="off"></div>' +
      '<div id="formErr" role="alert"></div><button class="btn gold" type="submit" id="send">שליחה</button>' +
      '<p class="muted qnote">השדות המסומנים ב־* הם חובה. התשובות נשלחות רק ל־IO Capital.</p></form>';
  }
  function collect(f) {
    const a = {};
    Q.fieldsOf(DEF).forEach((x) => {
      if (x.type === 'choice') { const c = f.querySelector('input[name="' + x.key + '"]:checked'); if (c) a[x.key] = c.value; }
      else if (x.type === 'checkbox') a[x.key] = !!(f.elements[x.key] && f.elements[x.key].checked);
      else { const v = f.elements[x.key] ? String(f.elements[x.key].value || '') : ''; if (v.trim()) a[x.key] = v; }
    });
    return a;
  }
  function showErrors(f, errors) {
    Q.fieldsOf(DEF).forEach((x) => { const e = doc.getElementById('e-' + x.key); if (e) e.textContent = errors[x.key] || ''; });
    const first = Object.keys(errors)[0];
    if (first) { const el = f.querySelector('[name="' + first + '"]'); if (el) el.focus(); }
  }
  function doneHtml(r) {
    return '<div class="card"><h2>תודה! השאלון התקבל.</h2><p>נעבור על התשובות לפני הפגישה. ' + esc(DEF.note) + '</p>' +
      (r.deleteCode ? '<h3>קוד למחיקה</h3><p>אם תרצו שנמחק את התשובות, הקוד הזה מוחק אותן מיד (שמרו אותו – הוא מוצג רק עכשיו):</p><div class="code" id="code">' + esc(r.deleteCode) + '</div><p class="muted">מספר הטופס: <span class="num">' + esc(r.id) + '</span></p>' : '') +
      '</div>' + deleteHtml(r.id || '');
  }
  function deleteHtml(id) {
    return '<form id="df" class="card" novalidate><h3>מחיקת תשובות ששלחתי</h3><label for="d-id">מספר הטופס</label><input class="in" id="d-id" dir="ltr" autocomplete="off" value="' + esc(id) + '">' +
      '<label for="d-code">קוד המחיקה</label><input class="in" id="d-code" dir="ltr" autocomplete="off" placeholder="XXXX-XXXX-XXXX-XXXX"><div id="dErr" role="status"></div><button class="btn" type="submit">מחיקה</button>' +
      '<p class="muted">אין לכם קוד? אפשר לבקש מחיקה בפנייה ישירה (פרטי הקשר במדיניות הפרטיות).</p></form>';
  }
  async function post(fn, body) {
    let r;
    try { r = await G.fetch(base + '/functions/v1/' + fn, { method: 'POST', headers: headers(), body: JSON.stringify(body), credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' }); }
    catch (e) { return { ok: false, error: 'אין חיבור לרשת. התשובות לא נשלחו – נסו שוב.' }; }
    let j = null; try { j = await r.json(); } catch (e) { j = null; }
    if (!r.ok || !j || j.ok === false) return { ok: false, error: (j && j.error) || 'השליחה נכשלה (' + r.status + ')', fields: j && j.fields };
    return j;
  }
  function render() {
    app.innerHTML = formHtml() + deleteHtml('');
    const f = doc.getElementById('qf');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const answers = collect(f);
      const v = Q.validateAnswers(DEF, answers, Date.now());
      showErrors(f, v.errors);
      const fe = doc.getElementById('formErr');
      if (!v.ok) { fe.innerHTML = '<div class="alert">יש שדות לתקן (מסומנים למעלה).</div>'; return; }
      fe.innerHTML = '';
      const btn = doc.getElementById('send'); btn.disabled = true; btn.textContent = 'שולח…';
      const r = await post('questionnaire-submit', { answers, consent: answers[CONSENT] === true, website: String(f.elements.website.value || '') });
      if (!r.ok) { btn.disabled = false; btn.textContent = 'שליחה'; if (r.fields) showErrors(f, r.fields); fe.innerHTML = '<div class="alert">' + esc(r.error) + '</div>'; return; }
      app.innerHTML = doneHtml(r); bindDelete(); G.scrollTo(0, 0);
    });
    bindDelete();
  }
  function bindDelete() {
    const d = doc.getElementById('df'); if (!d) return;
    d.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = String(doc.getElementById('d-id').value || '').trim(), code = String(doc.getElementById('d-code').value || '').trim();
      const out = doc.getElementById('dErr');
      if (!/^qr-[0-9a-f]{16}$/.test(id) || code.replace(/[^A-Za-z0-9]/g, '').length !== 16) { out.innerHTML = '<div class="alert">צריך את מספר הטופס ואת קוד המחיקה (16 תווים).</div>'; return; }
      const r = await post('questionnaire-delete', { id, code });
      out.innerHTML = r.ok ? '<div class="note">אם המספר והקוד נכונים – התשובות נמחקו.</div>' : '<div class="alert">' + esc(r.error) + '</div>';
    });
  }
  render();
})(window);
