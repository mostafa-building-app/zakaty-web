// Regression suite for zakaty fix-script Phases 1 + 2 (non-decision parts):
// T-02 save retry/draft/flush, T-09 privacy wording, A-01 step-1 valuation
// notice, P-02 hawl question, T-06 strict import validation, T-11 payment
// original currency, P-07 nisab comparison, A-02 nisab announcement,
// A-09 scope text, A-04 gold-purpose question, A-07 crypto labeling.
// Drives the REAL rendered DOM and the page's own calc()/state.
const { bootApp, ev, $, click, setInput, setSelect, pickRadio, text, check, summary } = require('./harness');

const path = require('path');
const fs = require('fs');
const HTML = process.argv[2] || (fs.existsSync(path.join(__dirname, '..', 'index.html')) ? path.join(__dirname, '..', 'index.html') : '/home/hatch/workspace/zakaty-web/index.html');

function fresh(window, basis) {
  ev(window, `S.st={base:'EGP',karat:'24',mode:'manual',goldPrice:'',grams:'85',manualNisab:'100000',hawlStart:'',setupSeen:true,nisabBannerSeen:true,goldReviewSeen:true,cryptoConfirmed:false};
    S.assets=[]; S.pays=[]; S.incomes=[]; S.newAccount=false; S.draftOffer=null;
    S.fsv={kind:'cash',name:'',amount:'',ccy:'EGP',grams:'',karat:'21',ownedDate:'',hawlToday:true,goldPurpose:null,collectible:'sure',investPurpose:'trade',totalBalance:'',digital:false,cryptoConfirm:false};
    S.fpr={kind:'home',name:'',amount:'',ccy:'EGP',grams:'',karat:'21',ownedDate:'',hawlToday:true,goldPurpose:null,collectible:'sure',investPurpose:'trade',totalBalance:'',digital:false,cryptoConfirm:false};
    S.fp={date:today(),to:'',amount:'',ccy:'EGP'}; S.formErr=''; S.fpDateErr=''; S.hawlErr='';
    S.editSav=null; S.editProp=null; S.editPay=null; S.tab='sum'; render();`);
}
function freshGold(window, basis) {
  ev(window, `S.st={base:'EGP',karat:'24',mode:'gold',nisabBasis:'${basis || 'lower'}',goldPrice:'',grams:'85',manualNisab:'',hawlStart:'2025-06-15',setupSeen:true,nisabBannerSeen:true,goldReviewSeen:true,cryptoConfirmed:false};
    S.assets=[]; S.pays=[]; S.incomes=[]; S.newAccount=false; S.draftOffer=null;
    S.fsv={kind:'cash',name:'',amount:'',ccy:'EGP',grams:'',karat:'21',ownedDate:'',hawlToday:true,goldPurpose:null,collectible:'sure',investPurpose:'trade',totalBalance:'',digital:false,cryptoConfirm:false};
    S.fpr={kind:'home',name:'',amount:'',ccy:'EGP',grams:'',karat:'21',ownedDate:'',hawlToday:true,goldPurpose:null,collectible:'sure',investPurpose:'trade',totalBalance:'',digital:false,cryptoConfirm:false};
    S.fp={date:today(),to:'',amount:'',ccy:'EGP'}; S.formErr=''; S.fpDateErr=''; S.hawlErr='';
    S.editSav=null; S.editProp=null; S.editPay=null; S.tab='sum'; render();`);
}
function calc(window) { return JSON.parse(ev(window, 'JSON.stringify(calc())')); }
function pickDate(window, document, prefix, d, m, y) {
  if (y !== '') setSelect(window, document, `#${prefix}_y`, y);
  if (m !== '') setSelect(window, document, `#${prefix}_m`, m);
  if (d !== '') setSelect(window, document, `#${prefix}_d`, d);
}
function approx(a, b) { return Math.abs(a - b) < 0.01; }
async function tick(ms = 60) { await new Promise(r => setTimeout(r, ms)); }
function bodyText(document) { return (document.getElementById('app') || {}).textContent || ''; }

