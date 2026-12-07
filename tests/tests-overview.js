// jsdom test suite for the summary overview breakdown + kind detail pages,
// 6 Dec 2026. User request: the "صورة عامة" (general picture) section in the
// summary must show EVERY kind of savings/property, and each kind line must
// link to a details page listing every item of that kind.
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
    S.editSav=null; S.editProp=null; S.editPay=null; S.sellId=null; S.sellForm={addCash:true,amount:'',date:today(),datePick:null}; S.sellErr=''; S.sellMsg=''; S.tab='sum'; S.detailKind=null; render();`);
}
function calc(window) { return JSON.parse(ev(window, 'JSON.stringify(calc())')); }
function byKind(window) { return JSON.parse(ev(window, 'JSON.stringify(calc().byKind)')); }
function approx(a, b) { return Math.abs(a - b) < 0.01; }
function assets(window) { return JSON.parse(ev(window, 'JSON.stringify(S.assets)')); }
async function tick(ms = 30) { await new Promise(r => setTimeout(r, ms)); }

const MIXED = `S.assets=[
  {id:'a1',kind:'cash',name:'حساب بنكي',amount:200000,ccy:'EGP',ownedDate:'2025-06-15'},
  {id:'a2',kind:'cash',name:'كاش',amount:50000,ccy:'EGP',ownedDate:'2025-06-15'},
  {id:'a3',kind:'gold',name:'ذهب',grams:40,karat:'21',ownedDate:'2025-06-15',goldPurpose:'save'},
  {id:'a4',kind:'silver',name:'فضة',amount:100000,ccy:'EGP',ownedDate:'2025-06-15'},
  {id:'a5',kind:'invest',name:'أسهم',amount:300000,ccy:'EGP',ownedDate:'2025-06-15',investPurpose:'trade'},
  {id:'a6',kind:'owed',name:'دين ليا',amount:80000,ccy:'EGP',ownedDate:'2025-06-15',collectible:'sure'},
  {id:'a7',kind:'home',name:'بيت',amount:800000,ccy:'EGP',ownedDate:'2025-06-15',homePurpose:'personal'},
  {id:'a8',kind:'home',name:'شقة استثمار',amount:600000,ccy:'EGP',ownedDate:'2025-06-15',homePurpose:'invest'},
  {id:'a9',kind:'car',name:'سيارتي',amount:500000,ccy:'EGP',ownedDate:'2025-06-15',homePurpose:'personal'},
  {id:'a10',kind:'car',name:'سيارة للبيع',amount:400000,ccy:'EGP',ownedDate:'2025-06-15',homePurpose:'invest'},
  {id:'a11',kind:'trade',name:'بضاعة',amount:600000,ccy:'EGP',ownedDate:'2025-06-15'},
  {id:'a12',kind:'debt',name:'قرض',amount:100000,ccy:'EGP',ownedDate:'2025-06-15'}
]; render();`;

(async () => {
  const { dom, window, document } = await bootApp(HTML);
  check('app boots', ev(window, 'S.view') === 'app');

  // Live-ish rates: gold 3766.67 USD/oz, silver 46.4855 USD/oz, EGP 48 per USD.
  ev(window, `S.rates={ts:Date.now(),date:'2026-12-03',usd:{usd:1,egp:48,xau:${1 / 3766.67},xag:${1 / 46.4855}},fx:'live',gold:'live',silver:'live'}; S.ratePhase='ok'; render();`);
  const g21 = ev(window, 'goldGram(21)');
  console.log('goldGram(21) =', g21);

  // ============ O1. OVERVIEW SHOWS EVERY KIND ============
  console.log('\n-- O1. overview breakdown lists all kinds --');
  fresh(window, 'gold');
  ev(window, MIXED);
  let bk = byKind(window);
  const want = [
    ['cash', 2, 250000], ['gold', 1, g21 * 40], ['silver', 1, 100000],
    ['invest', 1, 300000], ['owed', 1, 80000], ['home', 2, 1400000],
    ['car', 2, 900000], ['trade', 1, 600000], ['debt', 1, 100000],
  ];
  check('O1a byKind has all 9 kinds in order', JSON.stringify(bk.map(x => x.kind)) === JSON.stringify(want.map(x => x[0])), JSON.stringify(bk.map(x => x.kind)));
  let okAll = bk.length === want.length;
  for (let i = 0; i < want.length && okAll; i++) okAll = bk[i].kind === want[i][0] && bk[i].count === want[i][1] && approx(bk[i].value, want[i][2]);
  check('O1b every kind count + value is right (incl. gold at live price)', okAll, JSON.stringify(bk));
  const btns = [...document.querySelectorAll('[data-kinddetail]')];
  check('O1c 9 clickable kind lines in the overview', btns.length === 9, 'found ' + btns.length);
  const bodyTxt = document.body.textContent || '';
  check('O1d overview shows the short labels (عقارات، سيارات، ذهب)', /عقارات/.test(bodyTxt) && /سيارات/.test(bodyTxt) && /ذهب/.test(bodyTxt));
  check('O1e both bottom facts removed (exempt + payments); kind lines only', !/ممتلكات غير خاضعة/.test(bodyTxt) && !/عدد الدفعات/.test(bodyTxt));

  // ============ O2. KIND LINE OPENS ITS DETAIL PAGE ============
  console.log('\n-- O2. tapping a kind opens its details page --');
  click(document, '[data-kinddetail="car"]');
  check('O2a click switches to the detail view', ev(window, 'S.tab') === 'detail' && ev(window, 'S.detailKind') === 'car');
  check('O2b detail title is تفاصيل: سيارات', /تفاصيل: سيارات/.test(document.body.textContent || ''));
  check('O2c detail page lists both car items', /سيارتي/.test(document.body.textContent || '') && /سيارة للبيع/.test(document.body.textContent || ''));
  check('O2d detail page shows the kind total 900,000', /٩٠٠٬٠٠٠|900,000/.test(document.body.textContent || ''));
  check('O2e summary tab stays highlighted on the detail view', !!document.querySelector('[data-tab="sum"].on'));
  click(document, '#backToSummary');
  check('O2f back button returns to the summary', ev(window, 'S.tab') === 'sum' && ev(window, 'S.detailKind') === null);

  // ============ O3. SOLD ITEMS EXCLUDED ============
  console.log('\n-- O3. sold items are not in the breakdown --');
  fresh(window, 'gold');
  ev(window, MIXED);
  ev(window, `S.assets.push({id:'a13',kind:'car',name:'سيارة مباعة',amount:700000,ccy:'EGP',ownedDate:'2025-06-15',homePurpose:'personal',sold:true,soldDate:'2026-11-01'}); render();`);
  bk = byKind(window);
  const carBk = bk.find(x => x.kind === 'car');
  check('O3a sold car excluded: car still count 2, value 900,000', !!carBk && carBk.count === 2 && approx(carBk.value, 900000), JSON.stringify(carBk));
  click(document, '[data-kinddetail="car"]');
  check('O3b sold car not listed on the car detail page', !/سيارة مباعة/.test(document.body.textContent || ''));
  click(document, '#backToSummary');

  // ============ O4. EMPTY ACCOUNT ============
  console.log('\n-- O4. empty account overview --');
  fresh(window, 'gold');
  check('O4a no kind lines on an empty account', document.querySelectorAll('[data-kinddetail]').length === 0);
  check('O4b empty hint shown', /لسه مفيش بنود مسجلة/.test(document.body.textContent || ''));

  // ============ O5. INVALID ITEMS EXCLUDED BUT FLAGGED ============
  console.log('\n-- O5. invalid items excluded from the breakdown --');
  fresh(window, 'gold');
  ev(window, MIXED);
  ev(window, `S.assets.push({id:'bad1',kind:'cash',name:'بند فاسد',amount:-5,ccy:'EGP',ownedDate:'2025-06-15'}); render();`);
  bk = byKind(window);
  const cashBk = bk.find(x => x.kind === 'cash');
  check('O5a invalid cash item excluded: cash still count 2, value 250,000', !!cashBk && cashBk.count === 2 && approx(cashBk.value, 250000), JSON.stringify(cashBk));
  check('O5b invalidCount is 1', calc(window).invalidCount === 1);
  click(document, '[data-kinddetail="cash"]');
  check('O5c detail page flags the invalid item of this kind', /بياناتها غير صالحة/.test(document.body.textContent || ''));
  click(document, '#backToSummary');

  // ============ O6. MISSING PRICE ============
  console.log('\n-- O6. kind with no price shows السعر غير متاح --');
  fresh(window, 'gold');
  ev(window, `S.rates={ts:0,date:'',usd:{}}; S.ratePhase='idle'; render();`);
  ev(window, `S.assets=[{id:'g1',kind:'gold',name:'ذهب',grams:40,karat:'21',ownedDate:'2025-06-15',goldPurpose:'save'}]; render();`);
  bk = byKind(window);
  check('O6a gold with no price: value 0, missing 1', bk.length === 1 && bk[0].kind === 'gold' && bk[0].value === 0 && bk[0].missing === 1, JSON.stringify(bk));
  check('O6b overview gold line shows السعر غير متاح', /السعر غير متاح/.test(document.body.textContent || ''));
  check('O6c missing count is 1', calc(window).missing === 1);

  // ============ O7. DEBT DETAIL PAGE ============
  console.log('\n-- O7. debt detail page --');
  fresh(window, 'gold');
  ev(window, `S.rates={ts:Date.now(),date:'2026-12-03',usd:{usd:1,egp:48,xau:${1 / 3766.67},xag:${1 / 46.4855}},fx:'live',gold:'live',silver:'live'}; S.ratePhase='ok'; render();`);
  ev(window, MIXED);
  click(document, '[data-kinddetail="debt"]');
  check('O7a debt detail title is تفاصيل: ديون عليك', /تفاصيل: ديون عليك/.test(document.body.textContent || ''));
  check('O7b debt detail lists the loan', /قرض/.test(document.body.textContent || ''));
  click(document, '#backToSummary');

  // ============ O8. UNKNOWN KIND IS INVALID, NOT HIDDEN SILENTLY ============
  console.log('\n-- O8. unknown kind is invalid, not in the breakdown --');
  fresh(window, 'gold');
  ev(window, `S.assets=[{id:'w1',kind:'weird',name:'بند غريب',amount:70000,ccy:'EGP',ownedDate:'2025-06-15'}]; render();`);
  bk = byKind(window);
  check('O8a unknown kind is not in the breakdown', bk.length === 0, JSON.stringify(bk));
  check('O8b unknown kind counted as invalid for review', calc(window).invalidCount === 1);
  check('O8c no kind line rendered for the unknown kind', document.querySelectorAll('[data-kinddetail]').length === 0);

  // ============ O9. DISPLAYED NUMBERS ARE CEILED INTEGERS, NO FRACTIONS ============
  console.log('\n-- O9. all displayed numbers are rounded up, no fractions --');
  check('O9a fmt rounds a fraction up', ev(window, "fmt(719919.42)") === (719920).toLocaleString('en-US'));
  check('O9b fmt rounds .5 up', ev(window, "fmt(22187.5)") === (22188).toLocaleString('en-US'));
  check('O9c fmt leaves integers unchanged', ev(window, "fmt(100000)") === (100000).toLocaleString('en-US'));
  check('O9d fmt(0) is zero', ev(window, "fmt(0)") === (0).toLocaleString('en-US'));
  // The rendered overview shows the ceiled gold value (g21*40 has fractions).
  fresh(window, 'gold');
  ev(window, `S.rates={ts:Date.now(),date:'2026-12-03',usd:{usd:1,egp:48,xau:${1 / 3766.67},xag:${1 / 46.4855}},fx:'live',gold:'live',silver:'live'}; S.ratePhase='ok'; render();`);
  ev(window, MIXED);
  const goldLine = [...document.querySelectorAll('[data-kinddetail="gold"]')].map(b=>b.textContent).join(' ');
  const goldCeil = Math.ceil(ev(window, 'goldGram(21)') * 40).toLocaleString('en-US');
  check('O9e overview gold line shows the ceiled integer value', goldLine.includes(goldCeil) && !/[٠-٩٫]/.test(goldLine), goldLine);
  // Visible text only: the page's own <script> contains a parser that
  // mentions the Arabic separators, so strip scripts/styles first.
  const clone = document.body.cloneNode(true);
  clone.querySelectorAll('script,style').forEach(n=>n.remove());
  const visibleTxt = clone.textContent || '';
  check('O9f no Eastern Arabic digits anywhere in the visible summary', !/[٠-٩٫٬]/.test(visibleTxt));

  dom.window.close();
  process.exitCode = summary('overview + kind details');
})().catch(e => { console.error(e); process.exit(1); });
