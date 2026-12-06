// jsdom test suite for the car kind (properties page dropdown split), 6 Dec 2026.
// User request: the properties dropdown entry "سكن / عربية / أثاث للاستخدام"
// is split into two separate kinds — عقارات (home) and سيارات (car) — and
// furniture is removed (it was only a word in the label, never a kind id,
// so no data migration is needed). Cars get the same purpose selector as
// property (personal / rented / invest) because the same fiqh applies:
// personal use exempt, rented value exempt (saved rent zakatable as cash),
// held for investment/sale zakatable at full value.
// Drives the REAL rendered DOM and the page's own calc()/state.
const fs = require('fs');
const { bootApp, ev, $, click, setInput, setSelect, pickRadio, text, check, summary } = require('./harness');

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
  const todayIso = ev(window, 'today()');
  console.log('today =', todayIso);

  // ============ K1. KIND CARDS: عقارات + سيارات, NO FURNITURE ============
  console.log('\n-- K1. properties kind cards are split, furniture gone --');
  fresh(window, 'gold');
  click(document, '[data-tab="prop"]');
  const kindCards = [...document.querySelectorAll('.kind-card')];
  const kindLabels = kindCards.map(c => c.textContent.trim());
  const kindValues = [...document.querySelectorAll('input[name="pr_kind"]')].map(o => o.value);
  check('K1a kind cards: عقارات، سيارات، بضاعة تجارة، دين عليا مستحق', kindLabels.length === 4 && kindLabels[0] === 'عقارات' && kindLabels[1] === 'سيارات' && kindLabels[2] === 'بضاعة تجارة' && kindLabels[3] === 'دين عليا مستحق', JSON.stringify(kindLabels));
  check('K1b card values are home/car/trade/debt', JSON.stringify(kindValues) === JSON.stringify(['home', 'car', 'trade', 'debt']), JSON.stringify(kindValues));
  check('K1c no option mentions furniture', !kindLabels.join(' ').includes('أثاث'), JSON.stringify(kindLabels));
  check('K1d old label is gone from the whole page', !(document.body.textContent || '').includes('سكن / عربية'), 'old label still present');
  check('K1e properties intro mentions the car purpose', /غرض العقار أو السيارة/.test(document.body.textContent || ''));

  // ============ K2. CAR + PERSONAL = EXEMPT ============
  console.log('\n-- K2. personal-use car is exempt --');
  fresh(window, 'gold');
  ev(window, `S.assets=[{id:'c1',kind:'car',name:'سيارتي',amount:500000,ccy:'EGP',ownedDate:'2025-06-15',homePurpose:'personal'}]; render();`);
  let c = calc(window);
  check('K2a car+personal 500,000, hawl complete: exempt 500,000, due 0', c.exempt === 500000 && c.zakatable === 0 && c.due === 0, JSON.stringify(c));

  // ============ K3. CAR + INVEST = ZAKATABLE AT FULL VALUE ============
  console.log('\n-- K3. car held for investment/sale is zakatable --');
  fresh(window, 'gold');
  ev(window, `S.assets=[{id:'c1',kind:'car',name:'سيارة للبيع',amount:500000,ccy:'EGP',ownedDate:'2025-06-15',homePurpose:'invest'}]; render();`);
  c = calc(window);
  check('K3a car+invest 500,000, hawl complete: zakatable 500,000, due 12,500', approx(c.zakatable, 500000) && c.due === 12500 && c.exempt === 0, JSON.stringify(c));

  // ============ K4. CAR + RENTED = VALUE EXEMPT ============
  console.log('\n-- K4. rented car: value exempt --');
  fresh(window, 'gold');
  ev(window, `S.assets=[{id:'c1',kind:'car',name:'سيارة مؤجرة',amount:500000,ccy:'EGP',ownedDate:'2025-06-15',homePurpose:'rented'}]; render();`);
  c = calc(window);
  check('K4a car+rented 500,000, hawl complete: exempt 500,000, zakatable 0, due 0', c.exempt === 500000 && c.zakatable === 0 && c.due === 0, JSON.stringify(c));

  // ============ K5. LEGACY CAR (NO PURPOSE) = EXEMPT ============
  console.log('\n-- K5. legacy car without a stored purpose stays exempt --');
  fresh(window, 'gold');
  ev(window, `S.assets=[{id:'c1',kind:'car',name:'سيارة قديمة',amount:500000,ccy:'EGP',ownedDate:'2025-06-15'}]; render();`);
  c = calc(window);
  check('K5a legacy car (no purpose): still exempt, due 0', c.exempt === 500000 && c.zakatable === 0 && c.due === 0, JSON.stringify(c));

  // ============ K6. PURPOSE SELECTOR IN THE FORM FOR CARS ============
  console.log('\n-- K6. purpose selector appears for cars, with car wording --');
  fresh(window, 'gold');
  click(document, '[data-tab="prop"]');
  pickRadio(document, 'pr_kind', 'car');
  check('K6a purpose selector exists after switching kind to car', !!document.querySelector('#pr_homePurpose'));
  setSelect(window, document, '#pr_homePurpose', 'rented');
  check('K6b rented hint says السيارة المؤجرة', /السيارة المؤجرة/.test(document.body.textContent || ''));
  check('K6c car rented hint does NOT cite the property fatwa 5577', ![...document.querySelectorAll('.hint')].map(e => e.textContent).join(' ').includes('5577'));
  setSelect(window, document, '#pr_homePurpose', 'invest');
  check('K6d invest hint says السيارة المعدة للبيع', /السيارة المعدة للبيع/.test(document.body.textContent || ''));
  setInput(window, document, '#pr_name', 'سيارة للبيع');
  setInput(window, document, '#pr_amount', '500000');
  click(document, '#pr_add');
  let a = assets(window);
  check('K6e form add saves kind car + homePurpose invest', a.length === 1 && a[0].kind === 'car' && a[0].homePurpose === 'invest' && a[0].amount === 500000, JSON.stringify(a));
  c = calc(window);
  check('K6e added invest car: zakatable 500,000, PENDING 12,500 (hawl starts today)', approx(c.zakatable, 500000) && c.due === 0 && c.pending === 12500, JSON.stringify(c));
  check('K6e item line shows للاستثمار / للبيع (متاجرة)', /للاستثمار \/ للبيع/.test(document.body.textContent || ''));
  check('K6f car appears in the properties list', /سيارة للبيع/.test(document.body.textContent || ''));

  // ============ K7. EDIT CHANGES THE CAR PURPOSE ============
  console.log('\n-- K7. edit loads and changes the car purpose --');
  const cid = a[0].id;
  click(document, `[data-editask="ast:${cid}"]`);
  check('K7a edit loads the saved purpose into the selector', !!document.querySelector('#pr_homePurpose') && document.querySelector('#pr_homePurpose').value === 'invest');
  setSelect(window, document, '#pr_homePurpose', 'personal');
  click(document, '#pr_add');
  a = assets(window);
  check('K7b edit changes purpose to personal, keeps the item', a.length === 1 && a[0].id === cid && a[0].kind === 'car' && a[0].homePurpose === 'personal', JSON.stringify(a));
  c = calc(window);
  check('K7b after edit to personal: exempt 500,000, zakatable 0', c.exempt === 500000 && c.zakatable === 0 && c.due === 0, JSON.stringify(c));

  // ============ K8. OLD HOME ITEMS UNCHANGED (REGRESSION) ============
  console.log('\n-- K8. old home items still work after the rename --');
  fresh(window, 'gold');
  ev(window, `S.assets=[{id:'h1',kind:'home',name:'شقة استثمار',amount:600000,ccy:'EGP',ownedDate:'2025-06-15',homePurpose:'invest'},{id:'h2',kind:'home',name:'بيت',amount:800000,ccy:'EGP',ownedDate:'2025-06-15',homePurpose:'personal'}]; render();`);
  c = calc(window);
  check('K8a home+invest 600,000 still due 15,000; home personal still exempt', c.due === 15000 && approx(c.zakatable, 600000) && c.exempt === 800000, JSON.stringify(c));
  click(document, '[data-tab="prop"]');
  check('K8b home card is now labeled عقارات', [...document.querySelectorAll('.kind-card')].find(c => c.querySelector('input[value="home"]')).textContent.includes('عقارات'));

  // ============ K9. IMPORT VALIDATION FOR CARS ============
  console.log('\n-- K9. strict import validation covers the car kind --');
  let v = JSON.parse(ev(window, `JSON.stringify(validateAsset({id:'c1',kind:'car',name:'سيارة',amount:500000,ccy:'EGP',ownedDate:'2025-06-15',homePurpose:'invest'}))`));
  check('K9a valid car+invest passes validation', v.ok === true, JSON.stringify(v));
  v = JSON.parse(ev(window, `JSON.stringify(validateAsset({id:'c1',kind:'car',name:'سيارة',amount:500000,ccy:'EGP',ownedDate:'2025-06-15',homePurpose:'wrong'}))`));
  check('K9b car with unknown purpose is rejected with the car reason', v.ok === false && v.reasons.includes('غرض السيارة غير معروف'), JSON.stringify(v));

  // ============ K10. PERSISTENCE + EXPORT FOR CARS ============
  console.log('\n-- K10. car purpose survives load + save + export --');
  ev(window, `sb.from = () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { data: { settings: { base:'EGP', karat:'24', mode:'gold', nisabBasis:'gold', goldPrice:'', grams:'85', manualNisab:'', hawlStart:'2025-06-15' }, incomes:[], assets:[{id:'c1',kind:'car',name:'سيارة للبيع',amount:500000,ccy:'EGP',ownedDate:'2025-06-15',homePurpose:'invest'}], pays:[] } }, error: null }) }) }), upsert: async () => ({ error: null }) });`);
  await ev(window, `loadState('test-user')`);
  ev(window, `render();`);
  c = calc(window);
  check('K10a after load: car+invest purpose kept, due 12,500', assets(window)[0].homePurpose === 'invest' && approx(c.zakatable, 500000) && c.due === 12500, JSON.stringify(c));
  ev(window, `window.__csv=null; window.downloadFile=(n,content,t)=>{window.__csv=content;};`);
  ev(window, `exportCSV();`);
  let csv = ev(window, 'window.__csv') || '';
  check('K10b CSV shows the invest purpose note for the car', csv.includes('للاستثمار / للبيع'), csv.slice(0, 600));
  ev(window, `window.__saved=null; sb.from=()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:null,error:null})})}), upsert: async (row)=>{window.__saved=row; return {error:null};}});`);
  await ev(window, `saveNow()`);
  const savedCar = JSON.parse(ev(window, 'JSON.stringify(window.__saved.data.assets)')).find(x => x.id === 'c1');
  check('K10c saveNow payload keeps kind car + homePurpose', !!savedCar && savedCar.kind === 'car' && savedCar.homePurpose === 'invest', JSON.stringify(savedCar));
  ev(window, `sb.from = () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }), upsert: async () => ({ error: null }) });`);

  dom.window.close();
  process.exitCode = summary('car kind');
})().catch(e => { console.error(e); process.exit(1); });
