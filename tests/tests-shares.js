// jsdom test suite for zakat on shares (A-05), 6 Dec 2026.
// Mohamed's 7 decisions (د1–د7): default hold method = full market value;
// all SIX methods listed (full / ratio / proxy25 / proxy30 / dividends /
// announced); both ready estimates together (25% NZF + 30% FCNA); the
// "company pays zakat" checkbox is DEFERRED (no companyPays field at all);
// the announced per-share method IS added now (shareCount + zakatPerShare,
// base = (zakatPerShare × shareCount) ÷ 0.025); dividends keep the current
// pattern (entered as cash on the receipt date); the method question is
// MANDATORY at a new hold item (no pre-selection, add blocked until answered).
// Old hold items without a stored method stay 'full' — no silent change.
// Drives the REAL rendered DOM and the page's own calc()/state.
// Note: this suite uses a manual nisab of 1,000 EGP so the report's exact
// due numbers (e.g. 100,000 → 2,500) hold; the nisab itself is not under test.
const fs = require('fs');
const { bootApp, ev, $, click, setInput, setSelect, pickRadio, text, check, summary } = require('./harness');

const path = require('path');
const HTML = process.argv[2] || (fs.existsSync(path.join(__dirname, '..', 'index.html')) ? path.join(__dirname, '..', 'index.html') : '/home/hatch/workspace/zakaty-web/index.html');

function fresh(window) {
  ev(window, `S.st={base:'EGP',karat:'24',mode:'manual',nisabBasis:'gold',goldPrice:'',grams:'85',manualNisab:'1000',hawlStart:'2025-06-15'};
    S.assets=[]; S.pays=[]; S.incomes=[];
    S.fsv={kind:'cash',name:'',amount:'',ccy:'EGP',grams:'',karat:'21',ownedDate:'',hawlToday:true,goldPurpose:'save',collectible:'sure',investPurpose:'trade',holdMethod:null,zakatRatio:'',shareCount:'',zakatPerShare:'',homePurpose:'personal',totalBalance:''};
    S.fpr={kind:'home',name:'',amount:'',ccy:'EGP',grams:'',karat:'21',ownedDate:'',hawlToday:true,goldPurpose:'save',collectible:'sure',investPurpose:'trade',holdMethod:null,zakatRatio:'',shareCount:'',zakatPerShare:'',homePurpose:'personal',totalBalance:''};
    S.fp={date:today(),to:'',amount:'',ccy:'EGP'}; S.formErr=''; S.fpDateErr=''; S.hawlErr='';
    S.editSav=null; S.editProp=null; S.editPay=null; S.sellId=null; S.sellForm={addCash:true,amount:'',date:today(),datePick:null}; S.sellErr=''; S.sellMsg=''; S.tab='sum'; S.detailKind=null; render();`);
}
function calc(window) { return JSON.parse(ev(window, 'JSON.stringify(calc())')); }
function approx(a, b) { return Math.abs(a - b) < 0.01; }
function assets(window) { return JSON.parse(ev(window, 'JSON.stringify(S.assets)')); }
function chooseMethod(window, document, prefix, method) {
  const radio = document.querySelector(`input[name="${prefix}_holdMethod"][value="${method}"]`);
  if (!radio) throw new Error('missing holdMethod radio: ' + prefix + ' ' + method);
  radio.click();
}
async function tick(ms = 30) { await new Promise(r => setTimeout(r, ms)); }
// Add an invest item through the REAL form (savings page).
async function addInvest(window, document, amount, purpose, method, extra) {
  click(document, '[data-tab="sav"]');
  pickRadio(document, 'sv_kind', 'invest');
  if (purpose) setSelect(window, document, '#sv_investPurpose', purpose);
  if (method) chooseMethod(window, document, 'sv', method);
  if (extra && extra.ratio != null) setInput(window, document, '#sv_zakatRatio', String(extra.ratio));
  if (extra && extra.shareCount != null) setInput(window, document, '#sv_shareCount', String(extra.shareCount));
  if (extra && extra.zakatPerShare != null) setInput(window, document, '#sv_zakatPerShare', String(extra.zakatPerShare));
  setInput(window, document, '#sv_amount', String(amount));
  click(document, '#sv_add');
  await tick();
}
function fmt(window, n) { return ev(window, 'fmt(' + n + ')'); }

