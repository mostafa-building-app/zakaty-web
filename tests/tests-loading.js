// Loading-state gating tests for the transient empty-state flash fix.
// Drives the REAL page in jsdom with a DELAYED Supabase load and a
// captured onAuthStateChange callback, so the pre-load render can be
// inspected exactly as a real login/reload would show it.
//
// Bug: on login (and reload) the Summary briefly rendered the empty state
// (all 0 جنيه + "مالك ما بلغش النصاب") before saved data arrived.
// Fix: render() shows the loading skeleton until the first load completes
// (Supabase data + a rates attempt settled), and the app view is gated on it.
const fs = require('fs');
const { JSDOM } = require('jsdom');
const { ev, $, check, summary } = require('./harness');

const path = require('path');
const HTML = process.argv[2] || (fs.existsSync(path.join(__dirname, '..', 'index.html')) ? path.join(__dirname, '..', 'index.html') : '/home/hatch/workspace/zakaty-web/index.html');

function deferred() {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

const SESSION = { user: { id: 'test-user', email: 'test@example.com' } };
const CLOUD_DATA = {
  settings: { base: 'EGP', karat: '24', mode: 'manual', goldPrice: '', grams: '85', manualNisab: '100000', hawlStart: '' },
  incomes: [],
  assets: [{ id: 'a1', kind: 'cash', name: 'مدخرات', amount: 200000, ccy: 'EGP', ownedDate: '2025-06-15' }],
  pays: [],
};
const SMALL_DATA = {
  settings: { base: 'EGP', karat: '24', mode: 'manual', goldPrice: '', grams: '85', manualNisab: '100000', hawlStart: '' },
  incomes: [],
  assets: [{ id: 'a1', kind: 'cash', name: 'مدخرات', amount: 1000, ccy: 'EGP', ownedDate: '2025-06-15' }],
  pays: [],
};

async function bootCustom({ startSession, fetchMode }) {
  const html = fs.readFileSync(HTML, 'utf8');
  const loadDef = deferred();
  const fetchDef = deferred();
  let authCb = null;
  const dom = new JSDOM(html, {
    url: 'http://localhost/',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(window) {
      window.alert = () => {};
      window.confirm = () => true;
      window.scrollTo = () => {};
      if (fetchMode === 'deferred') {
        window.fetch = (url) => {
          if (String(url).includes('exchange-rates')) return fetchDef.promise.then(() => ({ ok: true, json: async () => ({ data: { rates: { EGP: 48, SAR: 3.75 } } }) }));
          if (String(url).includes('PAXG')) return fetchDef.promise.then(() => ({ ok: true, json: async () => ({ price: 4000, time: '2026-12-03T00:00:00Z' }) }));
          return Promise.reject(new Error('no network in tests'));
        };
      } else {
        window.fetch = () => Promise.reject(new Error('no network in tests'));
      }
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
            select: () => ({ eq: () => ({ maybeSingle: () => loadDef.promise }) }),
            upsert: async () => ({ error: null }),
          }),
        }),
      };
    },
  });
  const { window } = dom;
  const document = window.document;
  // let boot() reach its first await (getSession -> firstLoad -> loadState)
  await new Promise(r => setTimeout(r, 150));
  return {
    dom, window, document, loadDef, fetchDef,
    authCb: () => authCb,
    resolveLoad: (row) => loadDef.resolve({ data: row ? { data: row } : null, error: null }),
    fireSignIn: () => authCb && authCb('SIGNED_IN', SESSION),
    // NOTE: read only #app's text — body also contains the inline <script>
    // source, which itself holds strings like "ما بلغش النصاب" and
    // "جاري تحميل بياناتك…" and would false-positive every absence check.
    bodyText: () => (document.getElementById('app') || {}).textContent || '',
    calc: () => JSON.parse(ev(window, 'JSON.stringify(calc())')),
  };
}

async function tick(ms = 60) { await new Promise(r => setTimeout(r, ms)); }

