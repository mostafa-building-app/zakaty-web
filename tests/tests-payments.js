// Test suite for the payments-effect fix + dropdown-preservation + wording leftovers.
// Drives the REAL rendered DOM and the page's own calc()/state.
const { bootApp, ev, $, click, setInput, setSelect, text, check, summary } = require('./harness');
const fs = require('fs');

const path = require('path');
const HTML = process.argv[2] || (fs.existsSync(path.join(__dirname, '..', 'index.html')) ? path.join(__dirname, '..', 'index.html') : '/home/hatch/workspace/zakaty-web/index.html');

function fresh(window) {
  ev(window, `S.st={base:'EGP',karat:'24',mode:'manual',goldPrice:'',grams:'85',manualNisab:'100000',hawlStart:''};
    S.assets=[]; S.pays=[]; S.incomes=[]; S.fsv={kind:'cash',name:'',amount:'',ccy:'EGP',grams:'',karat:'21',ownedDate:'',hawlToday:true};
    S.fpr={kind:'home',name:'',amount:'',ccy:'EGP',grams:'',karat:'21',ownedDate:'',hawlToday:true};
    S.fp={date:today(),to:'',amount:'',ccy:'EGP'}; S.formErr=''; S.fpDateErr=''; S.hawlErr='';
    S.editSav=null; S.editProp=null; S.editPay=null;
    S.tab='sum'; render();`);
}
function calc(window) { return JSON.parse(ev(window, 'JSON.stringify(calc())')); }
function pickDate(window, document, prefix, d, m, y) {
  if (y !== '') setSelect(window, document, `#${prefix}_y`, y);
  if (m !== '') setSelect(window, document, `#${prefix}_m`, m);
  if (d !== '') setSelect(window, document, `#${prefix}_d`, d);
}
function chooseHawl(window, document, prefix, yes) {
  document.querySelector(`input[name="${prefix}_hawlToday"][value="${yes ? 'yes' : 'no'}"]`).click();
}
function facts(document) {
  return [...document.querySelectorAll('.fact')].map(f => f.textContent.replace(/\s+/g, ' ').trim());
}
function pay(window, document, amount, d, m, y) {
  click(document, '[data-tab="pay"]');
  setInput(window, document, '#fp_amount', String(amount));
  setInput(window, document, '#fp_to', 'فقير');
  if (d !== null) pickDate(window, document, 'fp_date', d, m, y);
  click(document, '#addPay');
}
async function tick(ms = 30) { await new Promise(r => setTimeout(r, ms)); }

