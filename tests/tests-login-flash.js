// Login-transition flash tests.
//
// The bug (live, reproduced twice, intermittent): on the LOGIN transition the
// first post-sign-in frame painted the full app with the Summary at all-zero
// figures and "مالك ما بلغش النصاب", even though the account had data.
// Root cause (confirmed by reproduction): a failed cloud load at login
// un-gated the app — the old firstLoad() set dataLoaded=true in a finally,
// so any render after a failed load painted the empty state as if the
// account were empty (and the old test 6 even asserted that behaviour).
// Fix: the gate flag is set ONLY on a SUCCESSFUL load for the current
// session; transient failures retry automatically (2 extra attempts);
// persistent failure shows an error card with a retry button, never the
// zero summary; a stale load superseded by a session change is discarded;
// concurrent firstLoad() calls are single-flight per session.
const fs = require('fs');
const { JSDOM } = require('jsdom');
const { ev, check, summary } = require('./harness');

const path = require('path');
const HTML = process.argv[2] || (fs.existsSync(path.join(__dirname, '..', 'index.html')) ? path.join(__dirname, '..', 'index.html') : '/home/hatch/workspace/zakaty-web/index.html');
const CLOUD_DATA = {
  settings: { base: 'EGP', karat: '24', mode: 'gold', goldPrice: '', grams: '85', manualNisab: '', hawlStart: '' },
  incomes: [],
  assets: [{ id: 'a1', kind: 'cash', name: 'مدخرات', amount: 600000, ccy: 'EGP', ownedDate: '2025-06-15' }],
  pays: [],
};
const EMPTY_DATA = {
  settings: { base: 'EGP', karat: '24', mode: 'manual', goldPrice: '', grams: '85', manualNisab: '100000', hawlStart: '' },
  incomes: [], assets: [], pays: [],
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

async function bootFlash({ startSession, seedRates, fetchMode }) {
  const loadCalls = [];
  const fetchDef = deferred();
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
      if (fetchMode === 'deferred') {
        window.fetch = (url) => {
          if (String(url).includes('exchange-rates')) return fetchDef.promise.then(() => ({ ok: true, json: async () => ({ data: { rates: { EGP: 48, SAR: 3.75 } } }) }));
          if (String(url).includes('PAXG')) return fetchDef.promise.then(() => ({ ok: true, json: async () => ({ price: 4000, time: '2026-12-03T00:00:00Z' }) }));
          return Promise.reject(new Error('no network'));
        };
      } else {
        window.fetch = () => Promise.reject(new Error('no network'));
      }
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
  // Frame tripwire: record every #app paint with its kind + state. A
  // ZERO-SUMMARY frame while this test's account HAS data is the bug.
  const frames = [];
  let armed = false;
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
    try { st = JSON.parse(window.eval(`JSON.stringify({view:S.view, dataLoaded:S.dataLoaded, loadError:S.loadError, ratePhase:S.ratePhase, hasRates:hasRates(), assets:S.assets.length, due:calc().due})`)); } catch (e) { st = { err: String(e) }; }
    frames.push({ kind: classify(), armed, ...st });
  };
  const obs = new window.MutationObserver(() => snap());
  obs.observe(document.getElementById('app'), { childList: true, subtree: true, characterData: true });
  await sleep(150);
  const lastLoad = () => loadCalls[loadCalls.length - 1];
  return {
    dom, window, document, fetchDef, frames, snap, loadCalls,
    arm: (v) => { armed = v; },
    zeroSeen: () => frames.filter(f => f.armed && f.kind === 'ZERO-SUMMARY'),
    authCb: () => authCb,
    fireSignIn: (sess) => authCb && authCb('SIGNED_IN', sess || window.__SESSION),
    fireSignOut: () => authCb && authCb('SIGNED_OUT', null),
    appText: () => (document.getElementById('app') || {}).textContent || '',
    state: () => JSON.parse(window.eval(`JSON.stringify({view:S.view, dataLoaded:S.dataLoaded, loadError:S.loadError, ratePhase:S.ratePhase, hasRates:hasRates(), assets:S.assets.length, due:calc().due})`)),
    // resolve the most recent pending load call with a result
    resolveLast: (res) => { const d = lastLoad(); if (d) d.resolve(res); },
    rejectLast: (e) => { const d = lastLoad(); if (d) d.reject(e); },
    loadCallCount: () => loadCalls.length,
  };
}

