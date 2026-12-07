// Privacy-section tests.
//
// The Privacy tab ("الخصوصية") renders a plain-Arabic page with only
// verified facts (data collected, who can see it, where it is stored,
// third parties, local storage, no ads/tracking, data wipe, email
// confirmation not enabled). The same text must be reachable BEFORE
// login: the auth screen has a "الخصوصية" link that opens it in an
// overlay without a session, and closing it returns to the login form
// with the login flow intact.
const fs = require('fs');
const { JSDOM } = require('jsdom');
const { check, summary } = require('./harness');

const path = require('path');
const HTML = process.argv[2] || (fs.existsSync(path.join(__dirname, '..', 'index.html')) ? path.join(__dirname, '..', 'index.html') : '/home/hatch/workspace/zakaty-web/index.html');
const CLOUD_DATA = {
  settings: { base: 'EGP', karat: '24', mode: 'gold', goldPrice: '', grams: '85', manualNisab: '', hawlStart: '' },
  incomes: [],
  assets: [{ id: 'a1', kind: 'cash', name: 'مدخرات', amount: 600000, ccy: 'EGP', ownedDate: '2025-06-15' }],
  pays: [],
};
const CACHED_RATES = { ts: Date.now(), date: '2026-12-03', usd: { usd: 1, egp: 48, sar: 3.75, xau: 1 / 4000 }, fx: 'daily', gold: 'daily', goldTs: '' };
const ERR = { data: null, error: { message: 'boom' } };
const okRow = (row) => ({ data: row ? { data: row } : null, error: null });
function deferred() {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// Key statements the privacy page must contain (same text in tab and overlay).
const KEY_PHRASES = [
  'كلمة المرور تُحفظ مشفّرة لدى Supabase',
  'بياناتك معزولة بين المستخدمين',
  'مالك التطبيق يستطيع الوصول',
  'لأغراض الدعم والتشغيل',
  'لا نبيع بياناتك ولا نشاركها',
  'على خوادم Supabase',
  'jsDelivr',
  'Coinbase',
  'currency-api',
  'gold-api',
  'لا يُرسل إليها أي بيانات شخصية',
  'أسعار العملات فقط',
  'لا توجد في التطبيق إعلانات ولا أدوات تتبع',
  'مسح كل بياناتي من الحساب',
  'تأكيد البريد الإلكتروني غير مفعّل حالياً',
];

async function bootPriv({ startSession, seedRates }) {
  const loadCalls = [];
  let authCb = null;
  const html = fs.readFileSync(HTML, 'utf8');
  const dom = new JSDOM(html, {
    url: 'http://localhost/',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(window) {
      window.alert = () => {};
      window.confirm = () => true;
      window.scrollTo = () => {};
      if (seedRates) window.localStorage.setItem('zakaty-rates', JSON.stringify(CACHED_RATES));
      window.fetch = () => Promise.reject(new Error('no network'));
      const SESSION = { user: { id: 'test-user', email: 'test@example.com' } };
      window.__SESSION = SESSION;
      window.supabase = {
        createClient: () => ({
          auth: {
            getSession: async () => ({ data: { session: startSession ? SESSION : null } }),
            onAuthStateChange: (cb) => { authCb = cb; return { data: { subscription: { unsubscribe() {} } } }; },
            signInWithPassword: async () => ({ error: null }),
            signUp: async () => ({ data: { session: null }, error: null }),
            signOut: async () => ({}),
            resetPasswordForEmail: async () => ({ error: null }),
            updateUser: async () => ({ error: null }),
          },
          from: () => ({
            select: () => ({ eq: () => ({ maybeSingle: () => { const d = deferred(); loadCalls.push(d); return d.promise; } }) }),
            upsert: async () => ({ error: null }),
          }),
        }),
      };
    },
  });
  const { window } = dom;
  const document = window.document;
  // Frame tripwire: record every #app paint with its kind + state.
  const frames = [];
  const classify = () => {
    const txt = (document.getElementById('app') || {}).textContent || '';
    if (txt.includes('جاري تحميل بياناتك')) return 'SKELETON';
    if (txt.includes('تعذر تحميل بياناتك')) return 'ERROR-CARD';
    if (txt.includes('ما بلغش النصاب')) return 'ZERO-SUMMARY';
    if (txt.includes('الزكاة المستحقة')) return 'CORRECT';
    if (txt.includes('تسجيل الدخول')) return 'AUTH';
    return 'OTHER';
  };
  const snap = () => {
    let st = {};
    try { st = JSON.parse(window.eval(`JSON.stringify({view:S.view, tab:S.tab, dataLoaded:S.dataLoaded, showPrivacy:S.showPrivacy, session:!!S.session})`)); } catch (e) { st = { err: String(e) }; }
    frames.push({ kind: classify(), ...st });
  };
  const obs = new window.MutationObserver(() => snap());
  obs.observe(document.getElementById('app'), { childList: true, subtree: true, characterData: true });
  await sleep(150);
  const lastLoad = () => loadCalls[loadCalls.length - 1];
  return {
    dom, window, document, frames,
    authCb: () => authCb,
    fireSignIn: (sess) => authCb && authCb('SIGNED_IN', sess || window.__SESSION),
    fireSignOut: () => authCb && authCb('SIGNED_OUT', null),
    appText: () => (document.getElementById('app') || {}).textContent || '',
    state: () => JSON.parse(window.eval(`JSON.stringify({view:S.view, tab:S.tab, dataLoaded:S.dataLoaded, showPrivacy:S.showPrivacy, session:!!S.session, due:calc().due})`)),
    resolveLast: (res) => { const d = lastLoad(); if (d) d.resolve(res); },
    tabLabels: () => Array.from(document.querySelectorAll('[data-tab]')).map(b => b.textContent),
    clickTab: (v) => { const b = document.querySelector('[data-tab="' + v + '"]'); if (!b) throw new Error('missing tab: ' + v); b.click(); },
    loadCallCount: () => loadCalls.length,
  };
}

(async () => {
  // 1. Auth screen: privacy link opens the overlay without a session.
  console.log('\n-- 1. auth screen: privacy link + overlay, no session --');
  {
    const t = await bootPriv({ startSession: false, seedRates: true });
    check('1.1 auth view shown', t.state().view === 'auth', JSON.stringify(t.state()));
    check('1.2 no session while on auth screen', t.state().session === false);
    check('1.3 privacy link present', !!t.document.getElementById('privacyLink'));
    check('1.4 overlay hidden initially', !t.document.querySelector('.overlay'));
    t.document.getElementById('privacyLink').click();
    await sleep(100);
    check('1.5 overlay shown after clicking the link', !!t.document.querySelector('.overlay'));
    check('1.6 still no session while overlay open', t.state().session === false);
    check('1.7 showPrivacy flag set', t.state().showPrivacy === true);
    const missing = KEY_PHRASES.filter(p => !t.appText().includes(p));
    check('1.8 overlay contains all key statements', missing.length === 0, 'missing: ' + missing.join(' | '));
    check('1.9 login form still in DOM behind overlay', !!t.document.getElementById('email') && !!t.document.getElementById('password'));
    check('1.10 close button present', !!t.document.getElementById('privacyClose'));
    t.document.getElementById('privacyClose').click();
    await sleep(100);
    check('1.11 overlay gone after close', !t.document.querySelector('.overlay'));
    check('1.12 showPrivacy flag cleared', t.state().showPrivacy === false);
    check('1.13 back on the auth view', t.state().view === 'auth');
    // login flow still works after using the overlay
    t.fireSignIn();
    await sleep(150);
    check('1.14 skeleton (not auth) right after sign-in', t.appText().includes('جاري تحميل بياناتك'));
    t.resolveLast(okRow(CLOUD_DATA));
    await sleep(400);
    check('1.15 app loads after sign-in, due = 15000', t.state().due === 15000, JSON.stringify(t.state()));
    t.dom.window.close();
  }

  // 2. Auth screen, signup mode: overlay works there too.
  console.log('\n-- 2. auth screen, signup mode: overlay --');
  {
    const t = await bootPriv({ startSession: false, seedRates: true });
    t.document.getElementById('swSignup').click();
    await sleep(100);
    check('2.1 signup mode active', t.appText().includes('إنشاء الحساب'));
    t.document.getElementById('privacyLink').click();
    await sleep(100);
    check('2.2 overlay shown in signup mode', !!t.document.querySelector('.overlay'));
    const missing = KEY_PHRASES.filter(p => !t.appText().includes(p));
    check('2.3 overlay contains all key statements', missing.length === 0, 'missing: ' + missing.join(' | '));
    t.document.getElementById('privacyClose').click();
    await sleep(100);
    check('2.4 overlay closed, signup form intact', !t.document.querySelector('.overlay') && !!t.document.getElementById('authForm'));
    t.dom.window.close();
  }

  // 3. App: privacy tab exists and renders the same statements.
  console.log('\n-- 3. app: privacy tab --');
  {
    const t = await bootPriv({ startSession: true, seedRates: true });
    await sleep(150);
    check('3.1 skeleton while load pending', t.appText().includes('جاري تحميل بياناتك'));
    t.resolveLast(okRow(CLOUD_DATA));
    await sleep(400);
    check('3.2 app loaded, due = 15000', t.state().due === 15000, JSON.stringify(t.state()));
    check('3.3 six tabs present', t.tabLabels().length === 6, t.tabLabels().join(', '));
    check('3.4 last tab is عن الزكاة', t.tabLabels()[5] === 'عن الزكاة', t.tabLabels().join(', '));
    t.document.getElementById('hdrSettings').click();
    t.document.getElementById('setPriv').click();
    await sleep(100);
    check('3.5 privacy tab active', t.state().tab === 'priv');
    const missing = KEY_PHRASES.filter(p => !t.appText().includes(p));
    check('3.6 tab contains all key statements', missing.length === 0, 'missing: ' + missing.join(' | '));
    check('3.7 no summary facts on the privacy tab', !t.document.querySelector('.facts'));
    check('3.8 no account-deletion promise in the text', !t.appText().includes('حذف الحساب'));
    // back and forth
    t.clickTab('sum');
    await sleep(100);
    check('3.9 back on summary, due still 15000', t.state().tab === 'sum' && t.state().due === 15000);
    // bottom-callout link
    const gp = t.document.getElementById('gotoPrivacy');
    check('3.10 gotoPrivacy link present in app footer', !!gp);
    gp.click();
    await sleep(100);
    check('3.11 footer link opens the privacy tab', t.state().tab === 'priv');
    // privacy page CTA returns to the calculator
    const gc = t.document.getElementById('gotoCalc');
    check('3.12 gotoCalc button present on privacy page', !!gc);
    gc.click();
    await sleep(100);
    check('3.13 gotoCalc returns to summary', t.state().tab === 'sum');
    // navigation hopping stays stable (via the real routes: tabs, footer link, gear, settings link row)
    t.clickTab('about'); await sleep(80);
    t.clickTab('sum'); await sleep(80);
    t.document.getElementById('gotoPrivacy').click(); await sleep(80);
    t.document.getElementById('gotoCalc').click(); await sleep(80);
    t.document.getElementById('hdrSettings').click(); await sleep(80);
    t.document.getElementById('setPriv').click(); await sleep(80);
    check('3.14 navigation hopping ends on privacy without errors', t.state().tab === 'priv' && t.appText().includes('الخصوصية وحماية البيانات'));
    // loading gate: no zero-summary frame before the load settled
    const earlyZero = t.frames.filter(f => f.kind === 'ZERO-SUMMARY' && !f.dataLoaded);
    check('3.15 no zero-summary frame before data loaded', earlyZero.length === 0, JSON.stringify(earlyZero));
    t.dom.window.close();
  }

  // 4. Genuinely-empty account: empty state only after load; privacy tab works.
  console.log('\n-- 4. empty account: empty state after load + privacy tab --');
  {
    const t = await bootPriv({ startSession: true, seedRates: true });
    await sleep(150);
    check('4.1 skeleton while load pending', t.appText().includes('جاري تحميل بياناتك'));
    check('4.2 no below-nisab message while loading', !t.appText().includes('ما بلغش النصاب'));
    t.resolveLast(okRow(null)); // genuinely no row
    await sleep(400);
    check('4.3 new account sees the nisab setup screen first (A-02)', t.state().view === 'setup' && t.appText().includes('أساس النصاب'));
    const cont = t.document.getElementById('setupContinue');
    check('4.3b setup continue present', !!cont);
    cont.click();
    await sleep(150);
    check('4.3c empty state shown after setup', t.appText().includes('ما بلغش النصاب'));
    const earlyZero = t.frames.filter(f => f.kind === 'ZERO-SUMMARY' && !f.dataLoaded);
    check('4.4 no zero-summary frame before data loaded', earlyZero.length === 0, JSON.stringify(earlyZero));
    t.document.getElementById('hdrSettings').click();
    t.document.getElementById('setPriv').click();
    await sleep(100);
    const missing = KEY_PHRASES.filter(p => !t.appText().includes(p));
    check('4.5 privacy tab renders on empty account', missing.length === 0, 'missing: ' + missing.join(' | '));
    t.dom.window.close();
  }

  // 5. Load failure keeps the error card; privacy overlay is unaffected.
  console.log('\n-- 5. load failure: error card, no zero frame --');
  {
    const t = await bootPriv({ startSession: false, seedRates: true });
    t.fireSignIn();
    await sleep(150); t.resolveLast(ERR);
    await sleep(500); t.resolveLast(ERR);
    await sleep(1400); t.resolveLast(ERR);
    await sleep(400);
    check('5.1 error card shown', t.appText().includes('تعذر تحميل بياناتك'));
    check('5.2 no below-nisab message on load failure', !t.appText().includes('ما بلغش النصاب'));
    const earlyZero = t.frames.filter(f => f.kind === 'ZERO-SUMMARY' && !f.dataLoaded);
    check('5.3 no zero-summary frame at any point', earlyZero.length === 0, JSON.stringify(earlyZero));
    t.dom.window.close();
  }

  process.exitCode = summary('privacy');
})();
