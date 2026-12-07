// jsdom test suite for the fatwa recommendations (1-7) for zakaty-web.
// Drives the REAL rendered DOM and the page's own calc()/state.
const { bootApp, ev, $, click, setInput, setSelect, pickRadio, text, check, summary } = require('./harness');
const fs = require('fs');

const path = require('path');
const HTML = process.argv[2] || (fs.existsSync(path.join(__dirname, '..', 'index.html')) ? path.join(__dirname, '..', 'index.html') : '/home/hatch/workspace/zakaty-web/index.html');

function fresh(window, basis) {
  ev(window, `S.st={base:'EGP',karat:'24',mode:'gold',nisabBasis:'${basis || 'lower'}',goldPrice:'',grams:'85',manualNisab:'',hawlStart:'2025-06-15'};
    S.assets=[]; S.pays=[]; S.incomes=[];
    S.fsv={kind:'cash',name:'',amount:'',ccy:'EGP',grams:'',karat:'21',ownedDate:'',hawlToday:true,goldPurpose:null,collectible:'sure',investPurpose:'trade',totalBalance:''};
    S.fpr={kind:'home',name:'',amount:'',ccy:'EGP',grams:'',karat:'21',ownedDate:'',hawlToday:true,goldPurpose:null,collectible:'sure',investPurpose:'trade',totalBalance:''};
    S.fp={date:today(),to:'',amount:'',ccy:'EGP'}; S.formErr=''; S.fpDateErr=''; S.hawlErr='';
    S.editSav=null; S.editProp=null; S.editPay=null; S.tab='sum'; render();`);
}
function calc(window) { return JSON.parse(ev(window, 'JSON.stringify(calc())')); }
function pickDate(window, document, prefix, d, m, y) {
  if (y !== '') setSelect(window, document, `#${prefix}_y`, y);
  if (m !== '') setSelect(window, document, `#${prefix}_m`, m);
  if (d !== '') setSelect(window, document, `#${prefix}_d`, d);
}
function chooseHawl(window, document, prefix, yes) {
  const radio = document.querySelector(`input[name="${prefix}_hawlToday"][value="${yes ? 'yes' : 'no'}"]`);
  if (!radio) throw new Error('missing hawl radio: ' + prefix + ' ' + (yes ? 'yes' : 'no'));
  radio.click();
}
function approx(a, b) { return Math.abs(a - b) < 0.01; }
function chooseMethod(window, document, prefix, method) {
  const radio = document.querySelector(`input[name="${prefix}_holdMethod"][value="${method}"]`);
  if (!radio) throw new Error('missing holdMethod radio: ' + prefix + ' ' + method);
  radio.click();
}
async function tick(ms = 30) { await new Promise(r => setTimeout(r, ms)); }

