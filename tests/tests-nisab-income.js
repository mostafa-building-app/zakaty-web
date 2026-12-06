// jsdom test suite for the 4 Dec 2026 fixes for zakaty-web:
// FIX 1 — nisab basis is 85g of 24-karat gold, NOT 21k.
// FIX 2 — the old-income history section ("سجل الدخل السابق") is removed
// from the Savings page (data stays in storage + CSV export).
// Drives the REAL rendered DOM and the page's own calc()/state.
const fs = require('fs');
const { bootApp, ev, $, click, setInput, setSelect, text, check, summary } = require('./harness');

const path = require('path');
const HTML = process.argv[2] || (fs.existsSync(path.join(__dirname, '..', 'index.html')) ? path.join(__dirname, '..', 'index.html') : '/home/hatch/workspace/zakaty-web/index.html');

function fresh(window, basis) {
  ev(window, `S.st={base:'EGP',karat:'24',mode:'gold',nisabBasis:'${basis || 'lower'}',goldPrice:'',grams:'85',manualNisab:'',hawlStart:'2025-06-15'};
    S.assets=[]; S.pays=[]; S.incomes=[];
    S.fsv={kind:'cash',name:'',amount:'',ccy:'EGP',grams:'',karat:'21',ownedDate:'',hawlToday:true,goldPurpose:'save',collectible:'sure',investPurpose:'trade',totalBalance:''};
    S.fpr={kind:'home',name:'',amount:'',ccy:'EGP',grams:'',karat:'21',ownedDate:'',hawlToday:true,goldPurpose:'save',collectible:'sure',investPurpose:'trade',totalBalance:''};
    S.fp={date:today(),to:'',amount:'',ccy:'EGP'}; S.formErr=''; S.fpDateErr=''; S.hawlErr='';
    S.editSav=null; S.editProp=null; S.editPay=null; S.tab='sum'; render();`);
}
function calc(window) { return JSON.parse(ev(window, 'JSON.stringify(calc())')); }
function approx(a, b) { return Math.abs(a - b) < 0.01; }
async function tick(ms = 30) { await new Promise(r => setTimeout(r, ms)); }

