// jsdom test suite for accumulated zakat (الزكاة المتراكمة), 7 Dec 2026.
// Mohamed's 8 decisions (د1–د8): NO deduction (precautionary — 43.75g on
// the 400g 21k / 5-hawl example, not 41.62g); valuation by EACH YEAR'S
// prices (manual entry per year — no free keyless historical-price API);
// scope ALL assets (gold, cash, trade, invest); Gregorian years; a
// below-nisab year is SKIPPED with dates kept as-is (declared
// simplification); save as a RECORD with repayment-installment tracking;
// scope NOTE only (saved/invested wealth, not wear jewelry); total shown
// as a DEBT with a prompt to pay promptly. The wizard is a STANDALONE
// calculator: its result never enters calc(), the summary due, or the
// current hawl. Drives the REAL rendered DOM and the page's own functions.
const fs = require('fs');
const { bootApp, ev, $, click, setInput, setSelect, text, check, summary } = require('./harness');

const path = require('path');
const HTML = process.argv[2] || (fs.existsSync(path.join(__dirname, '..', 'index.html')) ? path.join(__dirname, '..', 'index.html') : '/home/hatch/workspace/zakaty-web/index.html');

function fresh(window) {
  ev(window, `S.st={base:'EGP',karat:'24',mode:'manual',nisabBasis:'gold',goldPrice:'',grams:'85',manualNisab:'1000',hawlStart:'2025-06-15'};
    S.assets=[]; S.pays=[]; S.incomes=[]; S.accRecords=[];
    S.facc=defaultFacc(); S.accErr=''; S.accPayDates={}; S.accPayErr={};
    S.fsv={kind:'cash',name:'',amount:'',ccy:'EGP',grams:'',karat:'21',ownedDate:'',hawlToday:true,goldPurpose:'save',collectible:'sure',investPurpose:'trade',holdMethod:null,zakatRatio:'',shareCount:'',zakatPerShare:'',homePurpose:'personal',totalBalance:'',digital:false,cryptoConfirm:false};
    S.fpr={kind:'home',name:'',amount:'',ccy:'EGP',grams:'',karat:'21',ownedDate:'',hawlToday:true,goldPurpose:'save',collectible:'sure',investPurpose:'trade',holdMethod:null,zakatRatio:'',shareCount:'',zakatPerShare:'',homePurpose:'personal',totalBalance:'',digital:false,cryptoConfirm:false};
    S.fp={date:today(),to:'',amount:'',ccy:'EGP'}; S.formErr=''; S.fpDateErr=''; S.hawlErr='';
    S.editSav=null; S.editProp=null; S.editPay=null; S.sellId=null; S.sellForm={addCash:true,amount:'',date:today(),datePick:null}; S.sellErr=''; S.sellMsg=''; S.tab='sum'; S.detailKind=null; render();`);
}
function acc(window, input, asOf) { return JSON.parse(ev(window, 'JSON.stringify(accCompute(' + JSON.stringify(input) + ',"' + asOf + '"))')); }
function ends(window, y, m, asOf) { return JSON.parse(ev(window, 'JSON.stringify(accYearEnds(' + y + ',' + m + ',"' + asOf + '"))')); }
function approx(a, b) { return Math.abs(a - b) < 0.01; }
async function tick(ms = 30) { await new Promise(r => setTimeout(r, ms)); }
// Input builder: stable gold of `grams` karat `karat` from start, with the
// same `price` for every completed year (override per-year via `years`).
function stableInput(y, m, grams, karat, price, years) {
  return { startYear: y, startMonth: m, karat, weightMode: 'stable', stableGrams: grams, cash: 0, trade: 0, invest: 0, years: years || {} };
}
function pricedEnds(window, y, m, asOf, price) {
  const map = {};
  ends(window, y, m, asOf).forEach(e => { map[e] = { price }; });
  return map;
}