(async () => {
  const { dom, window, document } = await bootApp(HTML);
  check('app boots', ev(window, 'S.view') === 'app');
  // Live-ish rates: gold 3766.67 USD/oz, silver 46.4855 USD/oz, EGP 48 per USD.
  ev(window, `S.rates={ts:Date.now(),date:'2026-12-03',usd:{usd:1,egp:48,sar:3.75,xau:${1 / 3766.67},xag:${1 / 46.4855}},fx:'live',gold:'live',silver:'live'}; S.ratePhase='ok'; render();`);
  const g24 = ev(window, 'goldGram(24)');
  const sGram = ev(window, 'silverGram()');
  const goldNisab = g24 * 85, silverNisab = sGram * 595;
  console.log('gold nisab =', goldNisab, '| silver nisab =', silverNisab);

  // ============ P-02. hawl question: no pre-selection, mandatory ============
  console.log('\n-- P-02. hawl question --');
  fresh(window);
  click(document, '[data-tab="sav"]');
  ev(window, `S.fsv.hawlToday=null; render();`);
  check('P02 no hawl radio pre-selected on a fresh add form', !document.querySelector('input[name="sv_hawlToday"]:checked'));
  check('P02 note warns that today defers old wealth a full hawl', /لو المال قديم واخترت/.test(bodyText(document)));
  setInput(window, document, '#sv_amount', '600000');
  click(document, '#sv_add');
  await tick();
  let a = JSON.parse(ev(window, 'JSON.stringify(S.assets)'));
  check('P02 add blocked without answering the hawl question', a.length === 0 && /بداية الحول/.test(ev(window, 'S.formErr') || ''), JSON.stringify(a));
  document.querySelector('input[name="sv_hawlToday"][value="no"]').click();
  await tick();
  click(document, '#sv_add');
  await tick();
  a = JSON.parse(ev(window, 'JSON.stringify(S.assets)'));
  check('P02 add blocked when past-date chosen but no date picked', a.length === 0 && /تاريخ الامتلاك/.test(ev(window, 'S.formErr') || ''), JSON.stringify(a));
  pickDate(window, document, 'sv_ownedDate', 15, 6, 2025);
  await tick();
  click(document, '#sv_add');
  await tick();
  a = JSON.parse(ev(window, 'JSON.stringify(S.assets)'));
  check('P02 past date stored, item due in its own hawl (not a year from entry)', a.length === 1 && a[0].ownedDate === '2025-06-15', JSON.stringify(a));
  let c = calc(window);
  check('P02 old wealth with past date is due now (15,000)', c.due === 15000, JSON.stringify(c));

  // ============ A-01 step 1. valuation-date notice ============
  console.log('\n-- A-01 step 1. valuation notice --');
  fresh(window);
  ev(window, `S.assets=[{id:'a1',kind:'cash',name:'مدخرات',amount:600000,ccy:'EGP',ownedDate:'2025-06-15'}]; render();`);
  click(document, '[data-tab="sum"]');
  let sumText = bodyText(document);
  check('A01 summary shows the today-prices notice', /محسوبة بأسعار اليوم/.test(sumText) && /سعر يوم تمام الحول/.test(sumText));
  check('A01 summary lists the due item with its hawl date', /ميعاد حوله/.test(sumText) && /مدخرات/.test(sumText));
  c = calc(window);
  const expectedDueDate = ev(window, `hawlDueDate('2025-06-15')`);
  check('A01 calc returns dueItems with the hawl date', c.dueItems.length === 1 && c.dueItems[0].dueDate === expectedDueDate, JSON.stringify(c.dueItems));
  click(document, '[data-tab="pay"]');
  check('A01 pays view shows the short notice', /محسوبة بأسعار اليوم/.test(bodyText(document)));

  // ============ P-07. nisab comparison line ============
  console.log('\n-- P-07. nisab comparison --');
  freshGold(window, 'lower');
  ev(window, `S.assets=[{id:'a1',kind:'cash',name:'مدخرات',amount:600000,ccy:'EGP',ownedDate:'2025-06-15'}]; render();`);
  click(document, '[data-tab="sum"]');
  sumText = bodyText(document);
  check('P07 summary shows the comparison line with both nisabs', /مقارنة أساس النصاب/.test(sumText) && /ذهب فقط/.test(sumText) && /أدنى النصابين/.test(sumText));
  const alt = JSON.parse(ev(window, 'JSON.stringify(calc({nisabBasis:"gold"}))'));
  check('P07 alternate-basis calc is gold nisab, totals unchanged otherwise', approx(alt.nisab, goldNisab) && alt.due === 15000, JSON.stringify(alt));
  check('P07 current-basis calc still lower (silver) nisab', approx(calc(window).nisab, silverNisab));
  click(document, '#hdrSettings');
  check('P07 settings shows the comparison line too', /مقارنة أساس النصاب/.test(bodyText(document)));
  check('P07 switching the setting still works (read-only line, no change)', ev(window, 'S.st.nisabBasis') === 'lower');

  // ============ A-02. nisab announcement ============
  console.log('\n-- A-02. nisab announcement --');
  check('A02 default basis unchanged (lower)', ev(window, 'S.st.nisabBasis') === 'lower');
  ev(window, `S.newAccount=true; S.st.setupSeen=false; decideViewAfterLoad(); render();`);
  check('A02 new account is routed to the setup screen', ev(window, 'S.view') === 'setup');
  let setupText = bodyText(document);
  check('A02 setup shows both nisab values', /نصاب الذهب/.test(setupText) && /نصاب الفضة/.test(setupText));
  check('A02 setup notes lower is a councils view, not consensus', /ليس إجماعًا/.test(setupText));
  check('A02 setup does not change the default', ev(window, 'S.st.nisabBasis') === 'lower');
  click(document, '#setupContinue');
  await tick();
  check('A02 continue goes to the app and marks setup seen', ev(window, 'S.view') === 'app' && ev(window, 'S.st.setupSeen') === true);
  ev(window, `S.newAccount=false; S.st.setupSeen=true; S.st.nisabBannerSeen=false; render();`);
  click(document, '[data-tab="sum"]');
  check('A02 existing account sees the one-time basis banner', /أساس النصاب في حسابك/.test(bodyText(document)) && /أدنى النصابين/.test(bodyText(document)));
  click(document, '#dismissNisabBanner');
  await tick();
  check('A02 banner dismissed once and stays dismissed', !/أساس النصاب في حسابك/.test(bodyText(document)) && ev(window, 'S.st.nisabBannerSeen') === true);

  // ============ A-09. scope text ============
  console.log('\n-- A-09. scope --');
  fresh(window);
  click(document, '[data-tab="about"]');
  let aboutText = bodyText(document);
  check('A09 About states what the app covers at 2.5%', /النقود والذهب والفضة وعروض التجارة والأسهم والديون/.test(aboutText) && /2\.5%/.test(aboutText));
  check('A09 About states what it does NOT cover', /ولا يغطي زكاة الزروع والثمار والأنعام والركاز والمعادن/.test(aboutText));
  click(document, '[data-tab="sum"]');
  check('A09 bottom notes callout states the scope', /ولا يغطي زكاة الزروع والثمار/.test(bodyText(document)));

  // ============ A-04. gold review prompt for old items ============
  console.log('\n-- A-04. gold review prompt --');
  freshGold(window, 'lower');
  ev(window, `S.st.goldReviewSeen=false; S.assets=[{id:'g1',kind:'gold',name:'سبيكة قديمة',amount:0,grams:100,karat:24,ownedDate:'2025-06-15',goldPurpose:'save'}]; render();`);
  click(document, '[data-tab="sav"]');
  check('A04 review prompt lists the old gold item', /راجع غرض بنود الذهب/.test(bodyText(document)) && /سبيكة قديمة/.test(bodyText(document)));
  let g = JSON.parse(ev(window, 'JSON.stringify(S.assets)'))[0];
  check('A04 ruling unchanged before review', g.goldPurpose === 'save' && g.goldPurposeConfirmed !== true);
  click(document, '[data-goldreview="g1:jewelry"]');
  await tick();
  g = JSON.parse(ev(window, 'JSON.stringify(S.assets)'))[0];
  check('A04 confirming jewelry updates the ruling + confirmed flag', g.goldPurpose === 'jewelry' && g.goldPurposeConfirmed === true, JSON.stringify(g));
  check('A04 prompt gone once all old gold is reviewed', !/راجع غرض بنود الذهب/.test(bodyText(document)));
  ev(window, `S.assets=[{id:'g2',kind:'gold',name:'سبيكة ثانية',amount:0,grams:50,karat:24,ownedDate:'2025-06-15',goldPurpose:'save'}]; S.st.goldReviewSeen=false; render();`);
  check('A04 prompt returns for another unreviewed item', /راجع غرض بنود الذهب/.test(bodyText(document)));
  click(document, '#dismissGoldReview');
  await tick();
  check('A04 dismiss hides the prompt and records it', !/راجع غرض بنود الذهب/.test(bodyText(document)) && ev(window, 'S.st.goldReviewSeen') === true);
  g = JSON.parse(ev(window, 'JSON.stringify(S.assets)'))[0];
  check('A04 dismiss does not change the ruling', g.goldPurpose === 'save' && g.goldPurposeConfirmed !== true);

  // ============ A-07. crypto labeling + conscious confirmation ============
  console.log('\n-- A-07. crypto labeling --');
  fresh(window);
  click(document, '[data-tab="sav"]');
  pickRadio(document, 'sv_kind', 'invest');
  check('A07 add form uses the unified crypto wording', bodyText(document).includes('يُحتسب هنا على أنه مال نامٍ، وحكم زكاة العملات الرقمية محل خلاف معاصر ولم يُحسم'));
  check('A07 digital checkbox present', !!document.querySelector('#sv_digital'));
  check('A07 confirm box hidden until digital is checked', !document.querySelector('#sv_cryptoConfirm'));
  document.querySelector('#sv_digital').click();
  await tick();
  check('A07 confirm box appears for a digital asset (first time)', !!document.querySelector('#sv_cryptoConfirm'));
  setInput(window, document, '#sv_amount', '100000');
  click(document, '#sv_add');
  await tick();
  a = JSON.parse(ev(window, 'JSON.stringify(S.assets)'));
  check('A07 digital asset blocked without the conscious confirmation', a.length === 0 && /أكّد أولًا/.test(ev(window, 'S.formErr') || ''), JSON.stringify(a));
  document.querySelector('#sv_cryptoConfirm').click();
  await tick();
  click(document, '#sv_add');
  await tick();
  a = JSON.parse(ev(window, 'JSON.stringify(S.assets)'));
  check('A07 confirmed digital asset saved with digital flag + cryptoConfirmed', a.length === 1 && a[0].digital === true && ev(window, 'S.st.cryptoConfirmed') === true, JSON.stringify(a));
  check('A07 entry shows the digital tag', /أصل رقمي/.test(bodyText(document)));
  click(document, '[data-tab="sum"]');
  check('A07 summary shows the unified wording when a digital asset exists', bodyText(document).includes('يُحتسب هنا على أنه مال نامٍ، وحكم زكاة العملات الرقمية محل خلاف معاصر ولم يُحسم'));
  click(document, '[data-tab="about"]');
  check('A07 About page uses the same wording', bodyText(document).includes('يُحتسب هنا على أنه مال نامٍ، وحكم زكاة العملات الرقمية محل خلاف معاصر ولم يُحسم'));
  // second digital asset: no confirm box anymore
  click(document, '[data-tab="sav"]');
  pickRadio(document, 'sv_kind', 'invest');
  document.querySelector('#sv_digital').click();
  await tick();
  check('A07 second digital asset needs no confirm box', !document.querySelector('#sv_cryptoConfirm'));
  document.querySelector('input[name="sv_hawlToday"][value="yes"]').click();
  setInput(window, document, '#sv_amount', '50000');
  click(document, '#sv_add');
  await tick();
  a = JSON.parse(ev(window, 'JSON.stringify(S.assets)'));
  check('A07 second digital asset saved directly', a.length === 2, JSON.stringify(a));

  // ============ T-11. payment original currency ============
  console.log('\n-- T-11. payment currency --');
  fresh(window);
  ev(window, `S.assets=[{id:'a1',kind:'cash',name:'مدخرات',amount:600000,ccy:'EGP',ownedDate:'2025-06-15'}]; render();`);
  click(document, '[data-tab="pay"]');
  setSelect(window, document, '#fp_ccy', 'USD');
  setInput(window, document, '#fp_amount', '100');
  setInput(window, document, '#fp_to', 'فقير');
  click(document, '#addPay');
  await tick();
  let p = JSON.parse(ev(window, 'JSON.stringify(S.pays)'))[0];
  check('T11 USD pay stored with original + converted + rate', p.origAmount === 100 && p.origCcy === 'USD' && p.amount === 4800 && p.ccy === 'EGP' && p.rate === 48, JSON.stringify(p));
  check('T11 pays list shows the original amount/currency', /100 دولار/.test(bodyText(document)));
  c = calc(window);
  check('T11 calc totals unchanged (paid = converted 4800, left 10200)', c.paid === 4800 && c.left === 10200, JSON.stringify(c));
  ev(window, `window.__csv=null; window.downloadFile=(n,content,t)=>{window.__csv=content;};`);
  ev(window, `exportCSV();`);
  const csv = ev(window, 'window.__csv') || '';
  check('T11 CSV includes original amount/currency/rate columns', csv.includes('المبلغ الأصلي') && csv.includes('100') && csv.includes('USD') && csv.includes('48'), csv.slice(0, 500));
  // old pay without original fields is tagged, not invented
  ev(window, `S.pays=[{id:'old1',date:'2026-01-01',to:'قديم',amount:2000,ccy:'EGP'}]; render();`);
  check('T11 old pay tagged as original-currency-not-recorded', /العملة الأصلية غير مسجلة/.test(bodyText(document)));
  // editing a pay pre-fills the ORIGINAL amount/currency
  ev(window, `S.pays=[{id:'p1',date:'2026-01-01',to:'فقير',amount:4800,ccy:'EGP',origAmount:100,origCcy:'USD',rate:48}]; render();`);
  click(document, '[data-editask="pay:p1"]');
  await tick();
  check('T11 edit pre-fills original 100 USD', ev(window, 'S.fp.amount') === '100' && ev(window, 'S.fp.ccy') === 'USD', JSON.stringify(ev(window, 'S.fp')));

  // ============ T-06. strict import validation ============
  console.log('\n-- T-06. import validation --');
  const mixed = {
    app: 'zakaty', version: 1, exportedAt: new Date().toISOString(),
    settings: { base: 'EGP', karat: '24', mode: 'manual', goldPrice: '', grams: '85', manualNisab: '100000', hawlStart: '' },
    incomes: [],
    assets: [
      { id: 'ok1', kind: 'cash', name: 'سليم', amount: 100000, ccy: 'EGP', ownedDate: '2025-06-15' },
      { id: 'bad1', kind: 'cash', name: 'سالب', amount: -500, ccy: 'EGP', ownedDate: '2025-06-15' },
      { id: 'bad2', kind: 'cash', name: 'عملة غريبة', amount: 1000, ccy: 'XXX', ownedDate: '2025-06-15' },
      { id: 'bad3', kind: 'gold', name: 'ذهب بلا وزن', amount: 0, grams: 0, karat: 24, ownedDate: '2025-06-15', goldPurpose: 'save' },
      { id: 'bad4', kind: 'cash', name: 'تاريخ مستحيل', amount: 1000, ccy: 'EGP', ownedDate: '2025-02-30' },
    ],
    pays: [
      { id: 'p-ok', date: '2026-01-01', to: 'فقير', amount: 5000, ccy: 'EGP' },
      { id: 'p-bad', date: '2026-01-01', to: 'فقير', amount: 100, ccy: 'XXX' },
    ],
  };
  ev(window, `window.__mixed = ${JSON.stringify(mixed)};`);
  const rep = JSON.parse(ev(window, 'JSON.stringify(validateBackup(window.__mixed))'));
  check('T06 validateBackup: 1 ok asset, 4 bad with reasons', rep.assets.ok.length === 1 && rep.assets.bad.length === 4 && rep.assets.bad.every(b => b.reasons.length > 0), JSON.stringify(rep.assets.bad));
  check('T06 validateBackup: 1 ok pay, 1 bad pay', rep.pays.ok.length === 1 && rep.pays.bad.length === 1, JSON.stringify(rep.pays.bad));
  ev(window, `window.__file = new window.File([JSON.stringify(window.__mixed)], 'backup.json', {type:'application/json'});`);
  ev(window, `importBackup(window.__file);`);
  await tick(400);
  a = JSON.parse(ev(window, 'JSON.stringify(S.assets)'));
  check('T06 full import keeps only valid items', a.length === 1 && a[0].id === 'ok1', JSON.stringify(a));
  const rep2 = JSON.parse(ev(window, 'JSON.stringify(S.lastImportReport)'));
  check('T06 import report recorded', rep2 !== null && rep2.assets.bad.length === 4 && rep2.pays.bad.length === 1, JSON.stringify(rep2));
  // calc/render survive invalid items already in state
  ev(window, `S.assets=[{id:'g1',kind:'cash',name:'سليم',amount:600000,ccy:'EGP',ownedDate:'2025-06-15'}, null, {id:'b1',kind:'cash',name:'مبلغ نصي',amount:'abc',ccy:'EGP',ownedDate:'2025-06-15'}, {id:'b2',kind:'unknown',name:'نوع غريب',amount:100,ccy:'EGP'}]; S.tab='sum'; render();`);
  c = calc(window);
  check('T06 calc survives invalid items (due still 15,000, invalidCount 3)', c.due === 15000 && c.invalidCount === 3, JSON.stringify(c));
  check('T06 summary shows the needs-review callout', /بنود تحتاج مراجعة/.test(bodyText(document)));
  check('T06 invalid entry is tagged in its list', /بيانات غير صالحة/.test(bodyText(document)));

  // ============ T-09. privacy wording ============
  console.log('\n-- T-09. privacy wording --');
  fresh(window);
  click(document, '#hdrSettings');
  click(document, '#setPriv');
  const privText = bodyText(document);
  check('T09 privacy states the owner has admin access', /مالك التطبيق يستطيع الوصول/.test(privText) && /لأغراض الدعم والتشغيل/.test(privText));
  check('T09 privacy lists third parties by name', /currency-api/.test(privText) && /gold-api/.test(privText) && /Coinbase/.test(privText) && /jsDelivr/.test(privText));
  check('T09 no "only you" claim remains', !/أنت فقط/.test(privText) && !/لا يراها أحد غيرك/.test(privText));
  check('T09 isolation between users still stated', /معزولة بين المستخدمين/.test(privText));

  // ============ T-02. save retry / draft / flush ============
  console.log('\n-- T-02. save retry + draft + flush --');
  fresh(window);
  ev(window, `window.__upsertCalls=0; window.__failUpserts=1; window.__saved=null; sb.from=()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:null,error:null})})}), upsert: async (row)=>{ window.__upsertCalls++; if (window.__upsertCalls<=window.__failUpserts) return {error:{message:'boom'}}; window.__saved=row; return {error:null}; }});`);
  ev(window, `S.assets=[{id:'r1',kind:'cash',name:'اختبار',amount:1000,ccy:'EGP',ownedDate:'2025-06-15'}]; scheduleSave();`);
  await tick(900);
  check('T02 failed save shows retry status and keeps the local draft', ev(window, 'S.saveState') === 'error' && ev(window, `localStorage.getItem('zakaty-draft')`) !== null, ev(window, 'S.saveState'));
  check('T02 retry indicator text', /سنعيد المحاولة/.test(document.getElementById('saveState') ? document.getElementById('saveState').textContent : ''));
  await tick(1600);
  check('T02 retry succeeds automatically (2 upsert calls)', ev(window, 'window.__upsertCalls') === 2 && ev(window, 'S.saveState') === 'saved', 'calls=' + ev(window, 'window.__upsertCalls') + ' state=' + ev(window, 'S.saveState'));
  check('T02 draft cleared after successful save', ev(window, `localStorage.getItem('zakaty-draft')`) === null);
  // draft newer than cloud -> restore offer
  ev(window, `localStorage.setItem('zakaty-draft', JSON.stringify({userId:'test-user', ts:Date.now(), seq:9, payload:{settings:{base:'EGP',karat:'24',mode:'manual',goldPrice:'',grams:'85',manualNisab:'100000',hawlStart:''}, incomes:[], assets:[{id:'d1',kind:'cash',name:'مسودة',amount:700000,ccy:'EGP',ownedDate:'2025-06-15'}], pays:[]}}));`);
  ev(window, `sb.from = () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { data: { settings: { base:'EGP', karat:'24', mode:'manual', goldPrice:'', grams:'85', manualNisab:'100000', hawlStart:'' }, incomes:[], assets:[], pays:[] }, updated_at: new Date(Date.now()-3600000).toISOString() }, error: null }) }) }), upsert: async () => ({ error: null }) });`);
  await ev(window, `loadState('test-user')`);
  check('T02 draft offer appears when local draft is newer than cloud', ev(window, 'S.draftOffer') !== null);
  ev(window, `render();`);
  check('T02 restore banner shown', !!document.getElementById('restoreDraft'));
  click(document, '#restoreDraft');
  await tick(100);
  a = JSON.parse(ev(window, 'JSON.stringify(S.assets)'));
  check('T02 restore applies the draft assets', a.length === 1 && a[0].id === 'd1', JSON.stringify(a));
  check('T02 draft cleared after restore', ev(window, `localStorage.getItem('zakaty-draft')`) === null);
  // draft older than cloud -> no offer
  ev(window, `localStorage.setItem('zakaty-draft', JSON.stringify({userId:'test-user', ts:Date.now()-7200000, seq:9, payload:{settings:{base:'EGP',karat:'24',mode:'manual',goldPrice:'',grams:'85',manualNisab:'100000',hawlStart:''}, incomes:[], assets:[{id:'d2',kind:'cash',name:'قديمة',amount:100,ccy:'EGP',ownedDate:'2025-06-15'}], pays:[]}}));`);
  await ev(window, `loadState('test-user')`);
  check('T02 no offer when the draft is older than cloud', ev(window, 'S.draftOffer') === null);
  ev(window, `localStorage.removeItem('zakaty-draft');`);
  // pagehide flush sends a keepalive upsert
  ev(window, `window.__fetchCalls=[]; window.fetch=(url,opts)=>{ window.__fetchCalls.push({url,opts}); return Promise.reject(new Error('no network')); };`);
  ev(window, `S.assets=[{id:'f1',kind:'cash',name:'x',amount:1000,ccy:'EGP',ownedDate:'2025-06-15'}];`);
  ev(window, `window.dispatchEvent(new window.Event('pagehide'));`);
  await tick(100);
  const fc = JSON.parse(ev(window, 'JSON.stringify(window.__fetchCalls.map(c=>({url:c.url, keepalive:c.opts&&c.opts.keepalive, body:c.opts&&c.opts.body})))'));
  check('T02 pagehide flush sends keepalive upsert with current data', fc.length === 1 && fc[0].keepalive === true && fc[0].url.includes('/rest/v1/user_state') && fc[0].body.includes('f1'), JSON.stringify(fc));
  ev(window, `sb.from = () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }), upsert: async () => ({ error: null }) });`);

  // ============ REGRESSION SPOT CHECK ============
  console.log('\n-- regression spot check --');
  fresh(window);
  ev(window, `S.assets=[{id:'a1',kind:'cash',name:'x',amount:600000,ccy:'EGP',ownedDate:'2025-06-15'}]; render();`);
  c = calc(window);
  check('R 600,000 EGP dated 15 Jun 2025 -> due 15,000', c.due === 15000, JSON.stringify(c));
  ev(window, `S.pays=[{id:'p1',date:today(),to:'فقير',amount:5000,ccy:'EGP'}]; render();`);
  c = calc(window);
  check('R 5,000 payment -> 10,000 remaining', c.left === 10000 && c.paid === 5000, JSON.stringify(c));

  dom.window.close();
  process.exit(summary('phases 1+2 (T-02, T-09, A-01, P-02, T-06, T-11, P-07, A-02, A-09, A-04, A-07)'));
})().catch(e => { console.error(e); process.exit(1); });
