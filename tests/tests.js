// Full jsdom test suite for the dropdown-date + per-item-hawl change,
// including the hawl-start question (نعم/لا) and the instructions.
// Drives the REAL rendered DOM and the page's own calc()/state.
const { bootApp, ev, $, click, setInput, setSelect, text, check, summary } = require('./harness');
const fs = require('fs');

const path = require('path');
const HTML = process.argv[2] || (fs.existsSync(path.join(__dirname, '..', 'index.html')) ? path.join(__dirname, '..', 'index.html') : '/home/hatch/workspace/zakaty-web/index.html');

function fresh(window) {
  ev(window, `S.st={base:'EGP',karat:'24',mode:'manual',goldPrice:'',grams:'85',manualNisab:'100000',hawlStart:''};
    S.assets=[]; S.pays=[]; S.incomes=[]; S.fsv={kind:'cash',name:'',amount:'',ccy:'EGP',grams:'',karat:'21',ownedDate:'',hawlToday:null};
    S.fpr={kind:'home',name:'',amount:'',ccy:'EGP',grams:'',karat:'21',ownedDate:'',hawlToday:null};
    S.fp={date:today(),to:'',amount:'',ccy:'EGP'}; S.formErr=''; S.fpDateErr=''; S.hawlErr='';
    S.editSav=null; S.editProp=null; S.editPay=null;
    S.tab='sum'; render();`);
}
function calc(window) { return JSON.parse(ev(window, 'JSON.stringify(calc())')); }
function pickDate(window, document, prefix, d, m, y) {
  // set year, then month, then day (day options resize on month/year change)
  if (y !== '') setSelect(window, document, `#${prefix}_y`, y);
  if (m !== '') setSelect(window, document, `#${prefix}_m`, m);
  if (d !== '') setSelect(window, document, `#${prefix}_d`, d);
}
function chooseHawl(window, document, prefix, yes) {
  const radio = document.querySelector(`input[name="${prefix}_hawlToday"][value="${yes ? 'yes' : 'no'}"]`);
  if (!radio) throw new Error('missing hawl radio: ' + prefix + ' ' + (yes ? 'yes' : 'no'));
  radio.click();
}
function hawlChecked(document, prefix) {
  const y = document.querySelector(`input[name="${prefix}_hawlToday"][value="yes"]`);
  const n = document.querySelector(`input[name="${prefix}_hawlToday"][value="no"]`);
  return { yes: !!(y && y.checked), no: !!(n && n.checked) };
}
async function tick(ms = 30) { await new Promise(r => setTimeout(r, ms)); }