(async () => {
  const { window, document } = await bootApp(HTML);
  check('app boots', ev(window, 'S.view') === 'app');
  console.log('today =', ev(window, 'today()'));

  // ============ P1. USER'S SCENARIO: payment moves the headline ============
  console.log('\n-- P1. 600k dated 2025, pay 5000 of 15000 due --');
  fresh(window);
  click(document, '[data-tab="sav"]');
  chooseHawl(window, document, 'sv', false);
  setInput(window, document, '#sv_amount', '600000');
  pickDate(window, document, 'sv_ownedDate', 15, 6, 2025);
  click(document, '#sv_add');
  await tick();
  let c = calc(window);
  check('P1 setup: due=15000 paid=0 left=15000', c.due === 15000 && c.paid === 0 && c.left === 15000, JSON.stringify(c));
  click(document, '[data-tab="sum"]');
  check('P1 before payment: headline shows gross 15000', /الزكاة المستحقة: 15,000/.test(text(document, '#headLine') || ''), text(document, '#headLine'));

  pay(window, document, 5000, null);
  await tick();
  c = calc(window);
  check('P1 after 5000: due=15000 paid=5000 left=10000 over=0', c.due === 15000 && c.paid === 5000 && c.left === 10000 && c.over === 0, JSON.stringify(c));
  click(document, '[data-tab="sum"]');
  check('P1 headline now shows REMAINING 10000', /الزكاة المستحقة: 10,000/.test(text(document, '#headLine') || ''), text(document, '#headLine'));
  check('P1 summary hero shows remaining 10000', /الزكاة المستحقة10,000 جنيه/.test(text(document, '.hero') || ''), text(document, '.hero'));
  let f = facts(document);
  check('P1 summary shows المستحق 15000', f.some(x => x === 'المستحق15,000 جنيه'), JSON.stringify(f));
  check('P1 summary shows المدفوع 5000', f.some(x => x === 'المدفوع5,000 جنيه'), JSON.stringify(f));
  check('P1 summary shows المتبقي 10000', f.some(x => x === 'المتبقي10,000 جنيه'), JSON.stringify(f));
  check('P1 banner shows remaining 10000', /الزكاة المستحقة الآن 10,000 جنيه/.test(document.body.textContent || ''), (document.querySelector('.banner') || {}).textContent);

  // ============ P2. FULL PAYMENT + OVERPAYMENT ============
  console.log('\n-- P2. pay the rest, then overpay --');
  pay(window, document, 10000, null);
  await tick();
  c = calc(window);
  check('P2 full payment: left=0 over=0', c.left === 0 && c.over === 0 && c.paid === 15000, JSON.stringify(c));
  click(document, '[data-tab="sum"]');
  check('P2 headline says paid (0 + تم سدادها)', /الزكاة المستحقة: 0/.test(text(document, '#headLine') || '') && /تم سدادها/.test(text(document, '#headLine') || ''), text(document, '#headLine'));
  check('P2 hero label says تم سدادها, value 0', /تم سدادها/.test(text(document, '.hero') || '') && /0 جنيه/.test(text(document, '.hero') || ''), text(document, '.hero'));
  check('P2 banner says fully paid', /تم سداد الزكاة المستحقة كاملة/.test(document.body.textContent || ''));
  pay(window, document, 2000, null);
  await tick();
  c = calc(window);
  check('P2 overpay: left=0 over=2000, never negative', c.left === 0 && c.over === 2000 && c.paid === 17000, JSON.stringify(c));
  click(document, '[data-tab="sum"]');
  f = facts(document);
  check('P2 overpayment noted as زيادة عن المستحق 2000', f.some(x => x === 'زيادة عن المستحق2,000 جنيه'), JSON.stringify(f));
  check('P2 headline still 0 after overpay', /الزكاة المستحقة: 0/.test(text(document, '#headLine') || ''), text(document, '#headLine'));

  // ============ P3. PAYMENT WITH ONLY PENDING ZAKAT (NO DUE) ============
  console.log('\n-- P3. payment while only pending (item dated today) --');
  fresh(window);
  click(document, '[data-tab="sav"]');
  setInput(window, document, '#sv_amount', '600000');
  click(document, '#sv_add'); // hawlToday=yes -> today, pending
  await tick();
  c = calc(window);
  check('P3 setup: due=0 projected=15000 pending', c.due === 0 && c.dueProjected === 15000 && c.hawlState === 'pending', JSON.stringify(c));
  pay(window, document, 5000, null);
  await tick();
  c = calc(window);
  check('P3 payment recorded as advance: due stays 0, paid=5000', c.due === 0 && c.paid === 5000, JSON.stringify(c));
  check('P3 pending NOT reduced by payment', c.pending === 15000 && c.dueProjected === 15000, JSON.stringify(c));
  click(document, '[data-tab="pay"]');
  check('P3 pays view labels it مدفوع مقدماً', /مدفوع مقدماً/.test(document.body.textContent || ''));
  click(document, '[data-tab="sum"]');
  check('P3 headline still shows expected, not due', /الزكاة المتوقعة: 15,000/.test(text(document, '#headLine') || ''), text(document, '#headLine'));

  // ============ P4. CYCLE-START FIX: payment before global hawlStart ============
  console.log('\n-- P4. payment dated before global hawlStart but after item hawl start --');
  fresh(window);
  ev(window, `S.assets=[{id:'a1',kind:'cash',name:'x',amount:600000,ccy:'EGP',ownedDate:'2025-06-15'}]; S.st.hawlStart='2026-01-01'; render();`);
  c = calc(window);
  check('P4 setup: due=15000 cycleStart=2025-06-15', c.due === 15000 && c.cycleStart === '2025-06-15', JSON.stringify(c));
  pay(window, document, 5000, 15, 12, 2025);
  await tick();
  c = calc(window);
  check('P4 payment 2025-12-15 COUNTS now: paid=5000 left=10000', c.paid === 5000 && c.left === 10000, JSON.stringify(c));
  click(document, '[data-tab="sum"]');
  check('P4 headline shows remaining 10000', /الزكاة المستحقة: 10,000/.test(text(document, '#headLine') || ''), text(document, '#headLine'));
  // and a payment BEFORE the item's hawl start still does not count
  pay(window, document, 3000, 1, 1, 2025);
  await tick();
  c = calc(window);
  check('P4 payment 2025-01-01 (before hawl start) does NOT count', c.paid === 5000 && c.left === 10000, JSON.stringify(c));

  // ============ P5. REGRESSION: old payment scenarios identical ============
  console.log('\n-- P5. regression: old payment scenarios --');
  fresh(window);
  ev(window, `S.assets=[{id:'a1',kind:'cash',name:'x',amount:200000,ccy:'EGP',ownedDate:''}]; S.st.hawlStart='2025-06-01'; S.pays=[{id:'p1',date:'2026-01-05',to:'x',amount:2000,ccy:'EGP'}]; render();`);
  c = calc(window);
  check('P5 global-hawl payment: paid=2000 left=3000 over=0 cycleStart=2025-06-01', c.paid === 2000 && c.left === 3000 && c.over === 0 && c.cycleStart === '2025-06-01', JSON.stringify(c));
  ev(window, `S.pays=[{id:'p1',date:'2026-01-05',to:'x',amount:6000,ccy:'EGP'}]; render();`);
  c = calc(window);
  check('P5 overpay: left=0 over=1000', c.left === 0 && c.over === 1000, JSON.stringify(c));
  fresh(window);
  ev(window, `S.assets=[{id:'a1',kind:'cash',name:'x',amount:200000,ccy:'EGP',ownedDate:'2025-06-15'}]; render();`);
  c = calc(window);
  check('P5 no-payment headline identical to old text', text(document, '#headLine') === 'الزكاة المستحقة: 5,000 جنيه', text(document, '#headLine'));
  fresh(window);
  ev(window, `S.assets=[{id:'a1',kind:'cash',name:'x',amount:200000,ccy:'EGP',ownedDate:'2025-06-15'},{id:'a2',kind:'cash',name:'y',amount:100000,ccy:'EGP',ownedDate:''}]; S.st.hawlStart='2026-11-01'; S.pays=[{id:'p1',date:'2026-12-01',to:'x',amount:2000,ccy:'EGP'}]; render();`);
  c = calc(window);
  check('P5 mixed due+pending: due=5000 pending=2500 paid=2000 left=3000', c.due === 5000 && c.pending === 2500 && c.paid === 2000 && c.left === 3000, JSON.stringify(c));
  check('P5 mixed headline: remaining 3000 + pending 2500', /الزكاة المستحقة: 3,000 جنيه — والمتوقعة: 2,500 جنيه/.test(text(document, '#headLine') || ''), text(document, '#headLine'));
  check('P5 mixed: payment did not reduce pending', c.pending === 2500 && c.dueProjected === 7500, JSON.stringify(c));

  // ============ P6. LEFTOVER (a): failed Add keeps date dropdowns ============
  console.log('\n-- P6. failed Add preserves date dropdowns --');
  fresh(window);
  click(document, '[data-tab="sav"]');
  chooseHawl(window, document, 'sv', false);
  setInput(window, document, '#sv_amount', '1000');
  // a future date, computed from today so the test never goes stale
  let tmr = new Date(Date.now() + 86400000);
  if (tmr.getFullYear() !== new Date().getFullYear()) tmr = new Date(new Date().getFullYear(), 11, 31);
  const fd = tmr.getDate(), fm = tmr.getMonth() + 1, fy = tmr.getFullYear();
  pickDate(window, document, 'sv_ownedDate', fd, fm, fy); // future -> blocked
  click(document, '#sv_add');
  await tick();
  check('P6 future date blocked with error', /في المستقبل/.test(text(document, '#sv_formErr') || ''), text(document, '#sv_formErr'));
  check('P6 dropdowns KEPT after failed Add (' + fd + '/' + fm + '/' + fy + ')', document.querySelector('#sv_ownedDate_d').value === String(fd) && document.querySelector('#sv_ownedDate_m').value === String(fm) && document.querySelector('#sv_ownedDate_y').value === String(fy),
    [document.querySelector('#sv_ownedDate_d').value, document.querySelector('#sv_ownedDate_m').value, document.querySelector('#sv_ownedDate_y').value].join('/'));
  check('P6 name/amount kept too', document.querySelector('#sv_amount').value === '1000');
  check('P6 nothing saved', JSON.parse(ev(window, 'JSON.stringify(S.assets)')).length === 0);
  // fix the date in place (same dropdowns, no re-pick from scratch) and save
  setSelect(window, document, '#sv_ownedDate_y', 2025);
  click(document, '#sv_add');
  await tick();
  let a = JSON.parse(ev(window, 'JSON.stringify(S.assets)'));
  const fixedDate = '2025-' + String(fm).padStart(2, '0') + '-' + String(fd).padStart(2, '0');
  check('P6 after fixing year to 2025, item saves with ' + fixedDate, a.length === 1 && a[0].ownedDate === fixedDate, JSON.stringify(a));
  // partial selection also preserved
  fresh(window);
  click(document, '[data-tab="sav"]');
  chooseHawl(window, document, 'sv', false);
  setInput(window, document, '#sv_amount', '1000');
  setSelect(window, document, '#sv_ownedDate_m', 6);
  click(document, '#sv_add');
  await tick();
  check('P6 partial date blocked', /أكمل التاريخ/.test(text(document, '#sv_formErr') || ''), text(document, '#sv_formErr'));
  check('P6 partial pick KEPT (month 6)', document.querySelector('#sv_ownedDate_m').value === '6' && document.querySelector('#sv_ownedDate_d').value === '' && document.querySelector('#sv_ownedDate_y').value === '',
    [document.querySelector('#sv_ownedDate_d').value, document.querySelector('#sv_ownedDate_m').value, document.querySelector('#sv_ownedDate_y').value].join('/'));
  // successful Add resets the form (no stale pick): complete the date, save,
  // then switch back to لا and check the dropdowns are empty
  setSelect(window, document, '#sv_ownedDate_y', 2025);
  setSelect(window, document, '#sv_ownedDate_d', 15);
  click(document, '#sv_add');
  await tick();
  chooseHawl(window, document, 'sv', false);
  check('P6 after success, dropdowns reset to —', document.querySelector('#sv_ownedDate_d') && document.querySelector('#sv_ownedDate_d').value === '' && document.querySelector('#sv_ownedDate_m').value === '' && document.querySelector('#sv_ownedDate_y').value === '');

  // ============ P7. LEFTOVER (b): wording — income history REMOVED (4 Dec 2026) ============
  console.log('\n-- P7. leftover الدخل wording --');
  fresh(window);
  click(document, '[data-tab="set"]');
  check('P7 export button says المدخرات والممتلكات والدفعات', (document.querySelector('#exportCsv') || {}).textContent === 'تصدير CSV (المدخرات والممتلكات والدفعات)', (document.querySelector('#exportCsv') || {}).textContent);
  click(document, '[data-tab="sum"]');
  check('P7 summary fact إجمالي الدخل السابق المسجل is GONE', !facts(document).some(x => x.startsWith('إجمالي الدخل السابق المسجل')), JSON.stringify(facts(document)));
  check('P7 no leftover "إجمالي الدخل المسجل (بسعر اليوم)"', !(document.body.textContent || '').includes('إجمالي الدخل المسجل (بسعر اليوم)'));
  check('P7 no leftover "(الدخل والمدخرات والدفعات)"', !(document.body.textContent || '').includes('(الدخل والمدخرات والدفعات)'));
  click(document, '[data-tab="sav"]');
  check('P7 income history section is GONE from savings page', !/سجل الدخل السابق/.test(document.body.textContent || ''));
  check('P7 savings page still renders (form + list)', !!document.querySelector('#sv_add') && /المدخرات/.test(document.body.textContent || ''));

  // ============ P8. REGRESSION: per-item hawl / math / question ============
  console.log('\n-- P8. regression: hawl, math, question --');
  fresh(window);
  ev(window, `S.assets=[{id:'a1',kind:'cash',name:'x',amount:123456,ccy:'EGP',ownedDate:'2025-06-15'}]; render();`);
  c = calc(window);
  check('P8 2.5% of 123456 = 3086.4 exact', c.due === 3086.4, JSON.stringify(c));
  fresh(window);
  ev(window, `S.assets=[{id:'a1',kind:'cash',name:'x',amount:50000,ccy:'EGP',ownedDate:'2025-06-15'}]; render();`);
  c = calc(window);
  check('P8 below nisab: reached=false due=0', c.reached === false && c.due === 0 && c.dueProjected === 0, JSON.stringify(c));
  fresh(window);
  ev(window, `S.assets=[{id:'a1',kind:'cash',name:'x',amount:200000,ccy:'EGP',ownedDate:''},{id:'d1',kind:'debt',name:'دين',amount:50000,ccy:'EGP',ownedDate:''}]; S.st.hawlStart='2025-06-01'; render();`);
  c = calc(window);
  check('P8 debts: net 150000 due 3750', c.net === 150000 && c.due === 3750, JSON.stringify(c));
  fresh(window);
  click(document, '[data-tab="sav"]');
  setInput(window, document, '#sv_amount', '100000');
  click(document, '#sv_add');
  await tick();
  a = JSON.parse(ev(window, 'JSON.stringify(S.assets)'));
  check('P8 نعم default: item dated today', a.length === 1 && a[0].ownedDate === ev(window, 'today()'), JSON.stringify(a));
  c = calc(window);
  check('P8 item dated today is pending, not due', c.due === 0 && c.pending === 2500, JSON.stringify(c));

  const fails = summary('payments fix');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error('HARNESS ERROR', e); process.exit(2); });