(async () => {
  const { dom, window, document } = await bootApp(HTML);
  check('app boots', ev(window, 'S.view') === 'app');

  // Live-ish rates: gold 3766.67 USD/oz, silver 46.4855 USD/oz, EGP 48 per USD.
  ev(window, `S.rates={ts:Date.now(),date:'2026-12-03',usd:{usd:1,egp:48,xau:${1 / 3766.67},xag:${1 / 46.4855}},fx:'live',gold:'live',silver:'live'}; S.ratePhase='ok'; render();`);
  const g24 = ev(window, 'goldGram(24)');
  const sGram = ev(window, 'silverGram()');
  const goldNisab = g24 * 85, silverNisab = sGram * 595;
  console.log('gold gram 24k =', g24, '| gold nisab =', goldNisab, '| silver gram =', sGram, '| silver nisab =', silverNisab);
  check('sanity: silver nisab << gold nisab', silverNisab > 1000 && silverNisab < goldNisab);

  // ============ A. NISAB BASIS ============
  console.log('\n-- A. nisab basis --');
  check('A0 new account defaults to lower-of-two', ev(window, 'S.st.nisabBasis') === 'lower');
  fresh(window, 'lower');
  let c = calc(window);
  check('A1 lower-of-two picks silver nisab', approx(c.nisab, silverNisab) && c.nisabBasis === 'lower' && approx(c.nisabSilver, silverNisab) && approx(c.nisabGold, goldNisab), JSON.stringify(c));
  check('A1 silverMissing false when price known', c.silverMissing === false);
  fresh(window, 'gold');
  c = calc(window);
  check('A2 gold-only nisab unchanged', approx(c.nisab, goldNisab) && c.nisabBasis === 'gold', JSON.stringify(c));
  fresh(window, 'silver');
  c = calc(window);
  check('A3 silver-only nisab = 595g silver', approx(c.nisab, silverNisab) && c.nisabBasis === 'silver', JSON.stringify(c));

  console.log('\n-- A4. summary shows both nisabs + which is in effect --');
  fresh(window, 'lower');
  click(document, '[data-tab="sum"]');
  let sumText = document.body.textContent || '';
  check('A4 summary shows gold nisab (85g)', /نصاب الذهب \(85 جم\)/.test(sumText), sumText.slice(0, 400));
  check('A4 summary shows silver nisab (595g)', /نصاب الفضة \(595 جم\)/.test(sumText));
  check('A4 summary states the effective (lower) nisab', /النصاب المعتمد هو الأدنى/.test(sumText));

  console.log('\n-- A5. silver price missing -> gold fallback + note --');
  fresh(window, 'lower');
  ev(window, `delete S.rates.usd.xag; render();`);
  c = calc(window);
  check('A5 fallback nisab = gold when silver unknown', approx(c.nisab, goldNisab) && c.silverMissing === true, JSON.stringify(c));
  click(document, '[data-tab="sum"]');
  check('A5 summary shows silver-unavailable note', /سعر الفضة غير متاح/.test(document.body.textContent || ''));
  ev(window, `S.rates.usd.xag=${1 / 46.4855}; S.rates.silver='live'; render();`);
  c = calc(window);
  check('A5b silver back -> lower-of-two again', approx(c.nisab, silverNisab) && c.silverMissing === false);

  console.log('\n-- A6. settings UI for nisab basis --');
  fresh(window, 'gold');
  click(document, '[data-tab="set"]');
  const basisOpts = [...document.querySelectorAll('#st_nisabBasis option')].map(o => o.value);
  check('A6 basis select exists with 3 options', basisOpts.join(',') === 'lower,gold,silver', basisOpts.join(','));
  check('A6 settings explains the councils view', /أدنى النصابين/.test(document.body.textContent || '') && /اللجنة الدائمة/.test(document.body.textContent || ''));
  check('A6 settings shows live silver gram price', /سعر جرام الفضة/.test(document.body.textContent || ''));
  setSelect(window, document, '#st_nisabBasis', 'silver');
  c = calc(window);
  check('A6b switching to silver changes nisab', approx(c.nisab, silverNisab) && ev(window, 'S.st.nisabBasis') === 'silver', JSON.stringify(c));

  // ============ B. MIGRATION (loadState) ============
  console.log('\n-- B. legacy migration --');
  ev(window, `sb.from = () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { data: { settings: { base:'EGP', karat:'24', mode:'gold', goldPrice:'', grams:'85', manualNisab:'', hawlStart:'2025-06-15' }, incomes:[], assets:[{id:'d1',kind:'debt',name:'قرض',amount:60000,ccy:'EGP',ownedDate:''}], pays:[] } }, error: null }) }) }), upsert: async () => ({ error: null }) });`);
  await ev(window, `loadState('test-user')`);
  check('B1 legacy account (no nisabBasis stored) stays gold-only', ev(window, 'S.st.nisabBasis') === 'gold');
  c = calc(window);
  check('B1 legacy debt treated as due-now (60000 deducted)', c.debts === 60000, JSON.stringify(c));
  ev(window, `sb.from = () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { data: { settings: { base:'EGP', karat:'24', mode:'gold', nisabBasis:'lower', goldPrice:'', grams:'85', manualNisab:'', hawlStart:'2025-06-15' }, incomes:[], assets:[], pays:[] } }, error: null }) }) }), upsert: async () => ({ error: null }) });`);
  await ev(window, `loadState('test-user')`);
  check('B2 stored basis lower is kept', ev(window, 'S.st.nisabBasis') === 'lower');
  // restore the harness stub (select returns no row) so later saves work
  ev(window, `sb.from = () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }), upsert: async () => ({ error: null }) });`);

  // ============ C. DEBTS: dueNow deducted, total display-only ============
  console.log('\n-- C. debts --');
  fresh(window, 'lower');
  click(document, '[data-tab="prop"]');
  pickRadio(document, 'pr_kind', 'debt');
  check('C0 debt form has due-now + total-balance fields', !!document.querySelector('#pr_amount') && !!document.querySelector('#pr_total'));
  check('C0 debt form explains due-now vs total', /القسط الحالّ/.test(document.body.textContent || ''));
  setInput(window, document, '#pr_name', 'قرض بيت');
  setInput(window, document, '#pr_amount', '100000');
  setInput(window, document, '#pr_total', '500000');
  click(document, '#pr_add');
  await tick();
  let a = JSON.parse(ev(window, 'JSON.stringify(S.assets)'));
  check('C1 debt stored: amount=dueNow 100000, totalBalance 500000', a.length === 1 && a[0].amount === 100000 && a[0].totalBalance === 500000, JSON.stringify(a));
  c = calc(window);
  check('C1 only dueNow is deducted (debts=100000, not 500000)', c.debts === 100000, JSON.stringify(c));
  check('C1 entry shows total balance as display-only', /إجمالي رصيد القرض/.test(document.body.textContent || ''));
  check('C1 properties debt hint mentions القسط الحالّ', /القسط الحالّ/.test(document.body.textContent || ''));

  console.log('\n-- C2. dueNow deduction changes the due amount --');
  fresh(window, 'lower');
  ev(window, `S.assets=[{id:'c1',kind:'cash',name:'نقد',amount:600000,ccy:'EGP',ownedDate:'2025-06-15'},{id:'d1',kind:'debt',name:'قرض',amount:100000,totalBalance:500000,ccy:'EGP',ownedDate:''}]; render();`);
  c = calc(window);
  check('C2 net 500000 -> due 12500 (not 2500 if full loan were deducted)', c.due === 12500 && c.net === 500000, JSON.stringify(c));

  console.log('\n-- C3. legacy debt without totalBalance --');
  fresh(window, 'lower');
  ev(window, `S.assets=[{id:'d1',kind:'debt',name:'قرض قديم',amount:60000,ccy:'EGP',ownedDate:''}]; render();`);
  c = calc(window);
  check('C3 legacy debt amount still deducted as-is', c.debts === 60000);

  // ============ D. GOLD PURPOSE ============
  console.log('\n-- D. gold purpose --');
  fresh(window, 'lower');
  click(document, '[data-tab="sav"]');
  pickRadio(document, 'sv_kind', 'gold');
  check('D0 gold form has purpose question (radios, no pre-selection)', document.querySelectorAll('input[name="sv_goldPurpose"]').length === 2 && !document.querySelector('input[name="sv_goldPurpose"]:checked'));
  check('D0 gold form explains the disagreement', /الجمهور/.test(document.body.textContent || '') && /ابن باز/.test(document.body.textContent || ''));
  document.querySelector('input[name="sv_goldPurpose"][value="jewelry"]').click();
  setInput(window, document, '#sv_grams', '10');
  click(document, '#sv_add');
  await tick();
  a = JSON.parse(ev(window, 'JSON.stringify(S.assets)'));
  check('D1 jewelry gold stored with goldPurpose=jewelry', a.length === 1 && a[0].goldPurpose === 'jewelry', JSON.stringify(a));
  c = calc(window);
  check('D1 jewelry gold excluded from zakatable', c.zakatable === 0, JSON.stringify(c));
  check('D1 jewelry gold counted as exempt', c.exempt > 50000, JSON.stringify(c));
  check('D1 entry shows زينة للاستعمال', /زينة للاستعمال/.test(document.body.textContent || ''));

  console.log('\n-- D2. saving gold (default) still counted --');
  fresh(window, 'lower');
  click(document, '[data-tab="sav"]');
  pickRadio(document, 'sv_kind', 'gold');
  check('D2 no gold-purpose radio pre-selected', !document.querySelector('input[name="sv_goldPurpose"]:checked'));
  setInput(window, document, '#sv_grams', '10');
  click(document, '#sv_add');
  await tick();
  a = JSON.parse(ev(window, 'JSON.stringify(S.assets)'));
  check('D2 gold cannot be saved without answering the purpose question', a.length === 0 && /غرض الذهب/.test(ev(window, 'S.formErr') || ''), JSON.stringify(a));
  document.querySelector('input[name="sv_goldPurpose"][value="save"]').click();
  click(document, '#sv_add');
  await tick();
  a = JSON.parse(ev(window, 'JSON.stringify(S.assets)'));
  check('D2 answering save stores goldPurpose=save + confirmed', a.length === 1 && a[0].goldPurpose === 'save' && a[0].goldPurposeConfirmed === true, JSON.stringify(a));
  c = calc(window);
  check('D2 saving gold counted in zakatable', c.zakatable > 50000, JSON.stringify(c));

  console.log('\n-- D3. legacy gold without purpose stays zakatable --');
  fresh(window, 'lower');
  ev(window, `S.assets=[{id:'g1',kind:'gold',name:'ذهب قديم',amount:0,grams:10,karat:24,ownedDate:'2025-06-15'}]; render();`);
  c = calc(window);
  check('D3 legacy gold counted', c.zakatable > 50000, JSON.stringify(c));

  // ============ E. DEBT OWED TO YOU ============
  console.log('\n-- E. owed collectibility --');
  fresh(window, 'lower');
  click(document, '[data-tab="sav"]');
  pickRadio(document, 'sv_kind', 'owed');
  check('E0 owed form has collectibility select', !!document.querySelector('#sv_collectible'));
  setSelect(window, document, '#sv_collectible', 'doubtful');
  setInput(window, document, '#sv_amount', '100000');
  click(document, '#sv_add');
  await tick();
  a = JSON.parse(ev(window, 'JSON.stringify(S.assets)'));
  check('E1 doubtful debt stored', a.length === 1 && a[0].collectible === 'doubtful', JSON.stringify(a));
  c = calc(window);
  check('E1 doubtful debt excluded from zakatable', c.zakatable === 0, JSON.stringify(c));
  check('E1 entry shows مشكوك فيه', /مشكوك فيه/.test(document.body.textContent || ''));

  console.log('\n-- E2. guaranteed debt (default) counted --');
  fresh(window, 'lower');
  click(document, '[data-tab="sav"]');
  pickRadio(document, 'sv_kind', 'owed');
  setInput(window, document, '#sv_amount', '100000');
  click(document, '#sv_add');
  await tick();
  c = calc(window);
  check('E2 guaranteed debt counted', c.zakatable === 100000, JSON.stringify(c));

  console.log('\n-- E3. legacy owed without collectible counted --');
  fresh(window, 'lower');
  ev(window, `S.assets=[{id:'o1',kind:'owed',name:'دين قديم',amount:100000,ccy:'EGP',ownedDate:'2025-06-15'}]; render();`);
  c = calc(window);
  check('E3 legacy owed counted', c.zakatable === 100000);

  // ============ F. INVEST PURPOSE ============
  console.log('\n-- F. invest purpose --');
  fresh(window, 'lower');
  click(document, '[data-tab="sav"]');
  pickRadio(document, 'sv_kind', 'invest');
  check('F0 invest form has purpose select', !!document.querySelector('#sv_investPurpose'));
  check('F0 invest form mentions crypto dispute (unified wording, A-07)', /يُحتسب هنا على أنه مال نامٍ، وحكم زكاة العملات الرقمية محل خلاف معاصر ولم يُحسم/.test(document.body.textContent || ''));
  setSelect(window, document, '#sv_investPurpose', 'hold');
  check('F1 hold shows the method question (no pre-selection)', /طريقة زكاة أسهم الاقتناء/.test(document.body.textContent || ''));
  check('F1 method list has all six methods', JSON.stringify([...document.querySelectorAll('input[name="sv_holdMethod"]')].map(r => r.value)) === JSON.stringify(['full', 'ratio', 'proxy25', 'proxy30', 'dividends', 'announced']));
  check('F1 no method is pre-selected', ![...document.querySelectorAll('input[name="sv_holdMethod"]')].some(r => r.checked));
  setInput(window, document, '#sv_amount', '100000');
  click(document, '#sv_add');
  await tick();
  a = JSON.parse(ev(window, 'JSON.stringify(S.assets)'));
  check('F1 add is blocked until the method is chosen (د7)', a.length === 0 && /اختر طريقة زكاة أسهم الاقتناء/.test(document.body.textContent || ''), JSON.stringify(a));
  chooseMethod(window, document, 'sv', 'full');
  click(document, '#sv_add');
  await tick();
  a = JSON.parse(ev(window, 'JSON.stringify(S.assets)'));
  check('F1 hold stored with investPurpose=hold and holdMethod=full', a.length === 1 && a[0].investPurpose === 'hold' && a[0].holdMethod === 'full', JSON.stringify(a));
  c = calc(window);
  check('F1 hold still counts FULL value (cautious default)', c.zakatable === 100000, JSON.stringify(c));
  check('F1 entry shows اقتناء للريع', /اقتناء للريع/.test(document.body.textContent || ''));

  // ============ G. UI CLARIFICATIONS ============
  console.log('\n-- G. UI clarifications --');
  fresh(window, 'lower');
  click(document, '[data-tab="sav"]');
  check('G1 savings note: money saved for a house stays zakatable', /يبقى زكاتيًا حتى تشتري البيت/.test(document.body.textContent || ''));
  click(document, '[data-tab="prop"]');
  pickRadio(document, 'pr_kind', 'home');
  setSelect(window, document, '#pr_homePurpose', 'rented');
  check('G2 home form: rented property value non-zakatable, rent as cash', [...document.querySelectorAll('.hint')].map(e => e.textContent).join(' ').includes('العقار المؤجر: قيمته غير زكاتية'));
  click(document, '[data-tab="sum"]');
  check('G3 summary: below-nisab mid-hawl breaks the hawl', /انقطع الحول/.test(document.body.textContent || ''));

  // ============ H. ABOUT PAGE ============
  console.log('\n-- H. about page enrichment --');
  fresh(window, 'lower');
  click(document, '[data-tab="about"]');
  const aboutText = document.body.textContent || '';
  check('H1 who-may-not-receive section present', /من لا تجوز لهم الزكاة/.test(aboutText));
  check('H1 lists parents/children/spouse/rich/Ahl al-Bayt/non-Muslims', /الوالدان والأجداد/.test(aboutText) && /الزوجة/.test(aboutText) && /آل بيت النبي/.test(aboutText) && /غير المسلم/.test(aboutText));
  check('H1 wife may give to poor husband', /يجوز للزوجة أن تدفع زكاتها إلى زوجها الفقير/.test(aboutText));
  check('H2 zakat al-mal vs zakat al-Fitr note', /زكاة الفطر/.test(aboutText) && /صاع من غالب قوت البلد/.test(aboutText));
  check('H2 about intro reflects nisab-basis setting', /أساس النصاب في الإعدادات/.test(aboutText));

  // ============ I. EMPTY ACCOUNT + LOADING GATE ============
  console.log('\n-- I. empty account + loading gate --');
  fresh(window, 'lower');
  click(document, '[data-tab="sum"]');
  check('I1 empty account shows the empty state after load', /مالك ما بلغش النصاب/.test(document.body.textContent || ''));
  check('I2 no skeleton once loaded', !document.querySelector('.skel') && ev(window, 'S.dataLoaded') === true);
  check('I3 rate bar mentions silver', /الفضة/.test(document.body.textContent || ''));

  // ============ J. REGRESSION SPOT-CHECK ============
  console.log('\n-- J. regression spot-check: 600k scenario --');
  fresh(window, 'lower');
  click(document, '[data-tab="sav"]');
  chooseHawl(window, document, 'sv', false);
  setInput(window, document, '#sv_amount', '600000');
  pickDate(window, document, 'sv_ownedDate', 15, 6, 2025);
  click(document, '#sv_add');
  await tick();
  c = calc(window);
  check('J1 600000 dated 2025-06-15 -> due 15000', c.due === 15000, JSON.stringify(c));
  click(document, '[data-tab="sum"]');
  check('J1 headline shows due 15000', /الزكاة المستحقة: 15,000/.test(text(document, '#headLine') || ''), text(document, '#headLine'));

  dom.window.close();
  process.exitCode = summary('fatwa recommendations 1-7');
})().catch(e => { console.error(e); process.exit(1); });