(async () => {
  const { dom, window, document } = await bootApp(HTML);
  check('app boots', ev(window, 'S.view') === 'app');

  // Live-ish rates: gold 3766.67 USD/oz, silver 46.4855 USD/oz, EGP 48 per USD.
  ev(window, `S.rates={ts:Date.now(),date:'2026-12-03',usd:{usd:1,egp:48,xau:${1 / 3766.67},xag:${1 / 46.4855}},fx:'live',gold:'live',silver:'live'}; S.ratePhase='ok'; render();`);

  // ============ S1. TRADE = FULL MARKET VALUE ============
  console.log('\n-- S1. trade shares: full market value --');
  fresh(window);
  ev(window, `S.assets=[{id:'s1',kind:'invest',name:'أسهم مضاربة',amount:100000,ccy:'EGP',ownedDate:'2025-06-15',investPurpose:'trade'}]; render();`);
  let c = calc(window);
  check('S1a trade 100,000, hawl complete: zakatable 100,000, due 2,500', approx(c.zakatable, 100000) && c.due === 2500, JSON.stringify(c));

  // ============ S2. HOLD + FULL = FULL VALUE (REGRESSION) ============
  console.log('\n-- S2. hold + full: full value (old behavior kept) --');
  fresh(window);
  ev(window, `S.assets=[{id:'s1',kind:'invest',name:'أسهم اقتناء',amount:100000,ccy:'EGP',ownedDate:'2025-06-15',investPurpose:'hold',holdMethod:'full'}]; render();`);
  c = calc(window);
  check('S2a hold+full 100,000: zakatable 100,000, due 2,500', approx(c.zakatable, 100000) && c.due === 2500, JSON.stringify(c));
  check('S2b entry line says القيمة الكاملة (الأحوط)', /القيمة الكاملة \(الأحوط\)/.test(document.body.textContent || ''));

  // ============ S3. HOLD + RATIO 30% ============
  console.log('\n-- S3. hold + zakatable-assets ratio 30% --');
  fresh(window);
  ev(window, `S.assets=[{id:'s1',kind:'invest',name:'أسهم اقتناء',amount:100000,ccy:'EGP',ownedDate:'2025-06-15',investPurpose:'hold',holdMethod:'ratio',zakatRatio:30}]; render();`);
  c = calc(window);
  check('S3a hold+ratio 30% on 100,000: zakatable 30,000, due 750', approx(c.zakatable, 30000) && c.due === 750, JSON.stringify(c));
  const t3 = ev(window, 'holdMethodText(S.assets[0])');
  check('S3b entry text shows ratio + base', t3 === 'اقتناء للريع — نسبة الأصول الزكوية ' + fmt(window, 30) + '% (القاعدة ' + fmt(window, 30000) + ' من ' + fmt(window, 100000) + ')', t3);

  // ============ S4. HOLD + RATIO 0% ============
  console.log('\n-- S4. hold + ratio 0% --');
  fresh(window);
  ev(window, `S.assets=[{id:'s1',kind:'invest',name:'أسهم اقتناء',amount:100000,ccy:'EGP',ownedDate:'2025-06-15',investPurpose:'hold',holdMethod:'ratio',zakatRatio:0}]; render();`);
  c = calc(window);
  check('S4a hold+ratio 0%: zakatable 0, due 0', c.zakatable === 0 && c.due === 0, JSON.stringify(c));
  check('S4b entry text notes no zakatable assets', /لا أصول زكوية — الزكاة في الريع فقط/.test(ev(window, 'holdMethodText(S.assets[0])')));

  // ============ S5. HOLD + PROXY 25% ============
  console.log('\n-- S5. hold + 25% estimate (NZF) --');
  fresh(window);
  ev(window, `S.assets=[{id:'s1',kind:'invest',name:'أسهم اقتناء',amount:100000,ccy:'EGP',ownedDate:'2025-06-15',investPurpose:'hold',holdMethod:'proxy25'}]; render();`);
  c = calc(window);
  check('S5a hold+proxy25 on 100,000: zakatable 25,000, due 625', approx(c.zakatable, 25000) && c.due === 625, JSON.stringify(c));
  check('S5b entry text cites NZF', /تقدير 25% \(المؤسسة الوطنية للزكاة\)/.test(ev(window, 'holdMethodText(S.assets[0])')));

  // ============ S6. HOLD + PROXY 30% ============
  console.log('\n-- S6. hold + 30% estimate (FCNA) --');
  fresh(window);
  ev(window, `S.assets=[{id:'s1',kind:'invest',name:'أسهم اقتناء',amount:100000,ccy:'EGP',ownedDate:'2025-06-15',investPurpose:'hold',holdMethod:'proxy30'}]; render();`);
  c = calc(window);
  check('S6a hold+proxy30 on 100,000: zakatable 30,000, due 750', approx(c.zakatable, 30000) && c.due === 750, JSON.stringify(c));
  check('S6b entry text cites FCNA', /تقدير 30% \(المجلس الفقهي لأمريكا الشمالية\)/.test(ev(window, 'holdMethodText(S.assets[0])')));

  // ============ S7. HOLD + DIVIDENDS ============
  console.log('\n-- S7. hold + dividends only --');
  fresh(window);
  ev(window, `S.assets=[
    {id:'s1',kind:'invest',name:'أسهم اقتناء',amount:100000,ccy:'EGP',ownedDate:'2025-06-15',investPurpose:'hold',holdMethod:'dividends'},
    {id:'c1',kind:'cash',name:'نقد',amount:500000,ccy:'EGP',ownedDate:'2025-06-15'},
    {id:'c2',kind:'cash',name:'أرباح موزعة مقبوضة',amount:10000,ccy:'EGP',ownedDate:'2025-06-15'}
  ]; render();`);
  c = calc(window);
  check('S7a dividends item contributes 0; cash 500,000 + dividend cash 10,000: zakatable 510,000, due 12,750', approx(c.zakatable, 510000) && c.due === 12750, JSON.stringify(c));
  check('S7b entry text says الأرباح فقط (القيمة غير محسوبة)', /الأرباح فقط \(القيمة غير محسوبة\)/.test(ev(window, 'holdMethodText(S.assets[0])')));

  // ============ S8. HOLD + ANNOUNCED PER-SHARE ZAKAT (د5) ============
  console.log('\n-- S8. hold + announced per-share zakat --');
  fresh(window);
  ev(window, `S.assets=[{id:'s1',kind:'invest',name:'أسهم اقتناء',amount:100000,ccy:'EGP',ownedDate:'2025-06-15',investPurpose:'hold',holdMethod:'announced',shareCount:10000,zakatPerShare:2.15}]; render();`);
  c = calc(window);
  check('S8a announced: 2.15 × 10,000 ÷ 0.025 = base 860,000, due 21,500', approx(c.zakatable, 860000) && c.due === 21500, JSON.stringify(c));
  const t8 = ev(window, 'holdMethodText(S.assets[0])');
  check('S8b entry text shows per-share zakat × share count', t8 === 'اقتناء للريع — زكاة السهم المعلنة: ' + fmt(window, 2.15) + ' جنيه عن كل سهم × ' + fmt(window, 10000) + ' سهم', t8);
  // Same method in USD: announced zakat 0.5 × 20,000 = 10,000 USD → base 400,000 USD → ×48 = 19,200,000 EGP.
  fresh(window);
  ev(window, `S.assets=[{id:'s1',kind:'invest',name:'أسهم اقتناء',amount:10000,ccy:'USD',ownedDate:'2025-06-15',investPurpose:'hold',holdMethod:'announced',shareCount:20000,zakatPerShare:0.5}]; render();`);
  c = calc(window);
  check('S8c announced in USD converts to base currency: zakatable 19,200,000, due 480,000', approx(c.zakatable, 19200000) && c.due === 480000, JSON.stringify(c));

  // ============ S9. ANNOUNCED VALIDATION ============
  console.log('\n-- S9. announced method requires shareCount + zakatPerShare --');
  fresh(window);
  const badAnn = (a) => ev(window, 'validateAsset(' + JSON.stringify(a) + ').ok');
  check('S9a announced without shareCount is invalid', badAnn({ id: 'x', kind: 'invest', name: 'س', amount: 100000, ccy: 'EGP', ownedDate: '2025-06-15', investPurpose: 'hold', holdMethod: 'announced', zakatPerShare: 2 }) === false);
  check('S9b announced without zakatPerShare is invalid', badAnn({ id: 'x', kind: 'invest', name: 'س', amount: 100000, ccy: 'EGP', ownedDate: '2025-06-15', investPurpose: 'hold', holdMethod: 'announced', shareCount: 100 }) === false);
  check('S9c announced with zero zakatPerShare is invalid', badAnn({ id: 'x', kind: 'invest', name: 'س', amount: 100000, ccy: 'EGP', ownedDate: '2025-06-15', investPurpose: 'hold', holdMethod: 'announced', shareCount: 100, zakatPerShare: 0 }) === false);
  check('S9d announced with both fields is valid', badAnn({ id: 'x', kind: 'invest', name: 'س', amount: 100000, ccy: 'EGP', ownedDate: '2025-06-15', investPurpose: 'hold', holdMethod: 'announced', shareCount: 100, zakatPerShare: 2 }) === true);
  ev(window, `S.assets=[{id:'s1',kind:'invest',name:'أسهم اقتناء',amount:100000,ccy:'EGP',ownedDate:'2025-06-15',investPurpose:'hold',holdMethod:'announced',zakatPerShare:2}]; render();`);
  c = calc(window);
  check('S9e invalid announced item excluded: invalidCount 1, zakatable 0', c.invalidCount === 1 && c.zakatable === 0, JSON.stringify(c));

  // ============ S10. RATIO VALIDATION ============
  console.log('\n-- S10. ratio must be 0–100 --');
  fresh(window);
  const badRatio = (r) => ev(window, 'validateAsset({id:"x",kind:"invest",name:"س",amount:100000,ccy:"EGP",ownedDate:"2025-06-15",investPurpose:"hold",holdMethod:"ratio",zakatRatio:' + r + '}).ok');
  check('S10a ratio 101 is invalid', badRatio(101) === false);
  check('S10b ratio -5 is invalid', badRatio(-5) === false);
  check('S10c ratio "abc" is invalid', badRatio('"abc"') === false);
  check('S10d ratio missing is invalid', ev(window, 'validateAsset({id:"x",kind:"invest",name:"س",amount:100000,ccy:"EGP",ownedDate:"2025-06-15",investPurpose:"hold",holdMethod:"ratio"}).ok') === false);
  check('S10e ratio 100 is valid', badRatio(100) === true);
  check('S10f ratio 0 is valid', badRatio(0) === true);
  check('S10g unknown method is invalid', ev(window, 'validateAsset({id:"x",kind:"invest",name:"س",amount:100000,ccy:"EGP",ownedDate:"2025-06-15",investPurpose:"hold",holdMethod:"weird"}).ok') === false);
  // Form-level: ratio 101 is rejected on save.
  await addInvest(window, document, 100000, 'hold', 'ratio', { ratio: 101 });
  check('S10h form rejects ratio 101: no item saved, error shown', assets(window).length === 0 && /بين 0 و100/.test(document.body.textContent || ''));

  // ============ S11. METHOD + RATIO SURVIVE SAVE / LOAD / EXPORT ============
  console.log('\n-- S11. method and ratio persist through save, load and CSV export --');
  fresh(window);
  await addInvest(window, document, 100000, 'hold', 'ratio', { ratio: 30 });
  let a = assets(window);
  check('S11a form save stores holdMethod=ratio and zakatRatio=30', a.length === 1 && a[0].holdMethod === 'ratio' && a[0].zakatRatio === 30, JSON.stringify(a));
  ev(window, `window.__saved=null; sb.from=()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:null,error:null})})}), upsert: async (row)=>{window.__saved=row; return {error:null};}});`);
  await ev(window, `saveNow()`);
  const saved = JSON.parse(ev(window, 'JSON.stringify(window.__saved.data.assets)'))[0];
  check('S11b cloud save payload keeps holdMethod + zakatRatio', !!saved && saved.holdMethod === 'ratio' && saved.zakatRatio === 30, JSON.stringify(saved));
  ev(window, `window.__csv=null; window.downloadFile=(n,content,t)=>{window.__csv=content;};`);
  ev(window, `exportCSV();`);
  let csv = ev(window, 'window.__csv') || '';
  check('S11c CSV shows the ratio method text', /نسبة الأصول الزكوية 30%/.test(csv) && /القاعدة/.test(csv), csv.slice(0, 800));
  // Load: a cloud row carrying a hold item keeps its method.
  ev(window, `sb.from = () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { data: { settings: { base:'EGP', karat:'24', mode:'manual', goldPrice:'', grams:'85', manualNisab:'1000', hawlStart:'2025-06-15' }, incomes:[], assets:[{id:'s1',kind:'invest',name:'أسهم اقتناء',amount:100000,ccy:'EGP',ownedDate:'2025-06-15',investPurpose:'hold',holdMethod:'ratio',zakatRatio:30}], pays:[] } }, error: null }) }) }), upsert: async () => ({ error: null }) });`);
  await ev(window, `loadState('test-user')`);
  ev(window, `render();`);
  a = assets(window);
  check('S11d after load: holdMethod=ratio, zakatRatio=30 kept, due 750', a.length === 1 && a[0].holdMethod === 'ratio' && a[0].zakatRatio === 30 && calc(window).due === 750, JSON.stringify(a));
  ev(window, `sb.from = () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }), upsert: async () => ({ error: null }) });`);

  // ============ S12. MIXED PORTFOLIO ============
  console.log('\n-- S12. mixed portfolio --');
  fresh(window);
  ev(window, `S.assets=[
    {id:'t1',kind:'invest',name:'أسهم مضاربة',amount:100000,ccy:'EGP',ownedDate:'2025-06-15',investPurpose:'trade'},
    {id:'h1',kind:'invest',name:'أسهم اقتناء',amount:200000,ccy:'EGP',ownedDate:'2025-06-15',investPurpose:'hold',holdMethod:'ratio',zakatRatio:30},
    {id:'c1',kind:'cash',name:'نقد',amount:50000,ccy:'EGP',ownedDate:'2025-06-15'}
  ]; render();`);
  c = calc(window);
  check('S12a trade 100,000 + hold 30% of 200,000 (60,000) + cash 50,000: zakatable 210,000, due 5,250', approx(c.zakatable, 210000) && c.due === 5250, JSON.stringify(c));

  // ============ S13. OLD HOLD ITEM WITHOUT A METHOD ============
  console.log('\n-- S13. legacy hold item without holdMethod stays full --');
  fresh(window);
  ev(window, `S.assets=[{id:'s1',kind:'invest',name:'أسهم قديمة',amount:600000,ccy:'EGP',ownedDate:'2025-06-15',investPurpose:'hold'}]; render();`);
  c = calc(window);
  check('S13a legacy hold 600,000 (no method): zakatable 600,000, due 15,000 — no silent change', approx(c.zakatable, 600000) && c.due === 15000, JSON.stringify(c));
  check('S13b legacy hold entry still says القيمة الكاملة (الأحوط)', /القيمة الكاملة \(الأحوط\)/.test(ev(window, 'holdMethodText(S.assets[0])')));

  // ============ S14. ENTRY TEXTS + SUMMARY HOLD LINE ============
  console.log('\n-- S14. entry lines reflect each method; summary lists hold methods --');
  fresh(window);
  ev(window, `S.assets=[
    {id:'h1',kind:'invest',name:'اقتناء نسبة',amount:100000,ccy:'EGP',ownedDate:'2025-06-15',investPurpose:'hold',holdMethod:'ratio',zakatRatio:30},
    {id:'h2',kind:'invest',name:'اقتناء أرباح',amount:100000,ccy:'EGP',ownedDate:'2025-06-15',investPurpose:'hold',holdMethod:'dividends'},
    {id:'h3',kind:'invest',name:'اقتناء تقدير',amount:100000,ccy:'EGP',ownedDate:'2025-06-15',investPurpose:'hold',holdMethod:'proxy25'}
  ]; render();`);
  const texts = JSON.parse(ev(window, 'JSON.stringify(S.assets.map(a=>holdMethodText(a)))'));
  check('S14a ratio entry text', /نسبة الأصول الزكوية 30%/.test(texts[0]), texts[0]);
  check('S14b dividends entry text', /الأرباح فقط/.test(texts[1]), texts[1]);
  check('S14c proxy25 entry text', /تقدير 25%/.test(texts[2]), texts[2]);
  click(document, '[data-tab="sum"]');
  const sumTxt = document.body.textContent || '';
  check('S14d summary lists the hold methods', /أسهم الاقتناء للريع في حسابك/.test(sumTxt) && /نسبة الأصول الزكوية/.test(sumTxt) && /الأرباح فقط/.test(sumTxt) && /تقدير 25%/.test(sumTxt), sumTxt.slice(0, 400));

  // ============ S15. PURPOSE CHANGE TRADE → HOLD (EDIT) ============
  console.log('\n-- S15. editing trade → hold switches the calculation --');
  fresh(window);
  await addInvest(window, document, 100000, 'trade', null);
  a = assets(window);
  check('S15a trade item saved: zakatable 100,000', a.length === 1 && a[0].investPurpose === 'trade' && calc(window).zakatable === 100000, JSON.stringify(a));
  // The form sets ownedDate=today (hawl not complete); back-date it so the
  // due figure is meaningful for the purpose-change check.
  ev(window, `S.assets[0].ownedDate='2025-06-15'; render();`);
  check('S15a2 back-dated trade item: due 2,500', calc(window).due === 2500, JSON.stringify(calc(window)));
  click(document, '[data-editask="ast:' + a[0].id + '"]');
  await tick();
  check('S15b edit form opens with purpose trade', ev(window, 'S.editSav') === a[0].id && ev(window, 'S.fsv.investPurpose') === 'trade');
  setSelect(window, document, '#sv_investPurpose', 'hold');
  await tick();
  check('S15c switching to hold shows the method question unanswered', ![...document.querySelectorAll('input[name="sv_holdMethod"]')].some(r => r.checked));
  click(document, '#sv_add');
  await tick();
  check('S15d save blocked until the method is chosen on a trade→hold edit', /اختر طريقة زكاة أسهم الاقتناء/.test(document.body.textContent || ''));
  chooseMethod(window, document, 'sv', 'ratio');
  setInput(window, document, '#sv_zakatRatio', '30');
  click(document, '#sv_add');
  await tick();
  a = assets(window);
  c = calc(window);
  check('S15e after edit: hold+ratio 30% → zakatable 30,000, due 750', a.length === 1 && a[0].investPurpose === 'hold' && a[0].holdMethod === 'ratio' && approx(c.zakatable, 30000) && c.due === 750, JSON.stringify(a));

  // ============ S16. MANDATORY METHOD QUESTION (د7) ============
  console.log('\n-- S16. mandatory method question on a new hold item --');
  fresh(window);
  click(document, '[data-tab="sav"]');
  pickRadio(document, 'sv_kind', 'invest');
  setSelect(window, document, '#sv_investPurpose', 'hold');
  check('S16a method radios exist and none is pre-selected', document.querySelectorAll('input[name="sv_holdMethod"]').length === 6 && ![...document.querySelectorAll('input[name="sv_holdMethod"]')].some(r => r.checked));
  check('S16b each method shows its source', /مجمع الفقه الإسلامي الدولي/.test(document.body.textContent || '') && /المؤسسة الوطنية للزكاة/.test(document.body.textContent || '') && /المجلس الفقهي لأمريكا الشمالية/.test(document.body.textContent || ''));
  setInput(window, document, '#sv_amount', '100000');
  click(document, '#sv_add');
  await tick();
  check('S16c add blocked with a clear error and no item saved', assets(window).length === 0 && /اختر طريقة زكاة أسهم الاقتناء/.test(document.body.textContent || ''));
  chooseMethod(window, document, 'sv', 'dividends');
  check('S16d choosing dividends shows the dividends note', /الأرباح الموزعة المقبوضة تُدخل كمدخرات نقدية/.test(document.body.textContent || ''));
  click(document, '#sv_add');
  await tick();
  a = assets(window);
  check('S16e after choosing, the item saves with holdMethod=dividends and contributes 0', a.length === 1 && a[0].holdMethod === 'dividends' && calc(window).zakatable === 0, JSON.stringify(a));

  // ============ S17. ABOUT PAGE SHARES SECTION ============
  console.log('\n-- S17. About page has a زكاة الأسهم section --');
  fresh(window);
  click(document, '[data-tab="about"]');
  const aboutTxt = document.body.textContent || '';
  check('S17a About has زكاة الأسهم section', /زكاة الأسهم/.test(aboutTxt));
  check('S17b About distinguishes trade from hold', /أسهم المتاجرة/.test(aboutTxt) && /أسهم الاقتناء للريع/.test(aboutTxt));
  check('S17c About names the sources', /المجمع 28/.test(aboutTxt) && /دار الإفتاء المصرية 8767\/2025/.test(aboutTxt));

  dom.window.close();
  process.exitCode = summary('shares (A-05)');
})().catch(e => { console.error(e); process.exit(1); });