(async () => {
  const { dom, window, document } = await bootApp(HTML);
  check('app boots', ev(window, 'S.view') === 'app');

  // Live-ish rates: gold 3766.67 USD/oz, silver 46.4855 USD/oz, EGP 48 per USD.
  ev(window, `S.rates={ts:Date.now(),date:'2026-12-03',usd:{usd:1,egp:48,xau:${1 / 3766.67},xag:${1 / 46.4855}},fx:'live',gold:'live',silver:'live'}; S.ratePhase='ok'; render();`);
  const g24 = ev(window, 'goldGram(24)');
  const goldNisab = g24 * 85;
  console.log('gold gram 24k =', g24, '| gold nisab (85g 24k) =', goldNisab);

  // ============ FIX 1. NISAB BASIS IS 85g 24k, NOT 21k ============
  console.log('\n-- N1. settings nisab note + karat dropdown --');
  fresh(window, 'gold');
  click(document, '[data-tab="set"]');
  let setText = document.body.textContent || '';
  check('N1 settings note states 85g 24k basis', /85 جم عيار 24/.test(setText), setText.slice(0, 600));
  check('N1 settings view has NO 21k nisab claim', !/عيار 21/.test(setText) && !/عيار ٢١/.test(setText));
  check('N1 no Dar-al-Ifta 21k sentence anywhere on settings', !/85 جم عيار 21/.test(setText));
  const karatOpts = [...document.querySelectorAll('#st_karat option')].map(o => o.value);
  check('N1 nisab karat dropdown has ONLY 24', karatOpts.join(',') === '24', karatOpts.join(','));

  console.log('\n-- N1b. About page consistent with 85g 24k --');
  click(document, '[data-tab="about"]');
  let aboutText = document.body.textContent || '';
  check('N1b About states 85g 24k gold', /85 جم ذهب عيار 24/.test(aboutText));
  check('N1b About has NO 21k nisab claim', !/عيار 21/.test(aboutText) && !/عيار ٢١/.test(aboutText));

  console.log('\n-- N2. stored nisab karat 21 migrates to 24 on load --');
  ev(window, `sb.from = () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { data: { settings: { base:'EGP', karat:'21', mode:'gold', goldPrice:'', grams:'85', manualNisab:'', hawlStart:'2025-06-15' }, incomes:[{id:'i1',source:'راتب',amount:50000,ccy:'EGP',date:'2025-01-15'}], assets:[], pays:[] } }, error: null }) }) }), upsert: async () => ({ error: null }) });`);
  await ev(window, `loadState('test-user')`);
  check('N2 legacy stored karat 21 migrates to 24', ev(window, 'S.st.karat') === '24', ev(window, 'S.st.karat'));
  check('N2 legacy nisabBasis migration still works (no basis stored -> gold)', ev(window, 'S.st.nisabBasis') === 'gold');
  let c = calc(window);
  check('N2 gold nisab after migration still 85 x 24k price', approx(c.nisabGold, goldNisab) && c.karatN === 24, JSON.stringify(c));
  check('N2 legacy incomes survive load (data kept)', ev(window, 'S.incomes.length') === 1);
  // restore the empty-cloud stub
  ev(window, `sb.from = () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }), upsert: async () => ({ error: null }) });`);
  // importBackup + draft restore carry the same sanitization (static check on the file)
  const src = fs.readFileSync(HTML, 'utf8');
  const karatSanitizations = (src.match(/if \(S\.st\.karat!=='24'\) S\.st\.karat='24';/g) || []).length;
  check('N2b karat sanitization present in loadState, importBackup and draft restore (3 sites)', karatSanitizations === 3, 'found ' + karatSanitizations);

  console.log('\n-- N3. gold nisab math unchanged: 85 x 24k PAXG price --');
  fresh(window, 'gold');
  c = calc(window);
  check('N3 gold-only nisab = 85 x 24k live price', approx(c.nisab, goldNisab) && approx(c.nisabGold, goldNisab) && c.karatN === 24, JSON.stringify(c));

  console.log('\n-- N4. per-item gold karat 21 still values correctly --');
  fresh(window, 'gold');
  ev(window, `S.assets=[{id:'g1',kind:'gold',name:'خاتم',grams:100,karat:21,ownedDate:'2025-06-15',goldPurpose:'save'}]; render();`);
  c = calc(window);
  const expected21 = 100 * g24 * (21 / 24);
  check('N4 100g 21k item = 100 x 24k price x 21/24', approx(c.zakatable, expected21), JSON.stringify(c) + ' expected ' + expected21);
  click(document, '[data-tab="sav"]');
  ev(window, `S.fsv.kind='gold'; render();`);
  const itemKaratOpts = [...document.querySelectorAll('[data-karat]')].map(o => o.getAttribute('data-karat'));
  check('N4 item karat chips offer 24/21/18', itemKaratOpts.join(',') === '24,21,18', itemKaratOpts.join(','));

  // ============ FIX 2. INCOME HISTORY SECTION REMOVED ============
  console.log('\n-- N5. income history section gone, data kept --');
  fresh(window, 'lower');
  click(document, '[data-tab="sav"]');
  check('N5a savings page has NO income history section (0 incomes)', !/سجل الدخل السابق/.test(document.body.textContent || ''));
  check('N5a savings page still renders (form + list)', !!document.querySelector('#sv_add') && /المدخرات/.test(document.body.textContent || ''));
  // legacy incomes present in storage: section still must not show
  ev(window, `S.incomes=[{id:'i1',source:'راتب',amount:50000,ccy:'EGP',date:'2025-01-15'},{id:'i2',source:'مكافأة',amount:12000,ccy:'EGP',date:'2025-03-02'}]; render();`);
  click(document, '[data-tab="sav"]');
  check('N5b savings page has NO income history section (legacy incomes stored)', !/سجل الدخل السابق/.test(document.body.textContent || ''));
  check('N5b legacy incomes still in state (not deleted)', ev(window, 'S.incomes.length') === 2);
  click(document, '[data-tab="sum"]');
  const facts = [...document.querySelectorAll('.fact')].map(f => f.textContent.replace(/\s+/g, ' ').trim());
  check('N5c summary has NO إجمالي الدخل السابق المسجل fact', !facts.some(x => x.startsWith('إجمالي الدخل السابق المسجل')), JSON.stringify(facts));
  check('N5c summary has NO دخل سعر عملته مش متاح fact', !facts.some(x => x.startsWith('دخل سعر عملته مش متاح')));

  console.log('\n-- N5d. incomes still in CSV export + cloud save --');
  ev(window, `window.__csv=null; window.downloadFile=(n,content,t)=>{window.__csv=content;};`);
  ev(window, `exportCSV();`);
  const csv = ev(window, 'window.__csv') || '';
  check('N5d CSV still has الدخل السابق section', csv.includes('الدخل السابق') && csv.includes('راتب') && csv.includes('50000'), csv.slice(0, 400));
  ev(window, `window.__saved=null; sb.from=()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:null,error:null})})}), upsert: async (row)=>{window.__saved=row; return {error:null};}});`);
  await ev(window, `saveNow()`);
  check('N5d saveNow payload still includes incomes', ev(window, 'window.__saved && window.__saved.data.incomes.length') === 2, JSON.stringify(ev(window, 'window.__saved && window.__saved.data.incomes')));

  // ============ N6. REGRESSION SPOT CHECK ============
  console.log('\n-- N6. regression spot check --');
  fresh(window, 'gold');
  ev(window, `S.assets=[{id:'a1',kind:'cash',name:'x',amount:600000,ccy:'EGP',ownedDate:'2025-06-15'}]; render();`);
  c = calc(window);
  check('N6 600,000 EGP dated 15 Jun 2025 -> due 15,000', c.due === 15000, JSON.stringify(c));
  ev(window, `S.pays=[{id:'p1',date:today(),to:'فقير',amount:5000,ccy:'EGP'}]; render();`);
  c = calc(window);
  check('N6 5,000 payment -> 10,000 remaining', c.left === 10000 && c.paid === 5000, JSON.stringify(c));

  dom.window.close();
  process.exitCode = summary('nisab 85g 24k + income-history removal');
})().catch(e => { console.error(e); process.exit(1); });
