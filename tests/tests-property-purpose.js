// jsdom test suite for property purpose (home-kind items), 4 Dec 2026.
// Design (user-requested, 4 Dec): a home-kind item is not always personal
// use. Purpose selector on the properties form (same pattern as goldPurpose /
// investPurpose), stored on the item, default 'personal' for legacy items:
// - 'personal' (default): personal use — value exempt (current behavior).
// - 'rented': rented out for income — value exempt, saved rent is zakatable
//   as cash (Egyptian Dar al-Ifta fatwa 5577/2021); no rent tracking built.
// - 'invest': held for investment/sale (trading) — zakatable at full value.
// Drives the REAL rendered DOM and the page's own calc()/state.
const fs = require('fs');
const { bootApp, ev, $, click, setInput, setSelect, text, check, summary } = require('./harness');

const path = require('path');
const HTML = process.argv[2] || (fs.existsSync(path.join(__dirname, '..', 'index.html')) ? path.join(__dirname, '..', 'index.html') : '/home/hatch/workspace/zakaty-web/index.html');

function fresh(window, basis) {
  ev(window, `S.st={base:'EGP',karat:'24',mode:'gold',nisabBasis:'${basis || 'gold'}',goldPrice:'',grams:'85',manualNisab:'',hawlStart:'2025-06-15'};
    S.assets=[]; S.pays=[]; S.incomes=[];
    S.fsv={kind:'cash',name:'',amount:'',ccy:'EGP',grams:'',karat:'21',ownedDate:'',hawlToday:true,goldPurpose:'save',collectible:'sure',investPurpose:'trade',homePurpose:'personal',totalBalance:''};
    S.fpr={kind:'home',name:'',amount:'',ccy:'EGP',grams:'',karat:'21',ownedDate:'',hawlToday:true,goldPurpose:'save',collectible:'sure',investPurpose:'trade',homePurpose:'personal',totalBalance:''};
    S.fp={date:today(),to:'',amount:'',ccy:'EGP'}; S.formErr=''; S.fpDateErr=''; S.hawlErr='';
    S.editSav=null; S.editProp=null; S.editPay=null; S.sellId=null; S.sellForm={addCash:true,amount:'',date:today(),datePick:null}; S.sellErr=''; S.sellMsg=''; S.tab='sum'; render();`);
}
function calc(window) { return JSON.parse(ev(window, 'JSON.stringify(calc())')); }
function approx(a, b) { return Math.abs(a - b) < 0.01; }
function assets(window) { return JSON.parse(ev(window, 'JSON.stringify(S.assets)')); }
async function tick(ms = 30) { await new Promise(r => setTimeout(r, ms)); }

