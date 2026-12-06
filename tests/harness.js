// jsdom harness for zakaty-web/index.html
// Loads the real page with a stubbed Supabase client (fake logged-in session,
// empty cloud state) and no network, then lets tests drive the real DOM and
// the page's own globals (S, calc, render, ...).
const fs = require('fs');
const { JSDOM } = require('jsdom');

async function bootApp(htmlPath) {
  const html = fs.readFileSync(htmlPath, 'utf8');
  const dom = new JSDOM(html, {
    url: 'http://localhost/',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(window) {
      window.fetch = () => Promise.reject(new Error('no network in tests'));
      window.alert = () => {};
      window.confirm = () => true;
      window.scrollTo = () => {};
      const session = { user: { id: 'test-user', email: 'test@example.com' } };
      window.supabase = {
        createClient: () => ({
          auth: {
            getSession: async () => ({ data: { session } }),
            onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
            signInWithPassword: async () => ({ error: null }),
            signUp: async () => ({ data: { session: null }, error: null }),
            signOut: async () => ({}),
            resetPasswordForEmail: async () => ({ error: null }),
            updateUser: async () => ({ error: null }),
          },
          from: () => ({
            select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
            upsert: async () => ({ error: null }),
          }),
        }),
      };
    },
  });
  const { window } = dom;
  // let async boot() finish: getSession -> loadState -> render (+ rates fail fast)
  await new Promise(r => setTimeout(r, 400));
  // A new (empty-cloud) account is routed to the first-run nisab-basis
  // setup screen; tests drive the app view, so normalize to it here.
  // The setup screen itself is covered by tests-phases12.js.
  if (ev(window, 'S.view') === 'setup') {
    ev(window, `S.st.setupSeen=true; S.view='app'; render();`);
  }
  return { dom, window, document: window.document };
}

// --- small helpers used by the test files ---
function ev(window, code) { return window.eval(code); }
function $(document, sel) { return document.querySelector(sel); }
function click(document, sel) {
  const el = document.querySelector(sel);
  if (!el) throw new Error('missing element: ' + sel);
  el.click();
}
function setInput(window, document, sel, value) {
  const el = document.querySelector(sel);
  if (!el) throw new Error('missing element: ' + sel);
  el.value = value;
  el.dispatchEvent(new window.Event('input', { bubbles: true }));
  el.dispatchEvent(new window.Event('change', { bubbles: true }));
}
function setSelect(window, document, sel, value) {
  const el = document.querySelector(sel);
  if (!el) throw new Error('missing element: ' + sel);
  el.value = String(value);
  el.dispatchEvent(new window.Event('change', { bubbles: true }));
}
// Pick a radio option by group name + value (used by the kind-card grid,
// which replaced the old kind <select>): clicks the radio, which fires
// change, exactly like a user tapping the card.
function pickRadio(document, name, value) {
  const el = document.querySelector(`input[name="${name}"][value="${value}"]`);
  if (!el) throw new Error('missing radio: ' + name + ' ' + value);
  el.click();
}
function text(document, sel) {
  const el = document.querySelector(sel);
  return el ? el.textContent : null;
}
let failures = 0;
function check(name, cond, extra) {
  if (cond) console.log('  PASS  ' + name);
  else { failures++; console.log('  FAIL  ' + name + (extra !== undefined ? '  :: ' + extra : '')); }
}
function summary(label) {
  console.log(failures === 0 ? `\nALL PASS (${label})` : `\n${failures} FAILURE(S) (${label})`);
  return failures;
}

module.exports = { bootApp, ev, $, click, setInput, setSelect, pickRadio, text, check, summary };