(async () => {
  const { window, document } = await bootApp(HTML);
  check('app boots', ev(window, 'S.view') === 'app');
  const TODAY = ev(window, 'today()');
  console.log('today =', TODAY, '| hawlDue(2025-06-15) =', ev(window, `hawlDueDate('2025-06-15')`), '| hawlDue(2026-11-01) =', ev(window, `hawlDueDate('2026-11-01')`), '| hawlDue(today) =', ev(window, `hawlDueDate(today())`));

  // ============ A. THE USER'S SCENARIO (bug fix) ============
  console.log('\n-- A. user scenario: 2025 savings, NO global hawl --');
  fresh(window);
  click(document, '[data-tab="sav"]');
  chooseHawl(window, document, 'sv', false); // لا: pick the real 2025 date
  check('A0 after لا, savings form has 3 dropdowns + hidden field',
    !!document.querySelector('#sv_ownedDate_d') && !!document.querySelector('#sv_ownedDate_m') && !!document.querySelector('#sv_ownedDate_y')
    && document.querySelector('#sv_ownedDate').tagName === 'INPUT' && document.querySelector('#sv_ownedDate').type === 'hidden');
  setInput(window, document, '#sv_amount', '200000');
  pickDate(window, document, 'sv_ownedDate', 15, 6, 2025);
  check('dropdowns assemble 2025-06-15', ev(window, `S.fsv.ownedDate`) === '2025-06-15');
  check('hidden field holds 2025-06-15', document.querySelector('#sv_ownedDate').value === '2025-06-15');
  click(document, '#sv_add');
  await tick();
  let a = JSON.parse(ev(window, 'JSON.stringify(S.assets)'));
  check('asset stored with ownedDate 2025-06-15', a.length === 1 && a[0].ownedDate === '2025-06-15');
  let c = calc(window);
  check('A1 due = 5000 (was 0 before fix)', c.due === 5000, JSON.stringify(c));
  check('A1 hawlState = due', c.hawlState === 'due');
  check('A1 dueProjected = 5000', c.dueProjected === 5000);
  check('A1 pendingTotal = 0', c.pendingTotal === 0);
  click(document, '[data-tab="sum"]');
  check('A1 headline shows DUE amount', /الزكاة المستحقة: 5,000/.test(text(document, '#headLine') || ''), text(document, '#headLine'));
  check('A1 summary hero shows due 5000', /الزكاة المستحقة5,000 جنيه/.test(text(document, '.hero') || ''), text(document, '.hero'));
  check('A1 due banner shown', /ميعاد الزكاة حلّ/.test(document.body.textContent || ''));
  click(document, '[data-tab="sav"]');
  check('A1 list shows owned + hawl due date', /ميعاد حوله/.test(document.body.textContent || ''));

  console.log('\n-- A2. same item dated in the future -> pending, not due --');
  fresh(window);
  click(document, '[data-tab="sav"]');
  chooseHawl(window, document, 'sv', false);
  setInput(window, document, '#sv_amount', '200000');
  pickDate(window, document, 'sv_ownedDate', 1, 11, 2026);
  click(document, '#sv_add');
  await tick();
  c = calc(window);
  check('A2 due = 0', c.due === 0, JSON.stringify(c));
  check('A2 pending = 5000', c.pending === 5000);
  check('A2 hawlState = pending', c.hawlState === 'pending');
  check('A2 nextDueDate = hawl anniversary of 2026-11-01', c.nextDueDate === ev(window, `hawlDueDate('2026-11-01')`), c.nextDueDate);
  click(document, '[data-tab="sum"]');
  check('A2 headline shows expected with due date', /الزكاة المتوقعة: 5,000/.test(text(document, '#headLine') || '') && /تستحق في/.test(text(document, '#headLine') || ''), text(document, '#headLine'));

  console.log('\n-- A3. mixed: one due (2025) + one pending (2026-11) --');
  fresh(window);
  ev(window, `S.assets=[{id:'a1',kind:'cash',name:'قديم',amount:200000,ccy:'EGP',ownedDate:'2025-06-15'},{id:'a2',kind:'cash',name:'جديد',amount:200000,ccy:'EGP',ownedDate:'2026-11-01'}]; render();`);
  c = calc(window);
  check('A3 due = 5000', c.due === 5000, JSON.stringify(c));
  check('A3 pending = 5000', c.pending === 5000);
  check('A3 dueProjected = 10000', c.dueProjected === 10000);
  check('A3 hawlState = mixed', c.hawlState === 'mixed');
  click(document, '[data-tab="sum"]');
  const hl = text(document, '#headLine') || '';
  check('A3 headline shows due AND pending', /المستحقة: 5,000/.test(hl) && /والمتوقعة: 5,000/.test(hl), hl);
  const sumText = document.body.textContent || '';
  check('A3 summary shows both amounts', /المتوقعة \(معلّقة\)/.test(sumText) && /جزء من الزكاة مستحق الآن/.test(sumText));
  check('A3 banner shows due + pending', /ميعاد الزكاة حلّ/.test(sumText) && /والمتوقعة 5,000/.test(sumText));

  // ============ B. DROPDOWN BEHAVIOUR ============
  console.log('\n-- B. dropdown behaviour --');
  fresh(window);
  click(document, '[data-tab="sav"]');
  chooseHawl(window, document, 'sv', false);
  pickDate(window, document, 'sv_ownedDate', '', 2, 2025);
  let dayOpts = [...document.querySelectorAll('#sv_ownedDate_d option')].map(o => o.value);
  check('B1 Feb 2025 offers days 1..28 only (no Feb 29/30)', dayOpts.length === 29 && !dayOpts.includes('29') && !dayOpts.includes('30'), dayOpts.join(','));
  setSelect(window, document, '#sv_ownedDate_y', 2024);
  dayOpts = [...document.querySelectorAll('#sv_ownedDate_d option')].map(o => o.value);
  check('B2 Feb 2024 (leap) offers Feb 29', dayOpts.includes('29') && !dayOpts.includes('30'));
  pickDate(window, document, 'sv_ownedDate', 31, 1, 2025);
  check('B3 day 31 Jan selected', document.querySelector('#sv_ownedDate_d').value === '31');
  setSelect(window, document, '#sv_ownedDate_m', 2);
  check('B3 day clamps 31 -> 28 on Feb switch', document.querySelector('#sv_ownedDate_d').value === '28', document.querySelector('#sv_ownedDate_d').value);
  check('B3 assembled 2025-02-28', ev(window, 'S.fsv.ownedDate') === '2025-02-28');
  const yearOpts = [...document.querySelectorAll('#sv_ownedDate_y option')].map(o => o.value);
  check('B4 years 1900..current year, plus empty', yearOpts[0] === '' && yearOpts[1] === String(new Date().getFullYear()) && yearOpts[yearOpts.length - 1] === '1900');
  const monthNames = [...document.querySelectorAll('#sv_ownedDate_m option')].map(o => o.textContent);
  check('B5 Arabic month names', monthNames[1] === 'يناير' && monthNames[12] === 'ديسمبر', monthNames.join(','));

  // future date blocked with error
  fresh(window);
  click(document, '[data-tab="sav"]');
  chooseHawl(window, document, 'sv', false);
  setInput(window, document, '#sv_amount', '200000');
  pickDate(window, document, 'sv_ownedDate', 20, 12, 2026); // today is 2026-12-03
  await tick();
  check('B6 future date shows Arabic error', /في المستقبل/.test(text(document, '#sv_formErr') || ''), text(document, '#sv_formErr'));
  check('B6 future date NOT committed to form state', ev(window, 'S.fsv.ownedDate') === '');
  click(document, '#sv_add');
  await tick();
  check('B6 Add blocked: no asset saved', JSON.parse(ev(window, 'JSON.stringify(S.assets)')).length === 0);

  // partial date blocked at Add
  fresh(window);
  click(document, '[data-tab="sav"]');
  chooseHawl(window, document, 'sv', false);
  setInput(window, document, '#sv_amount', '200000');
  setSelect(window, document, '#sv_ownedDate_m', 6);
  check('B7 partial selection: no error yet, no commit', ev(window, 'S.fsv.ownedDate') === '' && (text(document, '#sv_formErr') || '') === '');
  click(document, '#sv_add');
  await tick();
  check('B7 Add with partial date blocked with error', /أكمل التاريخ/.test(text(document, '#sv_formErr') || ''), text(document, '#sv_formErr'));
  check('B7 no asset saved', JSON.parse(ev(window, 'JSON.stringify(S.assets)')).length === 0);

  // empty date is BLOCKED on a new add now (لا + empty dropdowns): P-02
  // makes the date mandatory on a new add, so a dateless item can only
  // come from legacy data / an import / an edit.
  fresh(window);
  click(document, '[data-tab="sav"]');
  chooseHawl(window, document, 'sv', false);
  setInput(window, document, '#sv_amount', '200000');
  click(document, '#sv_add');
  await tick();
  a = JSON.parse(ev(window, 'JSON.stringify(S.assets)'));
  check('B8 لا + empty dropdowns: add blocked, no asset saved', a.length === 0 && /حدد تاريخ الامتلاك/.test(text(document, '#sv_formErr') || ''), text(document, '#sv_formErr'));
  // a dateless item (legacy / imported) still counts as nodate in calc
  ev(window, `S.assets=[{id:'n1',kind:'cash',name:'x',amount:200000,ccy:'EGP',ownedDate:''}]; render();`);
  c = calc(window);
  check('B8 dateless item with no global hawl -> nodate, hawlState none', c.hawlState === 'none' && c.nodate === 5000 && c.due === 0, JSON.stringify(c));

  // prefill on edit (savings, past date -> لا + prefilled)
  fresh(window);
  ev(window, `S.assets=[{id:'e1',kind:'cash',name:'x',amount:200000,ccy:'EGP',ownedDate:'2025-06-15'}]; render();`);
  click(document, '[data-tab="sav"]');
  click(document, '[data-editask="ast:e1"]');
  await tick();
  check('B9 edit prefills day=15', document.querySelector('#sv_ownedDate_d').value === '15');
  check('B9 edit prefills month=6', document.querySelector('#sv_ownedDate_m').value === '6');
  check('B9 edit prefills year=2025', document.querySelector('#sv_ownedDate_y').value === '2025');
  check('B9 edit keeps amount', document.querySelector('#sv_amount').value === '200000');
  pickDate(window, document, 'sv_ownedDate', 2, 1, 2024);
  click(document, '#sv_add');
  await tick();
  a = JSON.parse(ev(window, 'JSON.stringify(S.assets)'));
  check('B9 edit saves new date 2024-01-02', a.length === 1 && a[0].ownedDate === '2024-01-02', JSON.stringify(a));

  // prefill on edit (properties)
  fresh(window);
  ev(window, `S.assets=[{id:'p1',kind:'trade',name:'بضاعة',amount:300000,ccy:'EGP',ownedDate:'2024-03-10'}]; render();`);
  click(document, '[data-tab="prop"]');
  click(document, '[data-editask="ast:p1"]');
  await tick();
  check('B10 property edit prefills 10/3/2024',
    document.querySelector('#pr_ownedDate_d').value === '10' && document.querySelector('#pr_ownedDate_m').value === '3' && document.querySelector('#pr_ownedDate_y').value === '2024');

  // properties add via dropdowns (لا first)
  fresh(window);
  click(document, '[data-tab="prop"]');
  chooseHawl(window, document, 'pr', false);
  setInput(window, document, '#pr_amount', '300000');
  pickDate(window, document, 'pr_ownedDate', 10, 3, 2024);
  click(document, '#pr_add');
  await tick();
  a = JSON.parse(ev(window, 'JSON.stringify(S.assets)'));
  check('B11 property saved with ownedDate 2024-03-10', a.length === 1 && a[0].ownedDate === '2024-03-10', JSON.stringify(a));

  // ============ C. SETTINGS HAWL DROPDOWNS ============
  console.log('\n-- C. settings hawl dropdowns --');
  fresh(window);
  ev(window, `S.assets=[{id:'a1',kind:'cash',name:'x',amount:200000,ccy:'EGP',ownedDate:''}]; render();`);
  click(document, '[data-tab="set"]');
  check('C1 settings has hawl dropdowns', !!document.querySelector('#st_hawlStart_d') && !!document.querySelector('#st_hawlStart_m') && !!document.querySelector('#st_hawlStart_y'));
  check('C1 no native date input for hawl', !document.querySelector('input[type="date"]#st_hawlStart'));
  pickDate(window, document, 'st_hawlStart', 1, 6, 2025);
  await tick();
  check('C2 hawlStart committed 2025-06-01', ev(window, 'S.st.hawlStart') === '2025-06-01');
  c = calc(window);
  check('C2 dateless item falls back to global hawl -> due', c.due === 5000 && c.hawlState === 'due', JSON.stringify(c));
  check('C2 headline updated live to due', /الزكاة المستحقة: 5,000/.test(text(document, '#headLine') || ''), text(document, '#headLine'));
  click(document, '[data-tab="sum"]');
  click(document, '[data-tab="set"]');
  await tick();
  check('C3 settings reload prefills 1/6/2025',
    document.querySelector('#st_hawlStart_d').value === '1' && document.querySelector('#st_hawlStart_m').value === '6' && document.querySelector('#st_hawlStart_y').value === '2025');
  // clear hawl via empty options
  setSelect(window, document, '#st_hawlStart_d', '');
  setSelect(window, document, '#st_hawlStart_m', '');
  setSelect(window, document, '#st_hawlStart_y', '');
  await tick();
  check('C4 clearing all three clears hawlStart', ev(window, 'S.st.hawlStart') === '');
  c = calc(window);
  check('C4 after clear: dateless item -> nodate/none', c.hawlState === 'none' && c.due === 0);
  // future hawl blocked from an empty state (intermediate picks are partial -> no commit)
  pickDate(window, document, 'st_hawlStart', 20, 12, 2026);
  await tick();
  check('C5 future hawl shows error, saved value stays empty', /في المستقبل/.test(document.querySelector('#hawlInfo').textContent || '') && ev(window, 'S.st.hawlStart') === '');

  // ============ D. PAYMENT DATE DROPDOWNS ============
  console.log('\n-- D. payment date dropdowns --');
  fresh(window);
  ev(window, `S.assets=[{id:'a1',kind:'cash',name:'x',amount:200000,ccy:'EGP',ownedDate:'2025-06-15'}]; render();`);
  click(document, '[data-tab="pay"]');
  // default date is TODAY — computed from the page's own today(), never hardcoded
  const t = ev(window, 'today()').split('-');
  check('D1 payment has dropdowns, defaults to today',
    !!document.querySelector('#fp_date_d') && document.querySelector('#fp_date_d').value === String(+t[2])
    && document.querySelector('#fp_date_m').value === String(+t[1]) && document.querySelector('#fp_date_y').value === t[0]);
  check('D1 no native date input for payment', !document.querySelector('input[type="date"]#fp_date'));
  setInput(window, document, '#fp_amount', '2000');
  setInput(window, document, '#fp_to', 'فقير');
  pickDate(window, document, 'fp_date', 5, 11, 2026);
  click(document, '#addPay');
  await tick();
  let pays = JSON.parse(ev(window, 'JSON.stringify(S.pays)'));
  check('D2 payment stored with date 2026-11-05', pays.length === 1 && pays[0].date === '2026-11-05' && pays[0].amount === 2000, JSON.stringify(pays));
  c = calc(window);
  check('D2 paid 2000 reduces remaining due first: left=3000', c.paid === 2000 && c.left === 3000 && c.due === 5000, JSON.stringify(c));
  setInput(window, document, '#fp_amount', '500');
  pickDate(window, document, 'fp_date', 20, 12, 2026);
  await tick();
  check('D3 future payment date shows error', /في المستقبل/.test(text(document, '#fp_dateErr') || ''), text(document, '#fp_dateErr'));
  click(document, '#addPay');
  await tick();
  pays = JSON.parse(ev(window, 'JSON.stringify(S.pays)'));
  check('D3 future payment blocked', pays.length === 1);
  setSelect(window, document, '#fp_date_d', '');
  setSelect(window, document, '#fp_date_m', '');
  setSelect(window, document, '#fp_date_y', '');
  setSelect(window, document, '#fp_date_m', 11);
  click(document, '#addPay');
  await tick();
  check('D4 partial payment date blocked with error', /أكمل التاريخ/.test(text(document, '#fp_dateErr') || ''), text(document, '#fp_dateErr'));
  pays = JSON.parse(ev(window, 'JSON.stringify(S.pays)'));
  check('D4 no payment saved', pays.length === 1);

  // ============ E. REGRESSION: calc() identical to before ============
  console.log('\n-- E. regression: old scenarios, identical numbers --');
  fresh(window);
  ev(window, `S.assets=[{id:'a1',kind:'cash',name:'x',amount:200000,ccy:'EGP',ownedDate:''}]; S.st.hawlStart='2025-06-01'; render();`);
  c = calc(window);
  check('E1 global due: due=5000, projected=5000, state=due', c.due === 5000 && c.dueProjected === 5000 && c.hawlState === 'due', JSON.stringify(c));
  check('E1 headline identical to old text', text(document, '#headLine') === 'الزكاة المستحقة: 5,000 جنيه', text(document, '#headLine'));
  fresh(window);
  ev(window, `S.assets=[{id:'a1',kind:'cash',name:'x',amount:200000,ccy:'EGP',ownedDate:''}]; S.st.hawlStart='2026-11-01'; render();`);
  c = calc(window);
  check('E2 global pending: due=0, projected=5000, state=pending', c.due === 0 && c.dueProjected === 5000 && c.hawlState === 'pending', JSON.stringify(c));
  check('E2 nextDueDate = global due date', c.nextDueDate === ev(window, `hawlDueDate('2026-11-01')`));
  fresh(window);
  ev(window, `S.assets=[{id:'a1',kind:'cash',name:'x',amount:200000,ccy:'EGP',ownedDate:''}]; render();`);
  c = calc(window);
  check('E3 neither set: due=0, projected=5000, state=none', c.due === 0 && c.dueProjected === 5000 && c.hawlState === 'none', JSON.stringify(c));
  fresh(window);
  ev(window, `S.assets=[{id:'a1',kind:'cash',name:'x',amount:200000,ccy:'EGP',ownedDate:''}]; S.st.hawlStart='2025-06-01'; S.pays=[{id:'p1',date:'2026-01-05',to:'x',amount:2000,ccy:'EGP'}]; render();`);
  c = calc(window);
  check('E4 payment: paid=2000 left=3000 over=0', c.paid === 2000 && c.left === 3000 && c.over === 0, JSON.stringify(c));
  ev(window, `S.pays=[{id:'p1',date:'2026-01-05',to:'x',amount:6000,ccy:'EGP'}]; render();`);
  c = calc(window);
  check('E4 overpay: left=0 over=1000', c.left === 0 && c.over === 1000, JSON.stringify(c));
  fresh(window);
  ev(window, `S.assets=[{id:'a1',kind:'cash',name:'x',amount:123456,ccy:'EGP',ownedDate:'2025-06-15'}]; render();`);
  c = calc(window);
  check('E5 2.5% of 123456 = 3086.4 exact', c.due === 3086.4, JSON.stringify(c));
  fresh(window);
  ev(window, `S.assets=[{id:'a1',kind:'cash',name:'x',amount:50000,ccy:'EGP',ownedDate:'2025-06-15'}]; render();`);
  c = calc(window);
  check('E6 below nisab: reached=false, due=0', c.reached === false && c.due === 0 && c.dueProjected === 0, JSON.stringify(c));
  fresh(window);
  ev(window, `S.assets=[{id:'a1',kind:'cash',name:'x',amount:200000,ccy:'EGP',ownedDate:''},{id:'d1',kind:'debt',name:'دين',amount:50000,ccy:'EGP',ownedDate:''}]; S.st.hawlStart='2025-06-01'; render();`);
  c = calc(window);
  check('E7 debts all-due: net=150000 due=3750', c.net === 150000 && c.due === 3750, JSON.stringify(c));
  fresh(window);
  ev(window, `S.assets=[{id:'a1',kind:'cash',name:'قديم',amount:200000,ccy:'EGP',ownedDate:'2025-06-15'},{id:'a2',kind:'cash',name:'جديد',amount:200000,ccy:'EGP',ownedDate:'2026-11-01'},{id:'d1',kind:'debt',name:'دين',amount:50000,ccy:'EGP',ownedDate:''}]; render();`);
  c = calc(window);
  check('E8 mixed+debt: net=350000 due=3750 pending=5000 total=8750', c.net === 350000 && c.due === 3750 && c.pending === 5000 && c.due + c.pending === 8750, JSON.stringify(c));
  fresh(window);
  ev(window, `S.assets=[{id:'a1',kind:'cash',name:'x',amount:200000,ccy:'EGP',ownedDate:'2025-06-15'}]; S.st.hawlStart='2026-11-01'; render();`);
  c = calc(window);
  check('E9 item date wins over pending global: due=5000', c.due === 5000 && c.hawlState === 'due', JSON.stringify(c));
  fresh(window);
  ev(window, `S.assets=[{id:'a1',kind:'cash',name:'x',amount:200000,ccy:'EGP',ownedDate:'2026-11-01'}]; S.st.hawlStart='2025-06-01'; render();`);
  c = calc(window);
  check('E10 item pending wins over due global: due=0 pending=5000', c.due === 0 && c.pending === 5000 && c.hawlState === 'pending', JSON.stringify(c));
  fresh(window);
  ev(window, `S.assets=[{id:'a1',kind:'home',name:'بيت',amount:500000,ccy:'EGP',ownedDate:'2020-01-01'}]; render();`);
  c = calc(window);
  check('E11 exempt home: zakatable=0 reached=false', c.zakatable === 0 && c.reached === false, JSON.stringify(c));

  // ============ F. original repro scenario, new code ============
  console.log('\n-- F. original repro scenario, new code --');
  fresh(window);
  click(document, '[data-tab="sav"]');
  chooseHawl(window, document, 'sv', false);
  setInput(window, document, '#sv_amount', '200000');
  pickDate(window, document, 'sv_ownedDate', 15, 6, 2025);
  click(document, '#sv_add');
  await tick();
  c = calc(window);
  check('F user scenario now DUE', c.due === 5000 && c.hawlState === 'due', JSON.stringify(c));

  // ============ G. HAWL-START QUESTION (نعم/لا) + INSTRUCTIONS ============
  console.log('\n-- G. hawl-start question --');
  fresh(window);
  click(document, '[data-tab="sav"]');
  const g0 = hawlChecked(document, 'sv');
  check('G1 no hawl pre-selection on add (P-02)', g0.yes === false && g0.no === false, JSON.stringify(g0));
  check('G1 dropdowns hidden before answering', !document.querySelector('#sv_ownedDate_d'));
  check('G1 question text present', /هل بداية الحول تاريخ الإضافة؟/.test(document.body.textContent || ''));
  check('G1 instruction callout present on Savings page', /لو مدخراتك عندك من زمان وسبق وزكّيت عليها/.test(document.body.textContent || '') && /اختر «نعم»/.test(document.body.textContent || ''));
  setInput(window, document, '#sv_amount', '200000');
  click(document, '#sv_add');
  await tick();
  a = JSON.parse(ev(window, 'JSON.stringify(S.assets)'));
  check('G1 add blocked until the hawl question is answered', a.length === 0 && /بداية الحول/.test(text(document, '#sv_formErr') || ''), text(document, '#sv_formErr'));
  chooseHawl(window, document, 'sv', true);
  click(document, '#sv_add');
  await tick();
  a = JSON.parse(ev(window, 'JSON.stringify(S.assets)'));
  check('G1 نعم stores today as ownedDate', a.length === 1 && a[0].ownedDate === TODAY, JSON.stringify(a));
  c = calc(window);
  check('G1 نعم: hawl starts today -> pending (due in ~1 Hijri year), not due', c.due === 0 && c.pending === 5000 && c.hawlState === 'pending', JSON.stringify(c));
  check('G1 list shows today date + its due date', document.body.textContent.includes('ميعاد حوله'));
  check('G1 form resets to no pre-selection after add', hawlChecked(document, 'sv').yes === false && hawlChecked(document, 'sv').no === false);

  // لا -> dropdowns shown, picked date stored
  fresh(window);
  click(document, '[data-tab="sav"]');
  chooseHawl(window, document, 'sv', false);
  check('G2 لا shows dropdowns', !!document.querySelector('#sv_ownedDate_d') && !!document.querySelector('#sv_ownedDate_m') && !!document.querySelector('#sv_ownedDate_y'));
  setInput(window, document, '#sv_amount', '200000');
  pickDate(window, document, 'sv_ownedDate', 15, 6, 2025);
  click(document, '#sv_add');
  await tick();
  a = JSON.parse(ev(window, 'JSON.stringify(S.assets)'));
  check('G2 لا + picked date stored', a.length === 1 && a[0].ownedDate === '2025-06-15', JSON.stringify(a));
  check('G2 لا + 2025 date -> due', calc(window).due === 5000);

  // لا + empty dropdowns -> add blocked (P-02: the date is mandatory on a new add)
  fresh(window);
  click(document, '[data-tab="sav"]');
  chooseHawl(window, document, 'sv', false);
  setInput(window, document, '#sv_amount', '200000');
  click(document, '#sv_add');
  await tick();
  a = JSON.parse(ev(window, 'JSON.stringify(S.assets)'));
  check('G3 لا + empty dropdowns -> add blocked, no dateless item', a.length === 0 && /حدد تاريخ الامتلاك/.test(text(document, '#sv_formErr') || ''), text(document, '#sv_formErr'));

  // switching نعم -> لا shows empty dropdowns (dateless unless picked);
  // then pick an earlier date
  fresh(window);
  click(document, '[data-tab="sav"]');
  chooseHawl(window, document, 'sv', false);
  check('G4 switch to لا shows empty dropdowns',
    document.querySelector('#sv_ownedDate_d').value === '' && document.querySelector('#sv_ownedDate_m').value === '' && document.querySelector('#sv_ownedDate_y').value === '');
  pickDate(window, document, 'sv_ownedDate', 1, 1, 2024);
  setInput(window, document, '#sv_amount', '200000');
  click(document, '#sv_add');
  await tick();
  a = JSON.parse(ev(window, 'JSON.stringify(S.assets)'));
  check('G4 earlier date stored after switch', a.length === 1 && a[0].ownedDate === '2024-01-01', JSON.stringify(a));

  // edit prefill: stored == today -> نعم, dropdowns hidden
  fresh(window);
  ev(window, `S.assets=[{id:'e1',kind:'cash',name:'x',amount:200000,ccy:'EGP',ownedDate:today()}]; render();`);
  click(document, '[data-tab="sav"]');
  click(document, '[data-editask="ast:e1"]');
  await tick();
  check('G5 edit stored==today -> نعم checked, dropdowns hidden', hawlChecked(document, 'sv').yes === true && !document.querySelector('#sv_ownedDate_d'));
  click(document, '#sv_add');
  await tick();
  a = JSON.parse(ev(window, 'JSON.stringify(S.assets)'));
  check('G5 saving edit keeps today (no silent date change)', a.length === 1 && a[0].ownedDate === TODAY, JSON.stringify(a));

  // edit prefill: stored past -> لا + prefilled dropdowns
  fresh(window);
  ev(window, `S.assets=[{id:'e1',kind:'cash',name:'x',amount:200000,ccy:'EGP',ownedDate:'2025-06-15'}]; render();`);
  click(document, '[data-tab="sav"]');
  click(document, '[data-editask="ast:e1"]');
  await tick();
  check('G6 edit stored past -> لا checked + dropdowns prefilled 15/6/2025',
    hawlChecked(document, 'sv').no === true
    && document.querySelector('#sv_ownedDate_d').value === '15' && document.querySelector('#sv_ownedDate_m').value === '6' && document.querySelector('#sv_ownedDate_y').value === '2025');

  // edit prefill: no stored date -> لا + empty dropdowns (must not set a date silently)
  fresh(window);
  ev(window, `S.assets=[{id:'e1',kind:'cash',name:'x',amount:200000,ccy:'EGP',ownedDate:''}]; render();`);
  click(document, '[data-tab="sav"]');
  click(document, '[data-editask="ast:e1"]');
  await tick();
  check('G7 edit dateless -> لا checked + empty dropdowns',
    hawlChecked(document, 'sv').no === true
    && document.querySelector('#sv_ownedDate_d').value === '' && document.querySelector('#sv_ownedDate_m').value === '' && document.querySelector('#sv_ownedDate_y').value === '');
  click(document, '#sv_add');
  await tick();
  a = JSON.parse(ev(window, 'JSON.stringify(S.assets)'));
  check('G7 saving dateless edit stays dateless', a.length === 1 && a[0].ownedDate === '', JSON.stringify(a));

  // properties page: no hawl pre-selection + short instruction
  fresh(window);
  click(document, '[data-tab="prop"]');
  check('G8 properties: no hawl pre-selection (P-02)', hawlChecked(document, 'pr').yes === false && hawlChecked(document, 'pr').no === false);
  check('G8 properties: short instruction present', /لو الممتلكات عندك من زمان وسبق وزكّيت عليها/.test(document.body.textContent || ''));
  setInput(window, document, '#pr_amount', '300000');
  click(document, '#pr_add');
  await tick();
  a = JSON.parse(ev(window, 'JSON.stringify(S.assets)'));
  check('G8 properties add blocked until answered', a.length === 0);
  chooseHawl(window, document, 'pr', true);
  click(document, '#pr_add');
  await tick();
  a = JSON.parse(ev(window, 'JSON.stringify(S.assets)'));
  check('G8 properties نعم stores today', a.length === 1 && a[0].ownedDate === TODAY, JSON.stringify(a));
  // properties edit: stored today -> نعم
  fresh(window);
  ev(window, `S.assets=[{id:'p1',kind:'trade',name:'بضاعة',amount:300000,ccy:'EGP',ownedDate:today()}]; render();`);
  click(document, '[data-tab="prop"]');
  click(document, '[data-editask="ast:p1"]');
  await tick();
  check('G9 property edit stored==today -> نعم', hawlChecked(document, 'pr').yes === true && !document.querySelector('#pr_ownedDate_d'));

  process.exit(summary('zakaty dropdowns + per-item hawl + hawl question'));
})().catch(e => { console.error(e); process.exit(1); });