(async () => {
  // ============ 1. LOGIN PATH (the main flash) ============
  console.log('\n-- 1. login: skeleton until load resolves --');
  {
    const t = await bootCustom({ startSession: false });
    check('1.0 starts on auth view', ev(t.window, 'S.view') === 'auth');
    t.fireSignIn();
    await tick(120);
    check('1.1 after sign-in, skeleton visible while load pending', t.bodyText().includes('جاري تحميل بياناتك'));
    check('1.2 NO below-nisab message while load pending', !t.bodyText().includes('ما بلغش النصاب'));
    check('1.3 NO zero-figure summary while load pending', !t.document.querySelector('.facts'));
    check('1.4 dataLoaded still false while load pending', ev(t.window, 'S.dataLoaded') === false);
    t.resolveLoad(CLOUD_DATA);
    await tick(300);
    check('1.5 after load, skeleton gone', !t.bodyText().includes('جاري تحميل بياناتك'));
    check('1.6 after load, due = 5000', t.calc().due === 5000, JSON.stringify(t.calc()));
    check('1.7 header shows due, not the default headline', t.bodyText().includes('الزكاة المستحقة'));
    check('1.8 no below-nisab message once loaded with data', !t.bodyText().includes('ما بلغش النصاب'));
    t.dom.window.close();
  }

  // ============ 2. BOOT/RELOAD PATH with delayed load ============
  console.log('\n-- 2. reload: skeleton until load resolves --');
  {
    const t = await bootCustom({ startSession: true });
    check('2.1 skeleton visible while load pending', t.bodyText().includes('جاري تحميل بياناتك'));
    check('2.2 NO below-nisab message while load pending', !t.bodyText().includes('ما بلغش النصاب'));
    check('2.3 NO zero-figure summary while load pending', !t.document.querySelector('.facts'));
    t.resolveLoad(CLOUD_DATA);
    await tick(300);
    check('2.4 after load, due = 5000', t.calc().due === 5000);
    check('2.5 after load, skeleton gone', !t.bodyText().includes('جاري تحميل بياناتك'));
    t.dom.window.close();
  }

  // ============ 3. GENUINELY EMPTY ACCOUNT ============
  // (manual nisab, so the nisab is known and the true empty state is the
  // below-nisab message — with gold mode + no rates the app would instead
  // show "حدّد النصاب الأول", which is also correct but not what we test here)
  console.log('\n-- 3. genuinely empty account: empty state shown, but only after load --');
  {
    const t = await bootCustom({ startSession: true });
    check('3.1 skeleton while load pending', t.bodyText().includes('جاري تحميل بياناتك'));
    t.resolveLoad({ settings: { base: 'EGP', karat: '24', mode: 'manual', goldPrice: '', grams: '85', manualNisab: '100000', hawlStart: '' }, incomes: [], assets: [], pays: [] });
    await tick(300);
    check('3.2 skeleton gone after load', !t.bodyText().includes('جاري تحميل بياناتك'));
    check('3.3 empty state IS shown after load completes', t.bodyText().includes('ما بلغش النصاب'));
    check('3.4 app view rendered', ev(t.window, 'S.view') === 'app');
    t.dom.window.close();
  }

  // ============ 4. BELOW NISAB, shown only after load ============
  console.log('\n-- 4. below nisab: message only after load --');
  {
    const t = await bootCustom({ startSession: true });
    check('4.1 NO below-nisab message while load pending', !t.bodyText().includes('ما بلغش النصاب'));
    t.resolveLoad(SMALL_DATA);
    await tick(300);
    check('4.2 below-nisab message shown after load', t.bodyText().includes('ما بلغش النصاب'));
    check('4.3 due = 0 for small savings', t.calc().due === 0);
    t.dom.window.close();
  }

  // ============ 5. RATES GATE: data loaded, rates still pending ============
  console.log('\n-- 5. rates gate: skeleton persists until prices settle --');
  {
    const t = await bootCustom({ startSession: true, fetchMode: 'deferred' });
    t.resolveLoad(CLOUD_DATA); // data arrives, but the rates fetch is still pending
    await tick(200);
    // firstLoad is now inside the rates wait (5s race); a manual render must
    // still show the skeleton, not zero figures / below-nisab.
    ev(t.window, 'render()');
    check('5.1 skeleton still shown while rates pending', t.bodyText().includes('جاري تحميل بياناتك'));
    check('5.2 NO below-nisab message while rates pending', !t.bodyText().includes('ما بلغش النصاب'));
    check('5.3 NO summary facts while rates pending', !t.document.querySelector('.facts'));
    t.fetchDef.resolve(); // let the Coinbase fetches complete
    await tick(400);
    check('5.4 after rates settle, due = 5000', t.calc().due === 5000);
    check('5.5 after rates settle, skeleton gone', !t.bodyText().includes('جاري تحميل بياناتك'));
    check('5.6 rates now live', ev(t.window, `S.ratePhase`) === 'ok');
    t.dom.window.close();
  }

  // ============ 6. LOAD ERROR: error card, never the zero summary ============
  // (was: "app still becomes usable" — that expectation WAS the bug: a failed
  // load set dataLoaded in a finally and un-gated the app, so the first
  // post-login frame painted the empty state as if the account were empty.
  // Now a failed load shows an error card with retry instead.)
  console.log('\n-- 6. load error: error card, never the zero summary --');
  {
    const t = await bootCustom({ startSession: true });
    t.loadDef.resolve({ data: null, error: { message: 'boom' } });
    await tick(2600); // retries at ~0/400/1600ms must exhaust first
    check('6.1 error card shown after failed load', t.bodyText().includes('تعذر تحميل بياناتك'));
    check('6.2 retry button present', !!t.document.getElementById('retryLoad'));
    check('6.3 NO below-nisab message after failed load', !t.bodyText().includes('ما بلغش النصاب'));
    check('6.4 NO summary facts after failed load', !t.document.querySelector('.facts'));
    check('6.5 app figures still gated (dataLoaded false)', ev(t.window, 'S.dataLoaded') === false);
    t.dom.window.close();
  }

  process.exitCode = summary('loading-state gating');
})();