(async () => {
  const { dom, window, document } = await bootApp(HTML);
  check('app boots', ev(window, 'S.view') === 'app');
  const THISY = new Date().getFullYear();

  // ============ A1. Worked example, no deduction: 400g 21k, 5 years → 43.75g ============
  console.log('\n-- A1. 400g 21k, 5 hawls, no deduction → 43.75g --');
  fresh(window);
  let r = acc(window, stableInput(2020, 1, 400, 21, 100, pricedEnds(window, 2020, 1, '2025-01-01', 100)), '2025-01-01');
  check('A1a 5 years computed', r.years.length === 5, JSON.stringify(r.years.map(y => y.endDate)));
  check('A1b each year 8.75g pure', r.years.every(y => approx(y.zakatGrams, 8.75)), JSON.stringify(r.years.map(y => y.zakatGrams)));
  check('A1c total 43.75g pure (NOT 41.62g deduction)', approx(r.totalGrams, 43.75) && !approx(r.totalGrams, 41.62), 'totalGrams=' + r.totalGrams);
  check('A1d money total 4,375 (350g × 100 × 2.5% × 5)', approx(r.total, 4375), 'total=' + r.total);
  check('A1e ok, no blocked years', r.ok && r.blocked.length === 0);

  // ============ A2. IslamWeb example: 400g pure → 10g/year → 50g ============
  console.log('\n-- A2. 400g pure (24k), 5 years → 10g/year, 50g --');
  fresh(window);
  r = acc(window, stableInput(2020, 1, 400, 24, 100, pricedEnds(window, 2020, 1, '2025-01-01', 100)), '2025-01-01');
  check('A2a each year 10g', r.years.every(y => approx(y.zakatGrams, 10)), JSON.stringify(r.years.map(y => y.zakatGrams)));
  check('A2b total 50g', approx(r.totalGrams, 50), 'totalGrams=' + r.totalGrams);

  // ============ A3. Per-year prices: money total differs per year ============
  console.log('\n-- A3. per-year prices: 100g 24k at 100/200/300 → 250+500+750 = 1,500 --');
  fresh(window);
  r = acc(window, { startYear: 2020, startMonth: 1, karat: 24, weightMode: 'stable', stableGrams: 100, cash: 0, trade: 0, invest: 0, years: { '2021-01-01': { price: 100 }, '2022-01-01': { price: 200 }, '2023-01-01': { price: 300 } } }, '2023-01-01');
  check('A3a per-year money zakat 250 / 500 / 750', approx(r.years[0].zakat, 250) && approx(r.years[1].zakat, 500) && approx(r.years[2].zakat, 750), JSON.stringify(r.years.map(y => y.zakat)));
  check('A3b money total 1,500', approx(r.total, 1500), 'total=' + r.total);
  check('A3c gold total 7.5g', approx(r.totalGrams, 7.5), 'totalGrams=' + r.totalGrams);

  // ============ A4. Below-nisab year skipped, dates kept ============
  console.log('\n-- A4. below-nisab year skipped, dates kept --');
  fresh(window);
  const y4 = pricedEnds(window, 2020, 1, '2025-01-01', 100);
  y4['2022-01-01'] = { grams: 90, price: 100 }; // 78.75g pure < 85g nisab
  r = acc(window, { startYear: 2020, startMonth: 1, karat: 21, weightMode: 'variable', stableGrams: 400, cash: 0, trade: 0, invest: 0, years: y4 }, '2025-01-01');
  check('A4a still 5 year rows (dates kept)', r.years.length === 5, JSON.stringify(r.years.map(y => y.endDate)));
  check('A4b 2022 below nisab, zakat 0', r.years[1].status === 'below' && r.years[1].zakat === 0, JSON.stringify(r.years[1]));
  check('A4c total 35g (4 zakatable years)', approx(r.totalGrams, 35), 'totalGrams=' + r.totalGrams);

  // ============ A5. Variable weights ============
  console.log('\n-- A5. variable weights 400/300/200g → 8.75/6.56/4.38g --');
  fresh(window);
  r = acc(window, { startYear: 2020, startMonth: 1, karat: 21, weightMode: 'variable', stableGrams: 400, cash: 0, trade: 0, invest: 0, years: { '2021-01-01': { grams: 400, price: 100 }, '2022-01-01': { grams: 300, price: 100 }, '2023-01-01': { grams: 200, price: 100 } } }, '2023-01-01');
  check('A5a per-year grams zakat 8.75 / 6.56 / 4.38', approx(r.years[0].zakatGrams, 8.75) && approx(r.years[1].zakatGrams, 6.56) && approx(r.years[2].zakatGrams, 4.38), JSON.stringify(r.years.map(y => y.zakatGrams)));
  check('A5b total 19.69g, money 1,968.75', approx(r.totalGrams, 19.69) && approx(r.total, 1968.75), 'totalGrams=' + r.totalGrams + ' total=' + r.total);

  // ============ A6. Paid year excluded ============
  console.log('\n-- A6. paid year excluded --');
  fresh(window);
  const y6 = pricedEnds(window, 2020, 1, '2025-01-01', 100);
  y6['2022-01-01'] = { price: 100, paid: true };
  r = acc(window, stableInput(2020, 1, 400, 21, 100, y6), '2025-01-01');
  check('A6a 2022 status paid', r.years[1].status === 'paid', JSON.stringify(r.years[1]));
  check('A6b total 35g (4 years)', approx(r.totalGrams, 35), 'totalGrams=' + r.totalGrams);

  // ============ A7. No completed years yet ============
  console.log('\n-- A7. no completed years --');
  fresh(window);
  r = acc(window, stableInput(2026, 11, 400, 21, 100, {}), '2026-12-07');
  check('A7a years [] and noYears true', r.years.length === 0 && r.noYears === true, JSON.stringify(r));
  check('A7b total 0', r.total === 0 && r.totalGrams === 0);

  // ============ A8–A11. Invalid inputs ============
  console.log('\n-- A8–A11. invalid inputs --');
  fresh(window);
  r = acc(window, stableInput(2020, 1, 0, 21, 100, {}), '2025-01-01');
  check('A8 grams 0 and no other assets → error', !r.ok && r.errors.some(e => /مالًا واحدًا/.test(e)), JSON.stringify(r.errors));
  r = acc(window, stableInput(2030, 1, 400, 21, 100, {}), '2026-12-07');
  check('A9 future start → error', !r.ok && r.errors.some(e => /المستقبل/.test(e)), JSON.stringify(r.errors));
  r = acc(window, stableInput(2020, 1, 400, 22, 100, pricedEnds(window, 2020, 1, '2025-01-01', 100)), '2025-01-01');
  check('A10 bad karat 22 → error', !r.ok && r.errors.some(e => /عيار/.test(e)), JSON.stringify(r.errors));
  const y11 = pricedEnds(window, 2020, 1, '2025-01-01', 100);
  delete y11['2024-01-01']; delete y11['2025-01-01'];
  r = acc(window, stableInput(2020, 1, 400, 21, 100, y11), '2025-01-01');
  check('A11a missing price blocks result', !r.ok && r.blocked.length === 2, JSON.stringify(r.blocked));
  check('A11b blocked years named in the error', /2024/.test(r.errors.join(' ')) && /2025/.test(r.errors.join(' ')), JSON.stringify(r.errors));

  // ============ A12. Karat conversions ============
  console.log('\n-- A12. karat conversions --');
  fresh(window);
  r = acc(window, stableInput(2020, 1, 400, 21, 100, pricedEnds(window, 2020, 1, '2021-01-01', 100)), '2021-01-01');
  check('A12a 400g 21k = 350g pure', approx(r.years[0].pureGrams, 350), 'pureGrams=' + r.years[0].pureGrams);
  r = acc(window, stableInput(2020, 1, 400, 18, 100, pricedEnds(window, 2020, 1, '2021-01-01', 100)), '2021-01-01');
  check('A12b 400g 18k = 300g pure', approx(r.years[0].pureGrams, 300), 'pureGrams=' + r.years[0].pureGrams);

  // ============ A13. Gregorian year counting ============
  console.log('\n-- A13. Gregorian year counting --');
  fresh(window);
  let e = ends(window, 2020, 1, '2026-12-07');
  check('A13a Jan 2020 → 6 ends Jan 2021..Jan 2026', e.length === 6 && e[0] === '2021-01-01' && e[5] === '2026-01-01', JSON.stringify(e));
  e = ends(window, 2020, 3, '2026-12-07');
  check('A13b Mar 2020 → 6 ends Mar 2021..Mar 2026', e.length === 6 && e[0] === '2021-03-01' && e[5] === '2026-03-01', JSON.stringify(e));
  e = ends(window, 2025, 12, '2026-12-07');
  check('A13c Dec 2025 → 1 end Dec 2026', e.length === 1 && e[0] === '2026-12-01', JSON.stringify(e));

  // ============ A14–A16. All-asset scope ============
  console.log('\n-- A14–A16. all-asset scope --');
  fresh(window);
  r = acc(window, { startYear: 2020, startMonth: 1, karat: 24, weightMode: 'stable', stableGrams: 0, cash: 100000, trade: 0, invest: 0, years: pricedEnds(window, 2020, 1, '2025-01-01', 100) }, '2025-01-01');
  check('A14 cash 100,000, nisab 8,500 → 2,500/year, 12,500 total', approx(r.total, 12500) && r.years.every(y => approx(y.zakat, 2500)), JSON.stringify(r.years.map(y => y.zakat)));
  r = acc(window, { startYear: 2020, startMonth: 1, karat: 24, weightMode: 'stable', stableGrams: 0, cash: 5000, trade: 0, invest: 0, years: pricedEnds(window, 2020, 1, '2025-01-01', 100) }, '2025-01-01');
  check('A15 cash 5,000 below nisab 8,500 → 0', r.ok && r.total === 0 && r.years.every(y => y.status === 'below'), JSON.stringify(r.years.map(y => y.status)));
  const y16 = pricedEnds(window, 2020, 1, '2025-01-01', 100);
  y16['2022-01-01'] = { grams: 0, cash: 0, trade: 0, invest: 0 };
  r = acc(window, { startYear: 2020, startMonth: 1, karat: 21, weightMode: 'variable', stableGrams: 400, cash: 0, trade: 0, invest: 0, years: y16 }, '2025-01-01');
  check('A16 empty year (all zero) needs no price, ok', r.ok && r.years[1].status === 'empty', JSON.stringify(r.years[1]));

  // ============ B. Records: validation, remaining, make ============
  console.log('\n-- B. records --');
  fresh(window);
  const rec = JSON.parse(ev(window, `JSON.stringify(accMakeRecord(accCompute(${JSON.stringify(stableInput(2020, 1, 400, 21, 100, pricedEnds(window, 2020, 1, '2025-01-01', 100)))},'2025-01-01'),${JSON.stringify(stableInput(2020, 1, 400, 21, 100, pricedEnds(window, 2020, 1, '2025-01-01', 100)))}))`));
  check('B1a makeRecord: total 4,375, grams 43.75, ccy EGP, 5 results, no payments', approx(rec.total, 4375) && approx(rec.totalGrams, 43.75) && rec.ccy === 'EGP' && rec.results.length === 5 && rec.payments.length === 0, JSON.stringify({ total: rec.total, totalGrams: rec.totalGrams, ccy: rec.ccy, results: rec.results.length }));
  check('B1b validateAccRecord ok', ev(window, 'validateAccRecord(' + JSON.stringify(rec) + ').ok') === true);
  const badRec = { ...rec, karat: 22 };
  check('B1c bad karat record rejected', ev(window, 'validateAccRecord(' + JSON.stringify(badRec) + ').ok') === false);
  const badPayRec = { ...rec, payments: [{ id: 'p1', date: '2026-12-01', amount: -5, ccy: 'EGP' }] };
  check('B1d bad payment in record rejected', ev(window, 'validateAccRecord(' + JSON.stringify(badPayRec) + ').ok') === false);
  const paidRec = { ...rec, payments: [{ id: 'p1', date: '2026-12-01', amount: 3000, ccy: 'EGP' }, { id: 'p2', date: '2026-12-02', amount: 1000, ccy: 'EGP' }] };
  check('B2a overpayment capped at 0 remaining', ev(window, 'accRecordRemaining(' + JSON.stringify({ ...rec, payments: [{ id: 'p1', date: '2026-12-01', amount: 5000, ccy: 'EGP' }] }) + ')') === 0);
  check('B2b paid 3,000 + 1,000 → remaining 375', approx(ev(window, 'accRecordRemaining(' + JSON.stringify(paidRec) + ')'), 375), 'remaining=' + ev(window, 'accRecordRemaining(' + JSON.stringify(paidRec) + ')'));
  const partRec = { ...rec, payments: [{ id: 'p1', date: '2026-12-01', amount: 1000, ccy: 'EGP' }] };
  check('B2c paid 1,000 → remaining 3,375', approx(ev(window, 'accRecordRemaining(' + JSON.stringify(partRec) + ')'), 3375), 'remaining=' + ev(window, 'accRecordRemaining(' + JSON.stringify(partRec) + ')'));

  // ============ C. Standalone separation + backup ============
  console.log('\n-- C. standalone separation + backup --');
  fresh(window);
  ev(window, `S.assets=[{id:'a1',kind:'cash',name:'نقد',amount:100000,ccy:'EGP',ownedDate:'2025-06-15'}]; render();`);
  const dueBefore = JSON.parse(ev(window, 'JSON.stringify(calc())')).due;
  check('C1a main due is 2,500 before accumulated work', dueBefore === 2500, 'due=' + dueBefore);
  ev(window, `S.accRecords=[${JSON.stringify(rec)}]; render();`);
  const cAfter = JSON.parse(ev(window, 'JSON.stringify(calc())'));
  check('C1b calc() due/left unchanged by accumulated record', cAfter.due === 2500 && cAfter.left === 2500, JSON.stringify({ due: cAfter.due, left: cAfter.left }));
  const badRec2 = { ...rec, id: 'bad2', karat: 22 };
  const rep = JSON.parse(ev(window, `JSON.stringify(validateBackup({settings:{},incomes:[],assets:[],pays:[],accRecords:[${JSON.stringify(rec)},${JSON.stringify(badRec2)}]}))`));
  check('C2a validateBackup: 1 valid + 1 bad accumulated record', rep.accRecords.ok.length === 1 && rep.accRecords.bad.length === 1, JSON.stringify({ ok: rep.accRecords.ok.length, bad: rep.accRecords.bad.length }));
  ev(window, `applyValidatedImport({settings:{}},${JSON.stringify(rep)});`);
  check('C2b applyValidatedImport keeps only the valid record', ev(window, 'S.accRecords.length') === 1);

  // ============ D. Wizard DOM flow ============
  console.log('\n-- D. wizard DOM flow --');
  fresh(window);
  check('D1a accumulated tab exists in the tab bar', !!document.querySelector('[data-tab="acc"]'));
  click(document, '[data-tab="acc"]');
  check('D1b tab shows the wizard with 4 steps', /الزكاة المتراكمة/.test(document.body.textContent || '') && document.querySelectorAll('.step').length === 4);
  check('D1c scope note mentions wear jewelry exclusion', /حلي الاستعمال الشخصي/.test(document.body.textContent || ''));
  // Step 1: pick Jan 2020.
  setSelect(window, document, '#acc_startYear', '2020');
  setSelect(window, document, '#acc_startMonth', '1');
  check('D2a banner shows hawl start 1 Jan 2020', /الحول سيبدأ من: 1 يناير 2020/.test(document.body.textContent || ''));
  click(document, '#acc_next1');
  check('D2b step 2 reached (grams input present)', !!document.querySelector('#acc_grams'));
  // Step 2: 400g, karat 21 → pure 350.
  setInput(window, document, '#acc_grams', '400');
  const chip21 = document.querySelector('[data-acc-karat="21"]');
  if (!chip21) throw new Error('missing karat chip 21');
  chip21.click();
  check('D3a pure-equivalent readout shows 350g', /350/.test(text(document, '#acc_pureEq') || ''));
  click(document, '#acc_next2');
  const yearRows = document.querySelectorAll('.acc-year').length;
  check('D3b step 3 shows one row per completed year', yearRows === THISY - 2020, 'rows=' + yearRows + ' expected=' + (THISY - 2020));
  // Price gate: no prices → blocked.
  click(document, '#acc_next3');
  check('D4a empty prices block step 4 with named years', /أدخل سعر جرام الذهب للسنوات/.test(document.body.textContent || '') && !!document.querySelector('#acc_y_price_2021-01-01'));
  // Fill prices 100 for every year.
  ends(window, 2020, 1, ev(window, 'today()')).forEach(e => setInput(window, document, '#acc_y_price_' + e, '100'));
  await tick();
  click(document, '#acc_next3');
  const expYears = THISY - 2020;
  const expTotal = expYears * 875, expGrams = expYears * 8.75;
  check('D5a step 4 reached (save button present)', !!document.querySelector('#acc_save'));
  check('D5b hero shows total ' + expTotal + ' EGP', (text(document, '.hero-v') || '').includes(ev(window, 'fmt(' + expTotal + ')')));
  check('D5c result mentions the gold grams ' + expGrams, /المجموع المستحق عن السنوات الماضية/.test(document.body.textContent || '') && (document.body.textContent || '').includes(ev(window, 'fmt(' + expGrams + ')')));
  check('D5d debt prompt present', /بادر بالسداد/.test(document.body.textContent || ''));
  // Save the record.
  click(document, '#acc_save');
  await tick();
  check('D6a record saved', ev(window, 'S.accRecords.length') === 1);
  check('D6b saved message shown', /تم حفظ النتيجة كسجل/.test(document.body.textContent || ''));
  const recId = ev(window, 'S.accRecords[0].id');
  const recTotal = ev(window, 'S.accRecords[0].total');
  check('D6c record total matches the wizard result', approx(recTotal, expTotal), 'recTotal=' + recTotal);
  // Installment 1: pay 1,000.
  setInput(window, document, '#apa_' + recId, '1000');
  click(document, '#apadd_' + recId);
  await tick();
  check('D7a remaining reduced by 1,000', approx(ev(window, 'accRecordRemaining(S.accRecords[0])'), recTotal - 1000), 'remaining=' + ev(window, 'accRecordRemaining(S.accRecords[0])'));
  // Installment 2: pay the rest → fully paid.
  setInput(window, document, '#apa_' + recId, String(recTotal - 1000));
  click(document, '#apadd_' + recId);
  await tick();
  check('D7b fully paid badge appears', /تم السداد/.test(document.body.textContent || ''));
  check('D7c remaining is 0', ev(window, 'accRecordRemaining(S.accRecords[0])') === 0);
  // Delete the record (two-step confirm).
  click(document, '[data-delask="acc:' + recId + '"]');
  click(document, '[data-delgo="acc:' + recId + '"]');
  check('D8 record deleted', ev(window, 'S.accRecords.length') === 0);
  // About page paragraph.
  click(document, '[data-tab="about"]');
  check('D9 About page has the past-years paragraph', /زكاة السنوات الماضية/.test(document.body.textContent || ''));
  // Draft payload includes accRecords.
  fresh(window);
  ev(window, `S.accRecords=[${JSON.stringify(rec)}]; writeLocalDraft();`);
  const draftAcc = JSON.parse(ev(window, `JSON.parse(localStorage.getItem('zakaty-draft')).payload.accRecords.length`));
  check('D10 local draft payload includes accRecords', draftAcc === 1, 'draftAcc=' + draftAcc);

  dom.window.close();
  process.exitCode = summary('accumulated (P-04)') ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