(async () => {
  const { dom, window, document } = await bootApp(HTML);
  check('app boots', ev(window, 'S.view') === 'app');

  // Live-ish rates: gold 3766.67 USD/oz, silver 46.4855 USD/oz, EGP 48 per USD.
  ev(window, `S.rates={ts:Date.now(),date:'2026-12-03',usd:{usd:1,egp:48,xau:${1 / 3766.67},xag:${1 / 46.4855}},fx:'live',gold:'live',silver:'live'}; S.ratePhase='ok'; render();`);
  const goldNisab = ev(window, 'goldGram(24)') * 85;
  const todayIso = ev(window, 'today()');
  console.log('gold nisab (85g) =', goldNisab, '| today =', todayIso);

  // ============ H1. HOME + INVEST = ZAKATABLE AT FULL VALUE ============
  console.log('\n-- H1. home held for investment/sale is zakatable --');
  fresh(window, 'gold');
  ev(window, `S.assets=[{id:'h1',kind:'home',name:'شقة استثمار',amount:600000,ccy:'EGP',ownedDate:'2025-06-15',homePurpose:'invest'}]; render();`);
  let c = calc(window);
  check('H1a home+invest 600,000, hawl complete: zakatable 600,000, due 15,000', approx(c.zakatable, 600000) && c.due === 15000 && c.exempt === 0, JSON.stringify(c));
  ev(window, `S.assets=[{id:'h1',kind:'home',name:'شقة استثمار',amount:400000,ccy:'EGP',ownedDate:'${todayIso}',homePurpose:'invest'},{id:'c1',kind:'cash',name:'حساب',amount:200000,ccy:'EGP',ownedDate:'2025-06-15'}]; render();`);
  c = calc(window);
  check('H1b home+invest 400,000 (hawl starts today) + cash 200,000 due: due 5,000, pending 10,000', approx(c.zakatable, 600000) && c.due === 5000 && c.pending === 10000 && c.hawlState === 'mixed', JSON.stringify(c));

  // ============ H2. HOME + RENTED = VALUE EXEMPT ============
  console.log('\n-- H2. rented home: value exempt even after its hawl --');
  fresh(window, 'gold');
  ev(window, `S.assets=[{id:'h1',kind:'home',name:'شقة مؤجرة',amount:800000,ccy:'EGP',ownedDate:'2025-06-15',homePurpose:'rented'}]; render();`);
  c = calc(window);
  check('H2a home+rented 800,000, hawl complete: exempt 800,000, zakatable 0, due 0', c.exempt === 800000 && c.zakatable === 0 && c.due === 0, JSON.stringify(c));

  // ============ H3. PERSONAL + LEGACY = EXEMPT ============
  console.log('\n-- H3. personal use and legacy homes stay exempt --');
  fresh(window, 'gold');
  ev(window, `S.assets=[{id:'h1',kind:'home',name:'بيت',amount:800000,ccy:'EGP',ownedDate:'2025-06-15',homePurpose:'personal'}]; render();`);
  c = calc(window);
  check('H3a home+personal: exempt 800,000, due 0', c.exempt === 800000 && c.zakatable === 0 && c.due === 0, JSON.stringify(c));
  ev(window, `S.assets=[{id:'h1',kind:'home',name:'بيت قديم',amount:1000000,ccy:'EGP',ownedDate:'2025-06-15'}]; render();`);
  c = calc(window);
  check('H3b legacy home (no purpose stored): still exempt, due 0', c.exempt === 1000000 && c.zakatable === 0 && c.due === 0, JSON.stringify(c));

  // ============ H4. PURPOSE SELECTOR IN THE FORM ============
  console.log('\n-- H4. purpose selector on the properties form --');
  fresh(window, 'gold');
  click(document, '[data-tab="prop"]');
  check('H4a purpose selector exists with 3 options, default personal', !!document.querySelector('#pr_homePurpose') && document.querySelectorAll('#pr_homePurpose option').length === 3 && document.querySelector('#pr_homePurpose').value === 'personal');
  check('H4a properties hint mentions choosing the property purpose', /حدّد غرض العقار/.test(document.body.textContent || ''));
  setSelect(window, document, '#pr_homePurpose', 'rented');
  check('H4b rented hint appears (Dar al-Ifta 5577/2021)', /فتوى 5577/.test(document.body.textContent || ''));
  setSelect(window, document, '#pr_homePurpose', 'invest');
  check('H4b invest hint appears', /المعد للبيع/.test(document.body.textContent || ''));
  setInput(window, document, '#pr_name', 'شقة استثمار');
  setInput(window, document, '#pr_amount', '600000');
  click(document, '#pr_add');
  let a = assets(window);
  check('H4c form add saves homePurpose invest', a.length === 1 && a[0].kind === 'home' && a[0].homePurpose === 'invest' && a[0].amount === 600000, JSON.stringify(a));
  c = calc(window);
  check('H4c added invest home: zakatable 600,000, PENDING 15,000 (hawl starts today)', approx(c.zakatable, 600000) && c.due === 0 && c.pending === 15000, JSON.stringify(c));
  check('H4c item line shows للاستثمار / للبيع (متاجرة)', /للاستثمار \/ للبيع/.test(document.body.textContent || ''));

  // ============ H5. EDIT CHANGES THE PURPOSE ============
  console.log('\n-- H5. edit loads and changes the purpose --');
  const hid = a[0].id;
  click(document, `[data-editask="ast:${hid}"]`);
  check('H5a edit loads the saved purpose into the selector', !!document.querySelector('#pr_homePurpose') && document.querySelector('#pr_homePurpose').value === 'invest');
  setSelect(window, document, '#pr_homePurpose', 'rented');
  click(document, '#pr_add');
  a = assets(window);
  check('H5b edit changes purpose to rented, keeps the item', a.length === 1 && a[0].id === hid && a[0].homePurpose === 'rented', JSON.stringify(a));
  c = calc(window);
  check('H5b after edit to rented: exempt 600,000, zakatable 0', c.exempt === 600000 && c.zakatable === 0 && c.due === 0, JSON.stringify(c));
  check('H5b item line shows مؤجر', /مؤجر/.test(document.body.textContent || ''));

  // ============ H6. PERSISTENCE + EXPORT ============
  console.log('\n-- H6. purpose survives load + save + export --');
  ev(window, `sb.from = () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { data: { settings: { base:'EGP', karat:'24', mode:'gold', nisabBasis:'gold', goldPrice:'', grams:'85', manualNisab:'', hawlStart:'2025-06-15' }, incomes:[], assets:[{id:'h1',kind:'home',name:'شقة استثمار',amount:600000,ccy:'EGP',ownedDate:'2025-06-15',homePurpose:'invest'}], pays:[] } }, error: null }) }) }), upsert: async () => ({ error: null }) });`);
  await ev(window, `loadState('test-user')`);
  ev(window, `render();`);
  c = calc(window);
  check('H6a after load: home+invest purpose kept, due 15,000', assets(window)[0].homePurpose === 'invest' && approx(c.zakatable, 600000) && c.due === 15000, JSON.stringify(c));
  ev(window, `window.__csv=null; window.downloadFile=(n,content,t)=>{window.__csv=content;};`);
  ev(window, `exportCSV();`);
  let csv = ev(window, 'window.__csv') || '';
  check('H6b CSV shows the invest purpose note', csv.includes('للاستثمار / للبيع'), csv.slice(0, 600));
  ev(window, `window.__saved=null; sb.from=()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:null,error:null})})}), upsert: async (row)=>{window.__saved=row; return {error:null};}});`);
  await ev(window, `saveNow()`);
  const savedHome = JSON.parse(ev(window, 'JSON.stringify(window.__saved.data.assets)')).find(x => x.id === 'h1');
  check('H6c saveNow payload keeps homePurpose', !!savedHome && savedHome.homePurpose === 'invest', JSON.stringify(savedHome));
  ev(window, `S.assets=[{id:'h1',kind:'home',name:'شقة مؤجرة',amount:800000,ccy:'EGP',ownedDate:'2025-06-15',homePurpose:'rented'}]; render();`);
  ev(window, `window.__csv=null; exportCSV();`);
  csv = ev(window, 'window.__csv') || '';
  check('H6d CSV shows the rented purpose note', csv.includes('مؤجر'), csv.slice(0, 600));
  ev(window, `sb.from = () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }), upsert: async () => ({ error: null }) });`);

  // ============ H7. TRADE + DEBT BEHAVIOR UNCHANGED ============
  console.log('\n-- H7. trade + debt behavior unchanged --');
  fresh(window, 'gold');
  ev(window, `S.assets=[{id:'t1',kind:'trade',name:'بضاعة',amount:600000,ccy:'EGP',ownedDate:'2025-06-15'},{id:'d1',kind:'debt',name:'قرض',amount:100000,ccy:'EGP',ownedDate:'2025-06-15'}]; render();`);
  c = calc(window);
  check('H7a trade zakatable 600,000, debt 100,000 deducted, due 12,500', approx(c.zakatable, 600000) && approx(c.debts, 100000) && c.due === 12500, JSON.stringify(c));

  dom.window.close();
  process.exitCode = summary('property purpose');
})().catch(e => { console.error(e); process.exit(1); });