(async () => {
  // 1. Login: load fails once, succeeds on retry -> correct app, no zero frame.
  console.log('\n-- 1. login, load fails once then succeeds on retry --');
  {
    const t = await bootFlash({ startSession: false, seedRates: true, fetchMode: 'reject' });
    t.arm(true);
    t.fireSignIn();
    await sleep(150);
    check('1.1 skeleton while first attempt pending', t.appText().includes('جاري تحميل بياناتك'));
    t.resolveLast(ERR);
    await sleep(600); // retry delay 400ms -> attempt 2 pending
    check('1.2 still skeleton during retry', t.appText().includes('جاري تحميل بياناتك'));
    t.resolveLast(okRow(CLOUD_DATA));
    await sleep(400);
    check('1.3 after retry success, due = 15000', t.state().due === 15000, JSON.stringify(t.state()));
    check('1.4 header shows due', t.appText().includes('الزكاة المستحقة'));
    check('1.5 no zero-summary frame at any point', t.zeroSeen().length === 0, JSON.stringify(t.zeroSeen()));
    check('1.6 two load attempts were made', t.loadCallCount() === 2, 'calls=' + t.loadCallCount());
    t.dom.window.close();
  }

  // 2. Login: load fails persistently -> error card, then retry button works.
  console.log('\n-- 2. login, load fails persistently -> error card + retry --');
  {
    const t = await bootFlash({ startSession: false, seedRates: true, fetchMode: 'reject' });
    t.arm(true);
    t.fireSignIn();
    await sleep(150); t.resolveLast(ERR);       // attempt 1
    await sleep(500); t.resolveLast(ERR);       // attempt 2 (after 400ms delay)
    await sleep(1400); t.resolveLast(ERR);      // attempt 3 (after 1200ms delay)
    await sleep(400);
    check('2.1 error card shown', t.appText().includes('تعذر تحميل بياناتك'));
    check('2.2 retry button present', !!t.document.getElementById('retryLoad'));
    check('2.3 NO below-nisab message', !t.appText().includes('ما بلغش النصاب'));
    check('2.4 NO summary facts', !t.document.querySelector('.facts'));
    check('2.5 dataLoaded stays false', t.state().dataLoaded === false);
    check('2.6 no zero-summary frame at any point', t.zeroSeen().length === 0, JSON.stringify(t.zeroSeen()));
    // now the network recovers: click retry, load succeeds
    t.document.getElementById('retryLoad').click();
    await sleep(200);
    t.resolveLast(okRow(CLOUD_DATA));
    await sleep(400);
    check('2.7 after retry success, due = 15000', t.state().due === 15000, JSON.stringify(t.state()));
    check('2.8 error card gone', !t.appText().includes('تعذر تحميل بياناتك'));
    t.dom.window.close();
  }

  // 3. Login: loadState THROWS persistently -> error card, no crash, no zero frame.
  console.log('\n-- 3. login, load throws persistently -> error card --');
  {
    const t = await bootFlash({ startSession: false, seedRates: true, fetchMode: 'reject' });
    t.arm(true);
    t.fireSignIn();
    await sleep(150); t.rejectLast(new Error('network down'));
    await sleep(500); t.rejectLast(new Error('network down'));
    await sleep(1400); t.rejectLast(new Error('network down'));
    await sleep(400);
    check('3.1 error card shown (throw path)', t.appText().includes('تعذر تحميل بياناتك'));
    check('3.2 NO below-nisab message (throw path)', !t.appText().includes('ما بلغش النصاب'));
    check('3.3 no zero-summary frame at any point', t.zeroSeen().length === 0, JSON.stringify(t.zeroSeen()));
    t.dom.window.close();
  }

  // 4. Login: slow load + slow fetch, cached rates -> skeleton until both settle.
  console.log('\n-- 4. login, slow load + slow fetch, cached rates --');
  {
    const t = await bootFlash({ startSession: false, seedRates: true, fetchMode: 'deferred' });
    t.arm(true);
    t.fireSignIn();
    await sleep(200);
    check('4.1 skeleton while load pending', t.appText().includes('جاري تحميل بياناتك'));
    t.resolveLast(okRow(CLOUD_DATA));
    await sleep(400);
    check('4.2 due = 15000 once loaded', t.state().due === 15000, JSON.stringify(t.state()));
    check('4.3 no zero-summary frame', t.zeroSeen().length === 0, JSON.stringify(t.zeroSeen()));
    t.fetchDef.resolve(); // let the price fetch finish too
    await sleep(300);
    check('4.4 still correct after rates settle', t.state().due === 15000);
    t.dom.window.close();
  }

  // 5. Login: slow load + slow fetch, NO cached rates -> skeleton until rates settle.
  console.log('\n-- 5. login, slow load + slow fetch, no cached rates --');
  {
    const t = await bootFlash({ startSession: false, seedRates: false, fetchMode: 'deferred' });
    t.arm(true);
    t.fireSignIn();
    await sleep(200);
    t.resolveLast(okRow(CLOUD_DATA));
    await sleep(300);
    check('5.1 skeleton while rates pending', t.appText().includes('جاري تحميل بياناتك'));
    check('5.2 NO below-nisab message while rates pending', !t.appText().includes('ما بلغش النصاب'));
    t.fetchDef.resolve();
    await sleep(400);
    check('5.3 due = 15000 after rates settle', t.state().due === 15000, JSON.stringify(t.state()));
    check('5.4 no zero-summary frame', t.zeroSeen().length === 0, JSON.stringify(t.zeroSeen()));
    t.dom.window.close();
  }

  // 6. Session change mid-load: stale result discarded, no zero frame.
  console.log('\n-- 6. session change mid-load discards stale result --');
  {
    const t = await bootFlash({ startSession: false, seedRates: true, fetchMode: 'reject' });
    t.arm(true);
    const user1 = { user: { id: 'user-1', email: 'one@example.com' } };
    const user2 = { user: { id: 'user-2', email: 'two@example.com' } };
    t.fireSignIn(user1);
    await sleep(150);
    const staleLoad = t.loadCalls[0]; // user-1's pending load — must be discarded
    t.fireSignOut();
    await sleep(100);
    t.fireSignIn(user2);
    await sleep(150);
    // user-1's load finally resolves WITH data — must be discarded
    staleLoad.resolve(okRow(CLOUD_DATA));
    await sleep(500);
    check('6.1 stale load not applied (assets still 0)', t.state().assets === 0, JSON.stringify(t.state()));
    check('6.2 no error card for superseded load', !t.appText().includes('تعذر تحميل بياناتك'));
    check('6.3 no zero-summary frame', t.zeroSeen().length === 0, JSON.stringify(t.zeroSeen()));
    // user-2's own load resolves with data
    t.resolveLast(okRow(CLOUD_DATA));
    await sleep(400);
    check('6.4 user-2 data applied, due = 15000', t.state().due === 15000 && t.state().assets === 1, JSON.stringify(t.state()));
    t.dom.window.close();
  }

  // 7. Genuinely-empty account: empty state only AFTER load completes.
  console.log('\n-- 7. genuinely empty account shows empty state only after load --');
  {
    const t = await bootFlash({ startSession: true, seedRates: true, fetchMode: 'reject' });
    await sleep(150);
    check('7.1 skeleton while load pending', t.appText().includes('جاري تحميل بياناتك'));
    check('7.2 NO below-nisab message while pending', !t.appText().includes('ما بلغش النصاب'));
    t.resolveLast(okRow(EMPTY_DATA));
    await sleep(300);
    check('7.3 empty state shown after load', t.appText().includes('ما بلغش النصاب'));
    check('7.4 app view rendered', t.state().view === 'app');
    t.dom.window.close();
  }

  // 8. Reload path with deferred load + deferred fetch.
  console.log('\n-- 8. reload: skeleton until load + rates settle --');
  {
    const t = await bootFlash({ startSession: true, seedRates: false, fetchMode: 'deferred' });
    t.arm(true);
    await sleep(150);
    check('8.1 skeleton while load pending', t.appText().includes('جاري تحميل بياناتك'));
    t.resolveLast(okRow(CLOUD_DATA));
    await sleep(300);
    check('8.2 skeleton while rates pending', t.appText().includes('جاري تحميل بياناتك'));
    t.fetchDef.resolve();
    await sleep(400);
    check('8.3 due = 15000 after settle', t.state().due === 15000, JSON.stringify(t.state()));
    check('8.4 no zero-summary frame', t.zeroSeen().length === 0, JSON.stringify(t.zeroSeen()));
    t.dom.window.close();
  }

  // 9. Sign-out resets the gate (loadError cleared, no leak into next session).
  console.log('\n-- 9. sign-out clears loadError; next login loads clean --');
  {
    const t = await bootFlash({ startSession: false, seedRates: true, fetchMode: 'reject' });
    t.arm(true);
    t.fireSignIn();
    await sleep(150); t.resolveLast(ERR);
    await sleep(500); t.resolveLast(ERR);
    await sleep(1400); t.resolveLast(ERR);
    await sleep(400);
    check('9.1 error card shown', t.appText().includes('تعذر تحميل بياناتك'));
    t.fireSignOut();
    await sleep(200);
    check('9.2 auth view after sign-out', t.state().view === 'auth');
    check('9.3 loadError cleared', t.state().loadError === '');
    t.fireSignIn();
    await sleep(150);
    check('9.4 skeleton (not error card) on fresh login', t.appText().includes('جاري تحميل بياناتك') && !t.appText().includes('تعذر تحميل بياناتك'));
    t.resolveLast(okRow(CLOUD_DATA));
    await sleep(400);
    check('9.5 next login loads fine, due = 15000', t.state().due === 15000, JSON.stringify(t.state()));
    t.dom.window.close();
  }

  // 10. Price-refresh renders during a failed load never paint the zero summary.
  console.log('\n-- 10. refreshRates during failed load keeps error card --');
  {
    const t = await bootFlash({ startSession: false, seedRates: true, fetchMode: 'reject' });
    t.arm(true);
    t.fireSignIn();
    await sleep(150); t.resolveLast(ERR);
    await sleep(500); t.resolveLast(ERR);
    await sleep(1400); t.resolveLast(ERR);
    await sleep(400);
    check('10.1 error card shown', t.appText().includes('تعذر تحميل بياناتك'));
    t.window.eval('refreshRates(false)');
    await sleep(200);
    t.window.eval('render()');
    check('10.2 still error card after price refresh + manual render', t.appText().includes('تعذر تحميل بياناتك'));
    check('10.3 NO below-nisab message', !t.appText().includes('ما بلغش النصاب'));
    check('10.4 no zero-summary frame', t.zeroSeen().length === 0, JSON.stringify(t.zeroSeen()));
    t.dom.window.close();
  }

  // 11. Repeat the login 3x with different timings (intermittent bug) — no zero frame in any run.
  console.log('\n-- 11. repeated logins, varied timings --');
  {
    const variants = [
      { name: 'fast load, slow fetch, cached', seedRates: true, fetchMode: 'deferred', loadAt: 60, fetchAt: 900 },
      { name: 'slow load, fast fetch, cached', seedRates: true, fetchMode: 'deferred', loadAt: 500, fetchAt: 100 },
      { name: 'slow load, slow fetch, uncached', seedRates: false, fetchMode: 'deferred', loadAt: 500, fetchAt: 900 },
    ];
    for (let i = 0; i < variants.length; i++) {
      const v = variants[i];
      const t = await bootFlash({ startSession: false, seedRates: v.seedRates, fetchMode: v.fetchMode });
      t.arm(true);
      t.fireSignIn();
      await sleep(v.loadAt);
      t.resolveLast(okRow(CLOUD_DATA));
      await sleep(150);
      if (v.fetchAt > 150) { await sleep(v.fetchAt - 150); t.fetchDef.resolve(); }
      else t.fetchDef.resolve();
      await sleep(400);
      check(`11.${i + 1} ${v.name}: due = 15000`, t.state().due === 15000, JSON.stringify(t.state()));
      check(`11.${i + 1} ${v.name}: no zero-summary frame`, t.zeroSeen().length === 0, JSON.stringify(t.zeroSeen()));
      t.dom.window.close();
    }
  }

  process.exitCode = summary('login-transition flash');
})();
